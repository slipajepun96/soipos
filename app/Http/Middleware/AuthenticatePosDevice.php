<?php

namespace App\Http\Middleware;

use App\Models\PosDevice;
use App\Models\User;
use App\Support\CurrentStore;
use App\Support\PosLock;
use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Symfony\Component\HttpFoundation\Response;

/**
 * Requests of the POS inside the phone app: signed in with a device token instead of a session.
 * The seller (whose code was scanned on the phone) comes in the X-Pos-Seller header.
 */
class AuthenticatePosDevice
{
    public function handle(Request $request, Closure $next): Response
    {
        $device = PosDevice::findByToken($request->bearerToken());
        $user = $device ? User::find($device->user_id) : null;
        if ($device && $request->routeIs('api.pos.close')) { // logging out also works when the store is closed
            $request->attributes->set('pos_device', $device);

            return $next($request);
        }
        if (! $user?->canUseStore($device->store_id)) {
            return response()->json(['message' => __('You are signed out. Sign in again.')], 401);
        }

        Auth::setUser($user);
        $request->attributes->set('pos_device', $device);

        return CurrentStore::using($device->store_id, function () use ($request, $next) {
            [$id, $key] = array_pad(explode(':', (string) $request->header('X-Pos-Seller'), 2), 2, '');

            return PosLock::sellingAs(PosLock::verify($id, $key), fn () => $next($request));
        });
    }
}
