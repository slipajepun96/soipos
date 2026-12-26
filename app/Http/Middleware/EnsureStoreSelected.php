<?php

namespace App\Http\Middleware;

use App\Support\CurrentStore;
use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Symfony\Component\HttpFoundation\Response;

/** Store pages need a signed-in user working in a store they may use. */
class EnsureStoreSelected
{
    public function handle(Request $request, Closure $next): Response
    {
        if (CurrentStore::id()) {
            return $next($request);
        }

        $user = $request->user();
        if ($user?->is_master_admin && ! $user->company_id && ! $request->session()->has('store_id')) {
            return redirect()->route('admin.dashboard');
        }

        // Signed in but no store yet (or it was closed meanwhile): pick one.
        if ($user?->is_active) {
            return $request->expectsJson()
                ? response()->json(['message' => __('Select your store first.')], 409)
                : redirect()->route('store.choose');
        }

        Auth::guard('web')->logout();
        $request->session()->invalidate();
        $request->session()->regenerateToken();

        $message = $user && ! $user->is_active
            ? __('Your account is disabled. Contact your administrator.')
            : __('Please log in.');

        return $request->expectsJson()
            ? response()->json(['message' => $message], 401)
            : redirect()->route('login')->with(['type' => 'error', 'message' => $message]);
    }
}
