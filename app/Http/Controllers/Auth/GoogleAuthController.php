<?php

namespace App\Http\Controllers\Auth;

use App\Http\Controllers\Controller;
use App\Models\User;
use GuzzleHttp\Client;
use GuzzleHttp\Exception\BadResponseException;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Str;
use Laravel\Socialite\Facades\Socialite;
use Laravel\Socialite\Two\InvalidStateException;
use Throwable;

/**
 * Google sign-in is only for the platform's master admins (/admin/login).
 * Company owners and staff sign in with email and password.
 */
class GoogleAuthController extends Controller
{
    public function redirect(Request $request): RedirectResponse
    {
        if (! config('services.google.client_id') || ! config('services.google.client_secret')) {
            return $this->fail(__('Sign in with Google is not set up yet. Add GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET to the .env file.'));
        }

        return Socialite::driver('google')
            ->with(['prompt' => 'select_account'])   // always let them pick the account
            ->redirect();
    }

    /** Back from Google: only an active master admin gets in. */
    public function callback(Request $request): RedirectResponse
    {
        if ($request->has('error')) { // e.g. pressed Cancel on Google's page
            return $this->fail(__('Google sign-in was cancelled.'));
        }

        try {
            // Verify Google's SSL certificate with the CA bundle shipped in the project, so the
            // token exchange works even when the server's php.ini has no curl.cainfo (e.g. PHP on Windows).
            $google = Socialite::driver('google')
                ->setHttpClient(new Client(['verify' => resource_path('certs/cacert.pem'), 'timeout' => 15]))
                ->user();
        } catch (Throwable $e) {
            report($e);

            return $this->fail(__('Google sign-in failed: :reason', ['reason' => $this->describe($e)]));
        }

        $email = strtolower((string) $google->getEmail());
        if ($email === '' || (($google->user['email_verified'] ?? true) === false)) {
            return $this->fail(__('Your Google account has no verified email address.'));
        }

        // Match the linked Google id first, then the email.
        $user = User::where('google_id', $google->getId())->first()
            ?? User::whereRaw('LOWER(email) = ?', [$email])->first();

        if (! $user || ! $user->is_master_admin || ! $user->is_active
            || ($user->google_id && $user->google_id !== $google->getId())) {
            return $this->fail(__('This Google account (:email) is not a master admin. Store users log in with email and password.', ['email' => $email]));
        }

        $user->forceFill([
            'google_id' => $google->getId(),
            'avatar' => $google->getAvatar(),
            'email_verified_at' => $user->email_verified_at ?? now(),
        ])->save();

        Auth::login($user);
        $request->session()->regenerate();
        $request->session()->forget('store_id');

        return redirect()->route('admin.dashboard');
    }

    /** The exact reason the Google exchange failed, e.g. "[ConnectException] cURL error 60: ..." */
    private function describe(Throwable $e): string
    {
        // Session lost between leaving for Google and coming back (state mismatch); it has no message of its own.
        if ($e instanceof InvalidStateException) {
            return '[InvalidStateException] '.__('The sign-in session was lost or expired (state mismatch). Start again from the login page, and make sure cookies are allowed.');
        }

        $message = $e->getMessage() ?: 'no message';

        // Google answered with an HTTP error: show its own error code and description (Guzzle truncates the body).
        if ($e instanceof BadResponseException) {
            $body = (string) $e->getResponse()->getBody();
            $json = json_decode($body, true);
            $reason = is_array($json) && is_string($json['error'] ?? null)
                ? $json['error'].(is_string($json['error_description'] ?? null) ? ' - '.$json['error_description'] : '')
                : $body;
            $message = 'HTTP '.$e->getResponse()->getStatusCode().' from Google: '.$reason;
        }

        // Drop Guzzle's "(see https://curl.se/...)" pointer; keep the rest exactly.
        $message = trim(preg_replace('/\s*\(see https:\/\/curl\.se\/[^)]*\)/', '', $message));

        return '['.class_basename($e).'] '.Str::limit($message, 500);
    }

    private function fail(string $message): RedirectResponse
    {
        return redirect()->route('admin.login')->withErrors(['google' => $message]);
    }
}
