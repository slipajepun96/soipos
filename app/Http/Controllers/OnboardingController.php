<?php

namespace App\Http\Controllers;

use App\Models\Company;
use App\Models\DiningTable;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Inertia\Inertia;
use Inertia\Response;

/** First screen after sign-up: what kind of business is it? It decides how selling works. */
class OnboardingController extends Controller
{
    public function show(Request $request): Response|RedirectResponse
    {
        return $this->company($request)->business_type
            ? redirect()->route('dashboard')
            : Inertia::render('Onboarding');
    }

    public function store(Request $request): RedirectResponse
    {
        $data = $request->validate([
            'business_type' => ['required', Rule::in(Company::BUSINESS_TYPES)],
            'tables' => ['nullable', 'integer', 'min:0', 'max:100'],
        ], ['business_type.required' => __('Choose what you run.')], ['tables' => __('number of tables')]);

        $company = $this->company($request);
        $company->update(['business_type' => $data['business_type']]);
        if ($company->isRestaurant() && DiningTable::doesntExist()) {
            foreach (range(1, (int) ($data['tables'] ?? 0)) as $n) {
                if (($data['tables'] ?? 0) > 0) {
                    DiningTable::create(['name' => (string) $n]);
                }
            }
        }

        return redirect()->route('setup.show');
    }

    private function company(Request $request): Company
    {
        $user = $request->user();
        abort_unless($user->isOwner() && $user->company_id, 403);

        return Company::findOrFail($user->company_id);
    }
}
