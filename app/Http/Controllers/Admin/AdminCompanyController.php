<?php

namespace App\Http\Controllers\Admin;

use App\Chip\ChipException;
use App\Chip\ChipService;
use App\Http\Controllers\Controller;
use App\Models\ChipPayment;
use App\Models\Company;
use App\Models\Store;
use App\Models\SubscriptionInvoice;
use App\Models\User;
use App\Services\BillingService;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;
use Inertia\Response;

/** Master admin: every customer company, its stores, users and subscription. */
class AdminCompanyController extends Controller
{
    public function __construct(private BillingService $billing) {}

    public function index(): Response
    {
        $outstanding = SubscriptionInvoice::where('status', 'unpaid')->selectRaw('company_id, SUM(amount) as t')->groupBy('company_id')->pluck('t', 'company_id');
        $proofs = SubscriptionInvoice::where('status', 'unpaid')->whereNotNull('proof_path')->selectRaw('company_id, COUNT(*) as n')->groupBy('company_id')->pluck('n', 'company_id');

        $companies = Company::with('owner:id,name,email')
            ->withCount(['stores', 'stores as open_stores_count' => fn ($q) => $q->where('is_active', true), 'users'])
            ->orderBy('name')->get()
            ->map(fn (Company $c) => $c->only(['id', 'name', 'plan', 'is_free', 'is_suspended', 'stores_count', 'open_stores_count', 'users_count', 'created_at']) + [
                'owner' => $c->owner?->only(['name', 'email']),
                'subscription' => $c->subscriptionSummary(),
                'outstanding' => round((float) ($outstanding[$c->id] ?? 0), 2),
                'proofs_waiting' => (int) ($proofs[$c->id] ?? 0),
            ]);

        $paying = $companies->filter(fn ($c) => in_array($c['subscription']['status'], ['active', 'past_due'], true));

        return Inertia::render('Admin/Companies', [
            'companies' => $companies->values(),
            'totals' => [
                'companies' => $companies->count(),
                'paying' => $paying->count(),
                'trial' => $companies->where('subscription.status', 'trial')->count(),
                'free' => $companies->where('subscription.status', 'free')->count(),
                'expired' => $companies->whereIn('subscription.status', ['expired', 'suspended'])->count(),
                'mrr' => round($paying->sum('subscription.monthly_price'), 2),
                'outstanding' => round($companies->sum('outstanding'), 2),
                'proofs_waiting' => $companies->sum('proofs_waiting'),
            ],
            'currency' => config('billing.currency'),
        ]);
    }

    public function show(Company $company): Response
    {
        $count = fn (string $table, ?callable $where = null) => DB::table($table)
            ->whereIn('store_id', $company->stores()->pluck('id'))->when($where, $where)
            ->selectRaw('store_id, COUNT(*) as n')->groupBy('store_id')->pluck('n', 'store_id');
        $sales = $count('sales', fn ($q) => $q->where('status', '!=', 'voided'));
        $revenue = DB::table('sales')->whereIn('store_id', $company->stores()->pluck('id'))->where('status', '!=', 'voided')
            ->selectRaw('store_id, SUM(total) as t')->groupBy('store_id')->pluck('t', 'store_id');

        return Inertia::render('Admin/Company', [
            'company' => $company->only(['id', 'name', 'plan', 'owner_id', 'is_free', 'is_suspended', 'suspended_reason', 'admin_notes', 'created_at']) + [
                'trial_ends_at' => $company->trial_ends_at?->toDateString(),
                'paid_until' => $company->paid_until?->toDateString(),
                'owner' => $company->owner?->only(['id', 'name', 'email']),
            ],
            'subscription' => $company->subscriptionSummary(),
            'monthlyLines' => $company->monthlyLines(),
            'stores' => $company->stores()->withCount('users')->orderBy('name')->get()
                ->map(fn (Store $s) => $s->only(['id', 'name', 'code', 'short_code', 'is_active', 'users_count']) + [
                    'sales_count' => (int) ($sales[$s->id] ?? 0),
                    'revenue' => round((float) ($revenue[$s->id] ?? 0), 2),
                ]),
            'users' => $company->users()->orderBy('name')->get()
                ->map(fn (User $u) => $u->only(['id', 'name', 'email', 'role', 'is_active']) + ['google_linked' => (bool) $u->google_id]),
            'chip' => [
                'enabled' => $company->chip_enabled,
                'brand_id' => $company->chip_settings['brand_id'] ?? '',
                'has_key' => ! empty($company->chip_settings['secret_key']), // the key itself never leaves the server
                'payments' => ChipPayment::withoutGlobalScope('store')->whereIn('store_id', $company->stores()->pluck('id'))->latest()->limit(5)->get()
                    ->map->only(['id', 'amount', 'status', 'is_test', 'sale_id', 'error', 'created_at']),
            ],
            'productsCount' => DB::table('products')->where('company_id', $company->id)->count(),
            'invoices' => $company->invoices()->latest('created_at')->get()->map->toBillingArray(),
            'currency' => config('billing.currency'),
        ]);
    }

    /** Free / suspended switches, trial and paid-until dates, notes. */
    public function update(Request $request, Company $company): RedirectResponse
    {
        $data = $request->validate([
            'name' => ['required', 'string', 'max:255'],
            'plan' => ['required', Rule::in(Company::PLANS)],
            'is_free' => ['boolean'],
            'is_suspended' => ['boolean'],
            'suspended_reason' => ['nullable', 'string', 'max:255'],
            'trial_ends_at' => ['nullable', 'date'],
            'paid_until' => ['nullable', 'date'],
            'admin_notes' => ['nullable', 'string', 'max:5000'],
            'owner_id' => ['nullable', Rule::exists('users', 'id')->where('company_id', $company->id)],
        ]);

        $company->update([
            ...$data,
            'trial_ends_at' => ($data['trial_ends_at'] ?? null) ? \Illuminate\Support\Carbon::parse($data['trial_ends_at'])->endOfDay() : null,
            'suspended_reason' => ($data['is_suspended'] ?? false) ? ($data['suspended_reason'] ?? null) : null,
        ]);
        if (! $company->isBusiness()) {
            $this->billing->voidRenewals($company);
        }
        if ($company->owner_id) {
            User::whereKey($company->owner_id)->update(['role' => 'owner']);
        }

        return back()->with(['type' => 'success', 'message' => __(':name saved. Status: :status.', ['name' => $company->name, 'status' => __($company->fresh()->billingStatus())])]);
    }

    /** The merchant's own CHIP account, for a DuitNow QR per sale at the POS. Checked with CHIP before it is saved. */
    public function updateChip(Request $request, Company $company, ChipService $chip): RedirectResponse
    {
        $saved = $company->chip_settings ?? [];
        $data = $request->validate([
            'enabled' => ['required', 'boolean'],
            'brand_id' => ['nullable', 'uuid', 'required_if:enabled,true'],
            'secret_key' => ['nullable', 'string', 'max:500', Rule::requiredIf($request->boolean('enabled') && empty($saved['secret_key']))],
        ], [], ['brand_id' => __('brand ID'), 'secret_key' => __('secret key')]);

        if (! $data['enabled']) {
            $company->update(['chip_enabled' => false]);

            return back()->with(['type' => 'success', 'message' => __('CHIP payments are off for :name.', ['name' => $company->name])]);
        }
        try {
            $settings = $chip->connect($data['brand_id'], trim($data['secret_key'] ?? '') ?: $saved['secret_key']);
        } catch (ChipException $e) {
            throw ValidationException::withMessages(['secret_key' => $e->getMessage()]);
        }
        $company->update(['chip_enabled' => true, 'chip_settings' => $settings]);

        return back()->with(['type' => 'success', 'message' => __('CHIP accepted the keys. :name can now take DuitNow QR at the POS.', ['name' => $company->name])]);
    }

    /** Add a store for the company without charging for this month (included from the next bill). */
    public function storeStore(Request $request, Company $company): RedirectResponse
    {
        $request->merge(['short_code' => strtoupper(trim((string) $request->input('short_code')))]);
        $data = $request->validate([
            'name' => ['required', 'string', 'max:255'],
            'short_code' => ['nullable', 'string', 'regex:'.Store::SHORT_CODE_PATTERN, Rule::unique('stores', 'short_code')],
        ], ['short_code.regex' => __('Short code must be 2–6 capital letters or numbers, starting with a letter (e.g. KTN).')]);

        $store = DB::transaction(function () use ($company, $data) {
            $store = $this->billing->createStore($company, $data['name'], $data['short_code'] ?: null);
            $this->billing->refreshUpcomingRenewal($company);

            return $store;
        });

        return back()->with(['type' => 'success', 'message' => __('Store ":name" added to :name2 (not charged this month).', ['name' => $store->name, 'name2' => $company->name])]);
    }
}
