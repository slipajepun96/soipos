<?php

namespace App\Http\Controllers\Auth;

use App\Http\Controllers\Controller;
use App\Models\Store;
use App\Models\User;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Collection;
use Inertia\Inertia;
use Inertia\Response;

/** Which store a signed-in person works in: picked after login, and switched any time. */
class StoreSessionController extends Controller
{
    /**
     * Right after login: go straight into the store used last time (or the only one);
     * otherwise let them choose. Owners without an open store go to their company page.
     */
    public static function enterAfterLogin(Request $request, User $user, Collection $stores): RedirectResponse
    {
        $pick = self::usualStore($user, $stores);
        if ($pick) {
            $request->session()->put('store_id', $pick->id);

            return redirect()->intended(route('dashboard'));
        }
        if ($stores->isEmpty() && $user->isOwner()) {
            return redirect()->route('company.show')->with(['type' => 'error', 'message' => __('All your stores are closed. Reopen or add a store to continue.')]);
        }

        return redirect()->route('store.choose');
    }

    /** The store used last time, or the only one. */
    public static function usualStore(User $user, Collection $stores): ?Store
    {
        return $stores->firstWhere('id', $user->last_store_id) ?? ($stores->count() === 1 ? $stores->first() : null);
    }

    public function create(Request $request): Response|RedirectResponse
    {
        $user = $request->user();
        if ($user->is_master_admin && ! $user->company_id) {
            return redirect()->route('admin.dashboard');
        }

        return Inertia::render('Auth/ChooseStore', [
            'stores' => $user->availableStores()->map->only(['id', 'name']),
            'currentStoreId' => $request->session()->get('store_id'),
            'isOwner' => $user->isOwner(),
        ]);
    }

    public function store(Request $request): RedirectResponse
    {
        $request->validate(['store_id' => ['required', 'string']], ['store_id.required' => __('Select a store.')]);
        $user = $request->user();
        if (! $user->canUseStore($request->input('store_id'))) {
            return back()->withErrors(['store_id' => __('You cannot use that store.')]);
        }

        $request->session()->put('store_id', $request->input('store_id'));
        if ($user->company_id) {
            $user->forceFill(['last_store_id' => $request->input('store_id')])->save();
        }

        return redirect()->route('dashboard');
    }
}
