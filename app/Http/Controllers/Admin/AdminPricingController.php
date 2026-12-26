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
            'qr_ordering_price' => ['required', 'numeric', 'min:0', 'max:1000000'],
            'essential_product_limit' => ['required', 'integer', 'min:1', 'max:100000'],
            'business_store_limit' => ['required', 'integer', 'min:1', 'max:1000'],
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
            'app_store_url' => ['nullable', 'url:https', 'starts_with:https://apps.apple.com/', 'max:500'],
            'google_play_url' => ['nullable', 'url:https', 'starts_with:https://play.google.com/', 'max:500'],
        ], [], [
            'base_price' => __('Business price'),
            'qr_ordering_price' => __('QR ordering price'),
            'essential_product_limit' => __('product limit'),
            'business_store_limit' => __('store limit'),
            'extra_store_price' => __('price per additional store'),
            'operator_name' => __('business name'),
            'operator_reg_no' => __('registration number'),
            'contact_email' => __('contact email'),
            'app_store_url' => __('App Store link'),
            'google_play_url' => __('Google Play link'),
        ]);

        PlatformSetting::setMany($data);

        // Unpaid renewal bills follow the new prices; paid bills never change.
        Company::whereHas('invoices', fn ($q) => $q->where('type', 'renewal')->where('status', 'unpaid'))
            ->each(fn (Company $c) => $billing->refreshUpcomingRenewal($c));

        return back()->with(['type' => 'success', 'message' => __('Pricing saved. New prices apply to the next bills.')]);
    }
}
