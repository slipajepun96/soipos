<?php

namespace App\Http\Controllers\Auth;

use App\Http\Controllers\Controller;
use App\Models\Company;
use App\Models\PlatformSetting;
use App\Services\BillingService;
use App\Support\NativeApp;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Rules\Password;
use Inertia\Inertia;
use Inertia\Response;

/** Sign up: a new company with its first store; the person signing up becomes the owner. */
class RegisterCompanyController extends Controller
{
    public function create(Request $request): Response|RedirectResponse
    {
        if (NativeApp::is($request)) {
            return redirect()->route('login');
        }

        return Inertia::render('Auth/Register', [
            'plan' => $request->query('plan') === 'essential' ? 'essential' : 'business',
            'trialDays' => (int) PlatformSetting::number('trial_days'),
            'pricing' => [
                'base_price' => PlatformSetting::number('base_price'),
                'extra_store_price' => PlatformSetting::number('extra_store_price'),
                'essential_product_limit' => (int) PlatformSetting::number('essential_product_limit'),
                'business_store_limit' => (int) PlatformSetting::number('business_store_limit'),
                'currency' => config('billing.currency'),
            ],
        ]);
    }

    public function store(Request $request, BillingService $billing): RedirectResponse
    {
        $request->merge(['email' => strtolower(trim((string) $request->input('email')))]);
        $data = $request->validate([
            'plan' => ['nullable', Rule::in(Company::PLANS)],
            'company_name' => ['required', 'string', 'max:255'],
            'store_name' => ['required', 'string', 'max:255'],
            'name' => ['required', 'string', 'max:255'],
            'email' => ['required', 'string', 'email', 'max:255', 'unique:users,email'],
            'password' => ['required', 'confirmed', Password::defaults()],
            'accept_terms' => ['accepted'],
        ], [
            'company_name.required' => __('Enter your company or business name.'),
            'store_name.required' => __('Enter a name for your first store.'),
            'email.unique' => __('This email already has an account. Log in instead.'),
            'accept_terms.accepted' => __('Agree to the subscription terms to continue.'),
        ]);

        [$company, $store, $user] = $billing->signUp(trim($data['company_name']), trim($data['store_name']), [
            'name' => trim($data['name']),
            'email' => $data['email'],
            'password' => $data['password'],
        ], $data['plan'] ?? 'business');

        Auth::login($user);
        $request->session()->regenerate();
        $request->session()->put('store_id', $store->id);
        $user->forceFill(['last_store_id' => $store->id, 'locale' => app()->getLocale()])->save();

        $trial = $company->trial_ends_at?->translatedFormat('j M Y');

        return redirect()->route('onboarding.show')->with(['type' => 'success', 'message' => $trial
            ? __('Welcome to SoiPOS! :name is ready, free until :date.', ['name' => $company->name, 'date' => $trial])
            : __('Welcome to SoiPOS! :name is ready.', ['name' => $company->name])]);
    }
}
