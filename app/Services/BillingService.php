<?php

namespace App\Services;

use App\Billing\PaymentGateway;
use App\Models\Company;
use App\Models\PlatformSetting;
use App\Models\Setting;
use App\Models\Store;
use App\Models\SubscriptionInvoice;
use App\Models\User;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;
use Throwable;

/**
 * Subscription billing: sign-up with a trial, monthly renewals, prorated charges for
 * extra stores, and recording payments. Payment collection itself goes through the
 * configured gateway (see App\Billing\PaymentGateway); this class only keeps the books.
 */
class BillingService
{
    /** RM: QR ordering switched on days before the month ends is not worth a bill, and Stripe takes no less. */
    private const SMALLEST_ADD_ON_BILL = 2.0;

    private const CARD_ATTEMPTS = 3;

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
                    throw ValidationException::withMessages(['plan' => __('Essential is for 1 store. Close your other stores first.')]);
                }
                if ($company->invoices()->where('type', 'renewal')->where('status', 'unpaid')->whereNotNull('proof_path')->exists()) {
                    throw ValidationException::withMessages(['plan' => __('Your payment is being checked. Change the plan after it is confirmed.')]);
                }
                $company->stores()->where('qr_ordering_free', false)->update(['qr_ordering' => false]); // a Business add-on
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

        [$chargeNow, $days, $periodDays] = $this->prorate($company, $monthlyIncrease);

        $limit = $company->storeLimit();

        return [
            'allowed' => $company->canOperate() && $status !== 'past_due' && $count < $limit,
            'limit' => $limit,
            'limit_reached' => $count >= $limit,
            'status' => $status,
            'charge_now' => $chargeNow,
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
                    $quote['status'] === 'past_due' => __('Pay the overdue bill before adding a store.'),
                    default => __('Your subscription is not active. Renew it before adding a store.'),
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
                    : __('Your subscription is not active. Renew it before reopening a store.')]);
            }
            $store->update(['is_active' => true]);
            $invoice = $this->chargeExtraStore($company, $store, $quote);
            $this->refreshUpcomingRenewal($company);

            return $invoice;
        });
    }

    private function limitMessage(int $limit): string
    {
        return trans_choice('{1} Your plan allows :count open store.|[2,*] Your plan allows :count open stores.', $limit);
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

    /** What a monthly price costs for the rest of the paid month: [amount, days left, days in the month]. Nothing while free or on trial. */
    private function prorate(Company $company, float $monthly): array
    {
        if ($monthly <= 0 || $company->billingStatus() === 'free' || $company->isInTrial() || ! $company->paid_until || $company->paid_until->lt(today())) {
            return [0.0, 0, 0];
        }
        [$days, $periodDays] = $this->remainingDays($company->paid_until);

        return [round($monthly * $days / $periodDays, 2), $days, $periodDays];
    }

    /** What switching on QR ordering in a store costs now and per month, and why it is not possible (if so). */
    public function quoteQrOrdering(Company $company, Store $store): array
    {
        $status = $company->billingStatus();
        $free = $store->qr_ordering_free || $company->is_free;
        $price = $free ? 0.0 : PlatformSetting::number('qr_ordering_price');
        [$charge, $days, $periodDays] = $this->prorate($company, $price);
        $alreadyCharged = $store->qr_ordering_paid_until && $company->paid_until && $store->qr_ordering_paid_until->gte($company->paid_until);
        if ($alreadyCharged || $charge < self::SMALLEST_ADD_ON_BILL) {
            $charge = 0.0;
        }

        return [
            'on' => $store->hasQrOrdering(),
            'price' => $price,
            'charge_now' => $charge,
            'remaining_days' => $days,
            'period_days' => $periodDays,
            'problem' => match (true) {
                ! $store->is_active => __('This store is closed.'),
                ! $company->isRestaurant() => __('QR ordering is for restaurants. Change the type of business first.'),
                ! $company->isBusiness() && ! $store->qr_ordering_free => __('QR ordering needs the Business plan.'),
                $status === 'past_due' => __('Pay the overdue bill first.'),
                ! $company->canOperate() => __('Your subscription is not active.'),
                default => null,
            },
        ];
    }

    /** Owner switches QR ordering of a store. On: billed for the rest of the month, then with the monthly bill. Off: at once. */
    public function setQrOrdering(Company $company, Store $store, bool $on): ?SubscriptionInvoice
    {
        return DB::transaction(function () use ($company, $store, $on) {
            $company = Company::lockForUpdate()->findOrFail($company->id);
            $store = $company->stores()->findOrFail($store->id);
            if ($store->qr_ordering === $on) {
                return null;
            }
            $invoice = null;
            if ($on) {
                $quote = $this->quoteQrOrdering($company, $store);
                if ($quote['problem']) {
                    throw ValidationException::withMessages(['qr_ordering' => $quote['problem']]);
                }
                if ($quote['charge_now'] > 0) {
                    $invoice = $this->issue($company, [
                        'type' => 'qr_addon',
                        'description' => "QR Ordering \"{$store->name}\" ({$quote['remaining_days']} of {$quote['period_days']} days)",
                        'lines' => [[
                            'label' => "QR Ordering, {$store->name}: ".today()->format('j M Y').' – '.$company->paid_until->format('j M Y'),
                            'quantity' => 1, 'unit_price' => $quote['charge_now'], 'amount' => $quote['charge_now'], 'store_id' => $store->id,
                        ]],
                        'amount' => $quote['charge_now'],
                        'period_start' => today(),
                        'period_end' => $company->paid_until,
                        'due_date' => today(),
                    ]);
                }
                $store->update(['qr_ordering' => true, 'qr_ordering_paid_until' => null]);
            } else {
                // Changed their mind the same day: no charge. Otherwise it is charged up to the end of the month.
                $mistake = $company->invoices()->where('type', 'qr_addon')->where('status', 'unpaid')->whereNull('proof_path')
                    ->whereDate('created_at', today())->get()->first(fn ($i) => ($i->lines[0]['store_id'] ?? null) === $store->id);
                $mistake?->update(['status' => 'void']);
                $store->update(['qr_ordering' => false, 'qr_ordering_paid_until' => $mistake || $company->isInTrial() ? null : $company->paid_until]);
            }
            $this->refreshUpcomingRenewal($company);

            return $invoice;
        });
    }

    /** Daily: bills that are due and belong to a company with a saved card. A few tries, one a day. */
    public function chargeSavedCards(PaymentGateway $gateway): int
    {
        if (! $gateway->isOnline()) {
            return 0;
        }

        return SubscriptionInvoice::with('company')->where('status', 'unpaid')->whereIn('type', ['renewal', 'store_addon', 'qr_addon'])
            ->whereDate('due_date', '<=', today())->whereNull('proof_path')
            ->where('auto_pay_attempts', '<', self::CARD_ATTEMPTS)->where('amount', '>=', $gateway->minimum())
            ->whereHas('company', fn ($q) => $q->whereNotNull('stripe_payment_method_id')->where('is_free', false)->where('is_suspended', false))
            ->get()->filter(function (SubscriptionInvoice $invoice) use ($gateway) {
                try {
                    return $gateway->chargeSavedCard($invoice);
                } catch (Throwable $e) {
                    report($e); // the other companies' bills still have their turn

                    return false;
                }
            })->count();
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
        return DB::transaction(function () use ($invoice, $method, $reference, $paidAt) {
            // As it is now: Stripe and the master admin may both be recording a payment.
            $invoice->setRawAttributes(SubscriptionInvoice::lockForUpdate()->findOrFail($invoice->id)->getAttributes(), true);
            if ($invoice->status !== 'unpaid') {
                throw ValidationException::withMessages(['invoice' => __('Bill :number is already :status.', ['number' => $invoice->number, 'status' => __($invoice->status)])]);
            }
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
            throw ValidationException::withMessages(['invoice' => __('Only unpaid bills can be voided; :number is :status.', ['number' => $invoice->number, 'status' => __($invoice->status)])]);
        }
        $invoice->update(['status' => 'void']);
    }
}
