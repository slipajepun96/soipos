<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;

/**
 * A bill from the platform to a company:
 *  - renewal      next month of the subscription (period_start .. period_end)
 *  - store_addon  prorated charge for a store opened mid-month
 *  - qr_addon     prorated charge for QR ordering switched on mid-month
 *  - manual       anything the master admin adds by hand
 */
class SubscriptionInvoice extends Model
{
    use HasUuids;

    public const PROOF_DISK = 'local';

    protected $fillable = [
        'company_id', 'number', 'type', 'description', 'lines', 'amount', 'period_start', 'period_end', 'due_date',
        'status', 'paid_at', 'payment_method', 'payment_reference', 'gateway_reference', 'proof_path', 'proof_uploaded_at',
    ];

    protected $casts = [
        'lines' => 'array',
        'amount' => 'float',
        'period_start' => 'date',
        'period_end' => 'date',
        'due_date' => 'date',
        'paid_at' => 'datetime',
        'proof_uploaded_at' => 'datetime',
    ];

    protected $hidden = ['proof_path'];

    protected $appends = ['has_proof'];

    protected static function booted(): void
    {
        static::deleted(fn (self $invoice) => $invoice->deleteProofFile());
    }

    public function company(): BelongsTo
    {
        return $this->belongsTo(Company::class);
    }

    public function getHasProofAttribute(): bool
    {
        return (bool) $this->proof_path;
    }

    /** SUB-2026-000001: one running number for the whole platform. Call inside a transaction. */
    public static function nextNumber(): string
    {
        $year = now()->year;
        $last = (int) DB::table('subscription_invoices')->lockForUpdate()
            ->where('number', 'like', "SUB-{$year}-%")
            ->selectRaw('MAX(CAST(SUBSTRING(number, 10) AS UNSIGNED)) as n')
            ->value('n');

        return sprintf('SUB-%d-%06d', $year, $last + 1);
    }

    public function deleteProofFile(): void
    {
        if ($this->proof_path) {
            Storage::disk(self::PROOF_DISK)->delete($this->proof_path);
        }
    }

    public function toBillingArray(): array
    {
        return $this->only(['id', 'number', 'type', 'description', 'lines', 'amount', 'status', 'payment_method', 'payment_reference', 'has_proof']) + [
            'period_start' => $this->period_start?->toDateString(),
            'period_end' => $this->period_end?->toDateString(),
            'due_date' => $this->due_date->toDateString(),
            'paid_at' => $this->paid_at?->toDateTimeString(),
            'proof_uploaded_at' => $this->proof_uploaded_at?->toDateTimeString(),
            'auto_pay_error' => $this->auto_pay_error,
            'is_overdue' => $this->status === 'unpaid' && $this->due_date->lt(today()),
        ];
    }
}
