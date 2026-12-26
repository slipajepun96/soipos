<?php

namespace App\Support;

use Illuminate\Http\Request;

/**
 * Requests for page data from the phone app. Its screens are inside the app (resources/js/pos-app/pages.jsx)
 * and only ask for their data, from another address than ours, so there are no cookies: the app sends
 * its sign-in (PosDevice) in a header, and the session belongs to that. Someone who is not signed in
 * sends a random value instead, for messages on the forgot-password screen.
 */
class AppPages
{
    public const TOKEN = 'X-App-Token';

    /** The page the app is on, for going back after a form: browsers do not send us its address. */
    public const PAGE = 'X-App-Page';

    public static function token(Request $request): ?string
    {
        $token = (string) $request->header(self::TOKEN);

        return strlen($token) >= 32 ? $token : null;
    }

    public static function sessionId(string $token): string
    {
        return substr(hash_hmac('sha256', 'app-session:'.$token, (string) config('app.key')), 0, 40);
    }
}
