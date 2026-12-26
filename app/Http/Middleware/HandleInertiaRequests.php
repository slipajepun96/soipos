<?php

namespace App\Http\Middleware;

use App\Support\AppPages;
use Illuminate\Http\Request;
use Inertia\Middleware;

class HandleInertiaRequests extends Middleware
{
    /**
     * The root template that is loaded on the first page visit.
     *
     * @var string
     */
    protected $rootView = 'app';

    /**
     * Determine the current asset version.
     */
    public function version(Request $request): ?string
    {
        // The phone app has its own copy of the screens: a new website build must not make it reload.
        return AppPages::token($request) === null ? parent::version($request) : null;
    }

    /**
     * Define the props that are shared by default.
     *
     * @return array<string, mixed>
     */
    public function share(Request $request): array
    {
        return [
            ...parent::share($request),
            'locale' => app()->getLocale(),
            'auth' => [
                'user' => $request->user(),
            ],
            // The store this session works in (null on public and admin pages).
            'store' => fn () => ($id = \App\Support\CurrentStore::id())
                ? \App\Models\Store::whereKey($id)->first(['id', 'name', 'code'])
                : null,
            // The company of the current store (or the user's own), with its subscription for the banner.
            'company' => function () use ($request) {
                $user = $request->user();
                $companyId = \App\Support\CurrentCompany::id() ?? $user?->company_id;
                $company = $companyId ? \App\Models\Company::find($companyId) : null;
                if (! $company) {
                    return null;
                }

                return [
                    'id' => $company->id,
                    'name' => $company->name,
                    'plan' => $company->plan,
                    'business_type' => $company->business_type,
                    'is_owner' => (bool) ($user?->isOwner() && $user->company_id === $company->id),
                    'setup_done' => $company->setup_completed_at !== null,
                    'subscription' => $company->subscriptionSummary(),
                    'store_count' => $user?->company_id === $company->id ? $user->availableStores()->count() : 1,
                ];
            },
            // On the POS: who scanned their code, and so whose name sales are recorded under.
            'seller' => fn () => $request->routeIs('sales.pos', 'sales.events.jointPos') ? \App\Support\PosLock::recordedBy()?->only(['id', 'name']) : null,
            // Controllers flash either message+type, or success / error.
            'flash' => fn () => [
                'message' => $request->session()->get('message')
                    ?? $request->session()->get('success')
                    ?? $request->session()->get('error'),
                'type' => $request->session()->get('type')
                    ?? ($request->session()->has('error') ? 'error' : ($request->session()->has('success') ? 'success' : null)),
            ],
        ];
    }
}
