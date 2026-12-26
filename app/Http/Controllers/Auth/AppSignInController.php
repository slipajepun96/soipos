<?php

namespace App\Http\Controllers\Auth;

use App\Http\Controllers\Controller;
use App\Models\PosDevice;
use App\Models\User;
use App\Support\NativeApp;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Str;

/**
 * Login screen of the phone app. One login signs in the POS and all other screens (a device token).
 * Tickets are for app version 1.0, which opened the website's pages: they work once, for a minute.
 */
class AppSignInController extends Controller
{
    /** Answers with the sign-in, or with `stores` when one must be chosen first (sent again with store_id). */
    public function login(Request $request): JsonResponse
    {
        $request->validate(['store_id' => ['nullable', 'string']]);
        [$user, $stores] = AuthenticatedSessionController::checkCredentials($request);

        if ($stores->isEmpty()) { // an owner whose stores are all closed: only the company page
            return response()->json([
                'token' => PosDevice::issue($user, null),
                'user' => $user->only(['id', 'role', 'locale']),
                'store_id' => null,
                'ticket' => self::ticket($user, null),
            ], 201);
        }
        $chosen = $stores->firstWhere('id', $request->input('store_id'));
        $store = $chosen ?? StoreSessionController::usualStore($user, $stores);
        if (! $store) {
            return response()->json(['stores' => $stores->map->only(['id', 'name'])->values(), 'user' => $user->only(['name'])]);
        }
        if ($chosen) {
            $user->forceFill(['last_store_id' => $chosen->id])->save();
        }

        return response()->json([
            'token' => PosDevice::issue($user, $store->id),
            'user' => $user->only(['id', 'role', 'locale']),
            'store_id' => $store->id,
            'ticket' => self::ticket($user, $store->id),
        ], 201);
    }

    /** A signed-in phone opens the website again after its session there ended. */
    public function newTicket(Request $request): JsonResponse
    {
        return response()->json(['ticket' => self::ticket($request->user(), $request->attributes->get('pos_device')->store_id)]);
    }

    /** The app's window arrives with a ticket (a form post, so it is never part of an address). */
    public function enter(Request $request): RedirectResponse
    {
        $ticket = (string) $request->input('ticket');
        $for = NativeApp::is($request) && $ticket !== '' ? Cache::pull(self::key($ticket)) : null;
        $user = $for ? User::find($for['user_id']) : null;
        if (! $user?->is_active || ($for['store_id'] && ! $user->canUseStore($for['store_id']))) {
            return redirect()->route('login');
        }

        Auth::login($user);
        $request->session()->regenerate();
        $request->session()->put('store_id', $for['store_id']);

        if (! $for['store_id']) {
            return redirect()->route('company.show');
        }
        $to = (string) $request->input('to'); // the page that asked to log in; only ever one of ours
        $path = preg_match('#^/(?![/\\\\])[^\s\\\\]*$#', $to) ? $to : null;

        return $path ? redirect($path) : redirect()->route('dashboard');
    }

    private static function ticket(User $user, ?string $storeId): string
    {
        $ticket = Str::random(64);
        Cache::put(self::key($ticket), ['user_id' => $user->getKey(), 'store_id' => $storeId], now()->addMinute());

        return $ticket;
    }

    private static function key(string $ticket): string
    {
        return 'app-ticket:'.hash('sha256', $ticket);
    }
}
