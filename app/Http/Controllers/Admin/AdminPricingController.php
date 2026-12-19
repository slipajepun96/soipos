<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\PlatformSetting;
use App\Services\BillingService;
use App\Models\Company;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;

/** Master admin: subscription prices, trial length, and where customers pay. */
class AdminPricingController extends Controller
{
    public function edit(): Response
    {
        return Inertia::render('Admin/Pricing', [
            'settings' => PlatformSetting::settings(),
            'currency' => config('billing.currency'),
            'gateway' => config('billing.gateway'),
        ]);
    }

    public function update(Request $request, BillingService $billing): RedirectResponse
    {
        $data = $request->validate([
            'base_price' => ['required', 'numeric', 'min:0', 'max:1000000'],
            'extra_store_price' => ['required', 'numeric', 'min:0', 'max:1000000'],
            'trial_days' => ['required', 'integer', 'min:0', 'max:365'],
            'grace_days' => ['required', 'integer', 'min:0', 'max:90'],
            'renewal_notice_days' => ['required', 'integer', 'min:0', 'max:30'],
            'bank_name' => ['nullable', 'string', 'max:255'],
            'bank_account_no' => ['nullable', 'string', 'max:100'],
            'bank_account_name' => ['nullable', 'string', 'max:255'],
            'payment_note' => ['nullable', 'string', 'max:2000'],
            'operator_name' => ['nullable', 'string', 'max:255'],
            'operator_reg_no' => ['nullable', 'string', 'max:100'],
            'operator_address' => ['nullable', 'string', 'max:500'],
            'contact_email' => ['nullable', 'email', 'max:255'],
            'contact_phone' => ['nullable', 'string', 'max:50'],
        ], [], [
            'base_price' => 'monthly price',
            'extra_store_price' => 'price per additional store',
            'operator_name' => 'business name',
            'operator_reg_no' => 'registration number',
            'contact_email' => 'contact email',
        ]);

        PlatformSetting::setMany($data);

        // Unpaid renewal bills follow the new prices; paid bills never change.
        Company::whereHas('invoices', fn ($q) => $q->where('type', 'renewal')->where('status', 'unpaid'))
            ->each(fn (Company $c) => $billing->refreshUpcomingRenewal($c));

        return back()->with(['type' => 'success', 'message' => 'Pricing saved. New prices apply to the next bills.']);
    }
}
