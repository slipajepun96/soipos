<?php

namespace App\Services;

use App\Models\Company;
use App\Models\PlatformSetting;
use App\Models\Setting;
use App\Models\Store;
use App\Models\SubscriptionInvoice;
use App\Models\User;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

/**
 * Subscription billing: sign-up with a trial, monthly renewals, prorated charges for
 * extra stores, and recording payments. Payment collection itself goes through the
 * configured gateway (see App\Billing\PaymentGateway); this class only keeps the books.
 */
class BillingService
{
    /** New customer: company + first store + owner (name, email, password). Business starts with a free trial; Essential is free. */
    public function signUp(string $companyName, string $storeName, array $owner, string $plan = 'business'): array
    {
        return DB::transaction(function () use ($companyName, $storeName, $owner, $plan) {
            $company = Company::create([
                'name' => $companyName,
                'plan' => $plan,
                'trial_ends_at' => $plan === 'business' ? $this->trialEnd() : null,
            ]);
            $store = $this->createStore($company, $storeName);

            $user = User::create(['name' => $owner['name'], 'email' => $owner['email'], 'password' => $owner['password'], 'is_active' => true]);
            $user->forceFill(['company_id' => $company->id, 'role' => 'owner'])->save();
            $company->update(['owner_id' => $user->id]);

            return [$company, $store, $user];
        });
    }

    private function trialEnd(): Carbon
    {
        return now()->addDays((int) PlatformSetting::number('trial_days'))->endOfDay();
    }

    /**
     * Owner switches plan. Essential: at once. Business: at once while a trial or paid month is running
     * (the first time, the trial starts now); otherwise a bill is issued and Business starts when it is paid.
     */
    public function changePlan(Company $company, string $plan): ?SubscriptionInvoice
    {
        return DB::transaction(function () use ($company, $plan) {
            if ($plan === 'essential') {
                if ($company->activeStoreCount() > 1) {
                    throw ValidationException::withMessages(['plan' => 'Essential is for 1 store. Close your other stores first.']);
                }
                if ($company->invoices()->where('type', 'renewal')->where('status', 'unpaid')->whereNotNull('proof_path')->exists()) {
                    throw ValidationException::withMessages(['plan' => 'Your payment is being checked. Change the plan after it is confirmed.']);
                }
                $company->update(['plan' => 'essential']);
                $this->voidRenewals($company);

                return null;
            }

            if ($company->isBusiness()) {
                return null;
            }
            if ($company->coveredUntil() === null) {
                $company->trial_ends_at = $this->trialEnd();
            }
            if ($company->is_free || $company->coveredUntil()->isFuture()) {
                $company->fill(['plan' => 'business'])->save();

                return null;
            }

            return $company->invoices()->where('type', 'renewal')->where('status', 'unpaid')->first() ?? $this->issueRenewal($company);
        });
    }

    /** Essential has no monthly bill. */
    public function voidRenewals(Company $company): void
    {
        $company->invoices()->where('type', 'renewal')->where('status', 'unpaid')->update(['status' => 'void']);
    }

    /** A new, empty store in the company (no charge: see addStore for paid additions). */
    public function createStore(Company $company, string $name, ?string $shortCode = null): Store
    {
        $store = Store::create([
            'company_id' => $company->id,
            'name' => $name,
            'code' => Store::makeCode($name),
            'short_code' => $shortCode ?: Store::makeShortCode($name),
            'is_active' => true,
        ]);
        Setting::setMany(['store_name' => $store->name, 'company_name' => $company->name], $store->id);

        return $store;
    }

    /**
     * What opening one more store costs now: the prorated part of the current paid month,
     * and how much the monthly bill goes up. Nothing is charged while free or on trial.
     */
    public function quoteExtraStore(Company $company): array
    {
        $status = $company->billingStatus();
        $extra = PlatformSetting::number('extra_store_price');
        $count = $company->activeStoreCount();
        $monthlyIncrease = $count >= 1 ? $extra : 0.0; // the first store is part of the base price

        $chargeNow = 0.0;
        $days = $periodDays = 0;
        if ($status !== 'free' && ! $company->isInTrial() && $company->paid_until && $company->paid_until->gte(today()) && $monthlyIncrease > 0) {
            [$days, $periodDays] = $this->remainingDays($company->paid_until);
            $chargeNow = round($monthlyIncrease * $days / $periodDays, 2);
        }

        $limit = $company->storeLimit();

        return [
            'allowed' => $company->canOperate() && $status !== 'past_due' && $count < $limit,
            'limit' => $limit,
            'limit_reached' => $count >= $limit,
            'status' => $status,
            'charge_now' => $status === 'free' ? 0.0 : $chargeNow,
            'remaining_days' => $days,
            'period_days' => $periodDays,
            'paid_until' => $company->paid_until?->toDateString(),
            'monthly_increase' => $status === 'free' ? 0.0 : $monthlyIncrease,
            'new_monthly_price' => $status === 'free' ? 0.0 : $company->monthlyPrice($count + 1),
        ];
    }

    /** Owner opens another store: create it and bill the prorated amount for this month. */
    public function addStore(Company $company, string $name, ?string $shortCode = null): array
    {
        return DB::transaction(function () use ($company, $name, $shortCode) {
            $quote = $this->quoteExtraStore($company);
            if (! $quote['allowed']) {
                throw ValidationException::withMessages(['name' => match (true) {
                    $quote['limit_reached'] => $this->limitMessage($quote['limit']),
                    $quote['status'] === 'past_due' => 'Pay the overdue bill before adding a store.',
                    default => 'Your subscription is not active. Renew it before adding a store.',
                }]);
            }

            $store = $this->createStore($company, $name, $shortCode);
            $invoice = $this->chargeExtraStore($company, $store, $quote);
            $this->refreshUpcomingRenewal($company);

            return [$store, $invoice];
        });
    }

    /** Reopening a closed store is charged like a new one. */
    public function reopenStore(Company $company, Store $store): ?SubscriptionInvoice
    {
        return DB::transaction(function () use ($company, $store) {
            $quote = $this->quoteExtraStore($company);
            if (! $quote['allowed']) {
                throw ValidationException::withMessages(['is_active' => $quote['limit_reached']
                    ? $this->limitMessage($quote['limit'])
                    : 'Your subscription is not active. Renew it before reopening a store.']);
            }
            $store->update(['is_active' => true]);
            $invoice = $this->chargeExtraStore($company, $store, $quote);
            $this->refreshUpcomingRenewal($company);

            return $invoice;
        });
    }

    private function limitMessage(int $limit): string
    {
        return "Your plan allows {$limit} open store".($limit === 1 ? '' : 's').'.';
    }

    private function chargeExtraStore(Company $company, Store $store, array $quote): ?SubscriptionInvoice
    {
        if ($quote['charge_now'] <= 0) {
            return null;
        }

        return $this->issue($company, [
            'type' => 'store_addon',
            'description' => "Additional store \"{$store->name}\" ({$quote['remaining_days']} of {$quote['period_days']} days)",
            'lines' => [[
                'label' => "{$store->name}: ".today()->format('j M Y').' – '.$company->paid_until->format('j M Y'),
                'quantity' => 1, 'unit_price' => $quote['charge_now'], 'amount' => $quote['charge_now'],
            ]],
            'amount' => $quote['charge_now'],
            'period_start' => today(),
            'period_end' => $company->paid_until,
            'due_date' => today(),
        ]);
    }

    /** Days left in the paid month (today included) and the length of that month. */
    private function remainingDays(Carbon $paidUntil): array
    {
        $periodStart = $paidUntil->copy()->subMonthNoOverflow()->addDay();
        $periodDays = (int) $periodStart->diffInDays($paidUntil) + 1;
        $days = (int) today()->diffInDays($paidUntil) + 1;

        return [min($days, $periodDays), $periodDays];
    }

    /**
     * Daily: issue next month's bill shortly before the trial or paid month ends.
     * Only one renewal bill is open at a time, so a lapsed company does not pile up bills.
     */
    public function issueDueRenewals(): int
    {
        $issued = 0;
        $notice = (int) PlatformSetting::number('renewal_notice_days');

        Company::where('plan', 'business')->where('is_free', false)->where('is_suspended', false)->each(function (Company $company) use ($notice, &$issued) {
            $covered = $company->coveredUntil();
            if (! $covered || $covered->copy()->startOfDay()->subDays($notice)->gt(today())) {
                return;
            }
            if ($company->invoices()->where('type', 'renewal')->where('status', 'unpaid')->exists()) {
                return;
            }
            if ($company->activeStoreCount() === 0 || $company->monthlyPrice() <= 0) {
                return; // nothing to charge (prices not set yet, or every store closed)
            }
            $this->issueRenewal($company);
            $issued++;
        });

        return $issued;
    }

    /** Bill for the month after the current trial / paid period. */
    public function issueRenewal(Company $company): SubscriptionInvoice
    {
        $start = ($company->coveredUntil() ?? now())->copy()->addDay()->startOfDay();
        if ($start->lt(today())) {
            $start = today(); // lapsed: the new month starts from today, not in the past
        }
        $end = $start->copy()->addMonthNoOverflow()->subDay();
        $lines = $company->monthlyLines();

        return $this->issue($company, [
            'type' => 'renewal',
            'description' => 'Subscription '.$start->format('j M Y').' – '.$end->format('j M Y'),
            'lines' => $lines,
            'amount' => round(collect($lines)->sum('amount'), 2),
            'period_start' => $start,
            'period_end' => $end,
            'due_date' => $start,
        ]);
    }

    /** An unpaid renewal bill follows store changes made before it is paid. */
    public function refreshUpcomingRenewal(Company $company): void
    {
        $company->invoices()->where('type', 'renewal')->where('status', 'unpaid')->get()
            ->each(function (SubscriptionInvoice $invoice) use ($company) {
                $lines = $company->monthlyLines();
                $invoice->update(['lines' => $lines, 'amount' => round(collect($lines)->sum('amount'), 2)]);
            });
    }

    public function issue(Company $company, array $data): SubscriptionInvoice
    {
        return DB::transaction(fn () => SubscriptionInvoice::create($data + [
            'company_id' => $company->id,
            'number' => SubscriptionInvoice::nextNumber(),
            'status' => 'unpaid',
        ]));
    }

    /**
     * Record a payment. A renewal extends the subscription: from the end of the paid period,
     * or from today if it had lapsed, by one month. It is always for Business, so an Essential company moves up.
     */
    public function markPaid(SubscriptionInvoice $invoice, string $method = 'manual', ?string $reference = null, ?Carbon $paidAt = null): SubscriptionInvoice
    {
        if ($invoice->status !== 'unpaid') {
            throw ValidationException::withMessages(['invoice' => "Bill {$invoice->number} is already {$invoice->status}."]);
        }

        return DB::transaction(function () use ($invoice, $method, $reference, $paidAt) {
            $company = $invoice->company()->lockForUpdate()->first();

            if ($invoice->type === 'renewal') {
                $start = $invoice->period_start;
                $covered = $company->coveredUntil();
                if ($covered && $covered->isPast() && $start->lt(today())) {
                    $start = today(); // paid late: the month starts now
                }
                $end = $start->copy()->addMonthNoOverflow()->subDay();
                $invoice->fill(['period_start' => $start, 'period_end' => $end]);
                $company->plan = 'business';
                if (! $company->paid_until || $company->paid_until->lt($end)) {
                    $company->paid_until = $end;
                }
                $company->save();
            }

            $invoice->fill([
                'status' => 'paid',
                'paid_at' => $paidAt ?? now(),
                'payment_method' => $method,
                'payment_reference' => $reference,
            ])->save();

            return $invoice;
        });
    }

    public function void(SubscriptionInvoice $invoice): void
    {
        if ($invoice->status !== 'unpaid') {
            throw ValidationException::withMessages(['invoice' => "Only unpaid bills can be voided; {$invoice->number} is {$invoice->status}."]);
        }
        $invoice->update(['status' => 'void']);
    }
}
