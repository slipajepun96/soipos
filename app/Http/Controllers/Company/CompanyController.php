<?php

namespace App\Http\Controllers\Company;

use Illuminate\Support\Str;
use App\Support\Logo;
use App\Support\NativeApp;
use App\Support\Tax;
use App\Billing\PaymentGateway;
use App\Http\Controllers\Controller;
use App\Models\Company;
use App\Models\PlatformSetting;
use App\Models\Store;
use App\Models\SubscriptionInvoice;
use App\Models\User;
use App\Services\BillingService;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Inertia\Inertia;
use Inertia\Response;

/** The owner's company page: stores, staff and subscription (tabs). */
class CompanyController extends Controller
{
    public function __construct(private BillingService $billing) {}

    public function show(Request $request, PaymentGateway $gateway): Response
    {
        $company = $this->company($request);

        return Inertia::render('Company/Manage', [
            'tab' => in_array($request->query('tab'), NativeApp::is($request) ? ['stores', 'staff', 'tax'] : ['stores', 'staff', 'tax', 'billing'], true) ? $request->query('tab') : 'stores',
            // Not "company": that would hide the shared prop the layout and tabs rely on.
            'account' => $company->only(['id', 'name', 'business_type', 'owner_id']),
            'subscription' => $company->subscriptionSummary(),
            'stores' => $company->stores()->withCount('users')->orderBy('name')->get(['id', 'name', 'code', 'short_code', 'is_active']),
            'staff' => $company->users()->with('stores:id')->orderBy('name')->get()
                ->map(fn (User $u) => $u->only(['id', 'name', 'email', 'avatar', 'role', 'is_active', 'access_code']) + [
                    'google_linked' => (bool) $u->google_id,
                    'store_ids' => $u->stores->pluck('id'),
                    'is_account_holder' => $u->id === $company->owner_id,
                ]),
            'invoices' => $company->invoices()->latest('created_at')->limit(100)->get()
                ->map(fn (SubscriptionInvoice $i) => $i->toBillingArray() + ['can_pay_online' => $gateway->isOnline() && $i->status === 'unpaid' && $i->amount >= $gateway->minimum()]),
            'payOnline' => $gateway->isOnline(),
            'savedCard' => $gateway->isOnline() ? $company->stripe_card : null,
            'qrOrdering' => $company->isRestaurant() ? $company->stores()->where('is_active', true)->orderBy('name')->get()
                ->map(fn (Store $s) => $s->only(['id', 'name']) + $this->billing->quoteQrOrdering($company, $s)) : [],
            'tax' => Tax::settings($company),
            'storeQuote' => $this->billing->quoteExtraStore($company),
            'pricing' => [
                'base_price' => PlatformSetting::number('base_price'),
                'extra_store_price' => PlatformSetting::number('extra_store_price'),
                'qr_ordering_price' => PlatformSetting::number('qr_ordering_price'),
                'essential_product_limit' => (int) PlatformSetting::number('essential_product_limit'),
                'business_store_limit' => (int) PlatformSetting::number('business_store_limit'),
                'trial_days' => $company->coveredUntil() === null ? (int) PlatformSetting::number('trial_days') : 0, // trial still to come
                'grace_days' => (int) PlatformSetting::number('grace_days'),
                'currency' => config('billing.currency'),
            ],
            'payTo' => collect(PlatformSetting::settings())->only(['bank_name', 'bank_account_no', 'bank_account_name', 'payment_note']),
        ]);
    }

    public function update(Request $request): RedirectResponse
    {
        $data = $request->validate([
            'name' => ['required', 'string', 'max:255'],
            'business_type' => ['sometimes', 'required', Rule::in(Company::BUSINESS_TYPES)],
        ], [], ['name' => __('company name')]);
        $this->company($request)->update($data);

        return back()->with(['type' => 'success', 'message' => __('Company details saved.')]);
    }

    public function updatePlan(Request $request): RedirectResponse
    {
        abort_if(NativeApp::is($request), 403);
        $data = $request->validate(['plan' => ['required', Rule::in(Company::PLANS)]]);
        $company = $this->company($request);
        $invoice = $this->billing->changePlan($company, $data['plan']);

        return back()->with(['type' => 'success', 'message' => match (true) {
            $invoice !== null => __('Bill :number is ready. Business starts when it is paid.', ['number' => $invoice->number]),
            $company->isBusiness() => __('You are now on the Business plan.'),
            default => __('You are now on the Essential plan. It is free.'),
        }]);
    }

    public function updateTax(Request $request): RedirectResponse
    {
        $data = $request->validate([
            'enabled' => ['required', 'boolean'],
            'name' => ['exclude_unless:enabled,true', 'required', 'string', 'max:20'],
            'reg_no' => ['exclude_unless:enabled,true', 'required', 'string', 'max:50'],
            'rate' => ['exclude_unless:enabled,true', 'required', 'numeric', 'gt:0', 'max:100', 'decimal:0,2'],
            'inclusive' => ['exclude_unless:enabled,true', 'required', 'boolean'],
            'service_charge_enabled' => ['required', 'boolean'],
            'service_charge_rate' => ['exclude_unless:service_charge_enabled,true', 'required', 'numeric', 'gt:0', 'max:100', 'decimal:0,2'],
        ], [
            'reg_no.required' => __('Enter your tax registration number. Only registered businesses may charge tax.'),
        ], ['name' => __('tax name'), 'reg_no' => __('registration number'), 'rate' => __('tax rate'), 'service_charge_rate' => __('service charge rate')]);

        foreach (['enabled', 'inclusive', 'service_charge_enabled'] as $key) {
            if (isset($data[$key])) {
                $data[$key] = (bool) $data[$key];
            }
        }
        foreach (['rate', 'service_charge_rate'] as $key) {
            if (isset($data[$key])) {
                $data[$key] = (float) $data[$key];
            }
        }
        $company = $this->company($request);
        $company->update(['tax_settings' => array_merge(Tax::settings($company), $data)]); // what is switched off keeps its values

        return back()->with(['type' => 'success', 'message' => __('Tax and service charge saved. They apply to new sales.')]);
    }

    /** Open another store (charged prorated for the rest of the paid month). */
    public function storeStore(Request $request): RedirectResponse
    {
        $company = $this->company($request);
        $data = $this->validatedStore($request);
        [$store, $invoice] = $this->billing->addStore($company, $data['name'], $data['short_code'] ?: null);

        $message = __('Store ":name" is open.', ['name' => $store->name]);
        if ($invoice) {
            $message .= ' '.__('Bill :number of :amount covers the rest of this month.', ['number' => $invoice->number, 'amount' => config('billing.currency').' '.number_format($invoice->amount, 2)]);
        }

        return redirect()->route('company.show', ['tab' => 'stores'])->with(['type' => 'success', 'message' => $message]);
    }

    public function updateStore(Request $request, Store $store): RedirectResponse
    {
        $company = $this->company($request);
        abort_unless($store->company_id === $company->id, 404);
        $data = $this->validatedStore($request, $store);
        $wantOpen = $request->boolean('is_active', $store->is_active);

        $store->update([
            'name' => $data['name'],
            'short_code' => $data['short_code'] ?: $store->short_code,
        ]);

        $message = __('Store ":name" saved.', ['name' => $store->name]);
        if ($wantOpen && ! $store->is_active) {
            $invoice = $this->billing->reopenStore($company, $store);
            $message = __('Store ":name" is open again.', ['name' => $store->name]).($invoice ? ' '.__('Bill :number added.', ['number' => $invoice->number]) : '');
        } elseif (! $wantOpen && $store->is_active) {
            $store->update(['is_active' => false]);
            $this->billing->refreshUpcomingRenewal($company);
            if ($request->session()->get('store_id') === $store->id) {
                $request->session()->forget('store_id');
            }
            $message = __('Store ":name" is closed. It is no longer charged from the next bill; its data is kept.', ['name' => $store->name]);
        }

        return back()->with(['type' => 'success', 'message' => $message]);
    }

    private function validatedStore(Request $request, ?Store $store = null): array
    {
        $request->merge(['short_code' => strtoupper(trim((string) $request->input('short_code')))]);

        return $request->validate([
            'name' => ['required', 'string', 'max:255'],
            'short_code' => ['nullable', 'string', 'regex:'.Store::SHORT_CODE_PATTERN, Rule::unique('stores', 'short_code')->ignore($store?->id)],
            'is_active' => ['sometimes', 'boolean'],
        ], [
            'short_code.regex' => __('Short code must be 2–6 capital letters or numbers, starting with a letter (e.g. KTN).'),
            'short_code.unique' => __('This short code is taken. Try another one.'),
        ]);
    }

    /** The logo printed on the documents of every store. */
    public function uploadLogo(Request $request): RedirectResponse
    {
        $request->validate(['logo' => ['required', 'image', 'mimes:jpg,jpeg,png,webp', 'max:4096']], [
            'logo.required' => __('Choose the logo picture to upload.'),
            'logo.image' => __('The logo must be a picture (JPG, PNG or WebP).'),
            'logo.mimes' => __('The logo must be JPG, PNG or WebP.'),
            'logo.max' => __('The logo picture is too large (maximum 4 MB).'),
            'logo.uploaded' => __('The logo could not be uploaded. It may be too large for the server.'),
        ]);
        $company = $this->company($request);
        $file = $request->file('logo');
        $old = $company->logo;
        $company->update(['logo' => $file->storeAs('logos', Str::uuid().'.'.$file->extension(), 'public')]);
        Logo::delete($old);

        return back()->with(['type' => 'success', 'message' => __('Logo saved. It now prints on the documents of every store.')]);
    }

    public function deleteLogo(Request $request): RedirectResponse
    {
        $company = $this->company($request);
        Logo::delete($company->logo);
        $company->update(['logo' => null]);

        return back()->with(['type' => 'success', 'message' => __('Logo removed.')]);
    }

    private function company(Request $request): Company
    {
        return $request->user()->company()->firstOrFail();
    }
}
