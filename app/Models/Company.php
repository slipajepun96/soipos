<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Support\Carbon;

/**
 * A customer of the platform (tenant): owns stores, staff, the shared catalog and the subscription.
 *
 * Subscription status, worked out from the dates and unpaid bills:
 *  - free       master admin waived all charges
 *  - suspended  master admin locked the company
 *  - trial      inside the free trial
 *  - active     paid up
 *  - past_due   a bill is overdue, still inside the grace days: works, with a warning
 *  - expired    unpaid beyond the grace days: only the subscription page opens
 */
class Company extends Model
{
    use HasUuids;

    public const OPERATING = ['free', 'trial', 'active', 'past_due'];

    protected $fillable = ['name', 'owner_id', 'is_free', 'is_suspended', 'suspended_reason', 'trial_ends_at', 'paid_until', 'setup_completed_at', 'admin_notes', 'tax_settings', 'logo'];

    protected $casts = [
        'is_free' => 'boolean',
        'is_suspended' => 'boolean',
        'trial_ends_at' => 'datetime',
        'paid_until' => 'date',
        'setup_completed_at' => 'datetime',
        'tax_settings' => 'array',
    ];

    public function stores(): HasMany
    {
        return $this->hasMany(Store::class);
    }

    public function users(): HasMany
    {
        return $this->hasMany(User::class);
    }

    public function owner(): BelongsTo
    {
        return $this->belongsTo(User::class, 'owner_id');
    }

    public function invoices(): HasMany
    {
        return $this->hasMany(SubscriptionInvoice::class);
    }

    /** When the trial or the paid period runs out (end of that moment). */
    public function coveredUntil(): ?Carbon
    {
        $paid = $this->paid_until?->copy()->endOfDay();
        $trial = $this->trial_ends_at?->copy();

        return match (true) {
            $paid && $trial => $paid->max($trial),
            default => $paid ?? $trial,
        };
    }

    public function isInTrial(): bool
    {
        return $this->trial_ends_at !== null && $this->trial_ends_at->isFuture()
            && ($this->paid_until === null || $this->paid_until->copy()->endOfDay()->lt($this->trial_ends_at));
    }

    /** Unpaid bill whose due date has passed (oldest first), if any. */
    public function overdueInvoice(): ?SubscriptionInvoice
    {
        return $this->invoices()->where('status', 'unpaid')->whereDate('due_date', '<', today())
            ->orderBy('due_date')->first();
    }

    public function billingStatus(): string
    {
        if ($this->is_free) {
            return 'free';
        }
        if ($this->is_suspended) {
            return 'suspended';
        }

        $grace = (int) PlatformSetting::number('grace_days');
        $covered = $this->coveredUntil();
        $overdue = $this->overdueInvoice();

        $lapsedSince = collect([
            $covered && $covered->isPast() ? $covered : null,
            $overdue ? $overdue->due_date->copy()->endOfDay() : null,
        ])->filter()->min();

        if ($covered === null) {
            return 'expired'; // never had a trial nor a payment
        }
        if ($lapsedSince === null) {
            return $this->isInTrial() ? 'trial' : 'active';
        }

        return $lapsedSince->copy()->addDays($grace)->isFuture() ? 'past_due' : 'expired';
    }

    public function canOperate(): bool
    {
        return in_array($this->billingStatus(), self::OPERATING, true);
    }

    /** Open stores: the ones that are charged for. */
    public function activeStoreCount(): int
    {
        return $this->stores()->where('is_active', true)->count();
    }

    /** What the company pays per month right now. */
    public function monthlyPrice(?int $storeCount = null): float
    {
        $storeCount ??= $this->activeStoreCount();

        return round(PlatformSetting::number('base_price')
            + PlatformSetting::number('extra_store_price') * max(0, $storeCount - 1), 2);
    }

    /** Lines of the monthly bill, e.g. base plan + 2 extra stores. */
    public function monthlyLines(?int $storeCount = null): array
    {
        $storeCount ??= $this->activeStoreCount();
        $base = PlatformSetting::number('base_price');
        $extra = PlatformSetting::number('extra_store_price');
        $lines = [['label' => 'Monthly subscription (includes 1 store)', 'quantity' => 1, 'unit_price' => $base, 'amount' => round($base, 2)]];
        if ($storeCount > 1) {
            $lines[] = ['label' => 'Additional store', 'quantity' => $storeCount - 1, 'unit_price' => $extra, 'amount' => round($extra * ($storeCount - 1), 2)];
        }

        return $lines;
    }

    /** Short summary for the app's banner and pages. */
    public function subscriptionSummary(): array
    {
        $status = $this->billingStatus();
        $covered = $this->coveredUntil();
        $outstanding = (float) $this->invoices()->where('status', 'unpaid')->sum('amount');

        return [
            'status' => $status,
            'covered_until' => $covered?->toDateString(),
            'days_left' => $covered && $covered->isFuture() ? (int) ceil(now()->diffInDays($covered)) : 0,
            'trial_ends_at' => $this->trial_ends_at?->toDateString(),
            'paid_until' => $this->paid_until?->toDateString(),
            'outstanding' => round($outstanding, 2),
            'monthly_price' => $this->monthlyPrice(),
        ];
    }
}
