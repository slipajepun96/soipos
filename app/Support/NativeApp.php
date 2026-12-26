<?php

namespace App\Support;

use Illuminate\Http\Request;

/**
 * Requests from the iPhone / Android app (see capacitor.config.ts). The stores do not allow
 * selling a subscription outside their own payment systems, so in the app there is no sign-up,
 * pricing or billing: companies sign up and pay on the website.
 */
class NativeApp
{
    public static function is(Request $request): bool
    {
        return AppPages::token($request) !== null || str_contains((string) $request->userAgent(), 'SoiPOSApp');
    }
}
