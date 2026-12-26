<?php

namespace App\Http\Controllers\Auth;

use App\Http\Controllers\Controller;
use App\Models\User;
use Illuminate\Auth\Events\Lockout;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;
use Inertia\Response;

/** Company owners and staff: email and password. (Master admins use Google at /admin/login.) */
class AuthenticatedSessionController extends Controller
{
    public function create(Request $request): Response
    {
        $intended = (string) $request->session()->get('url.intended');

        return Inertia::render('Auth/Login', [
            'status' => session('status'),
            'intended' => $intended === '' ? null : Str::after($intended, $request->getSchemeAndHttpHost()), // for the phone app's own login
        ]);
    }

    public function store(Request $request): RedirectResponse
    {
        [$user, $stores] = self::checkCredentials($request);

        Auth::login($user, $request->boolean('remember'));
        $request->session()->regenerate();
        $request->session()->forget('store_id');

        return StoreSessionController::enterAfterLogin($request, $user, $stores);
    }

    /**
     * Email and password of a company member, also for the phone app's login screen.
     *
     * @return array{0:User,1:Collection} the user and the stores they may open
     */
    public static function checkCredentials(Request $request): array
    {
        $request->merge(['email' => strtolower(trim((string) $request->input('email')))]);
        $credentials = $request->validate([
            'email' => ['required', 'string', 'email'],
            'password' => ['required', 'string'],
        ]);

        $throttleKey = Str::transliterate($credentials['email'].'|'.$request->ip());
        if (RateLimiter::tooManyAttempts($throttleKey, 5)) {
            event(new Lockout($request));
            throw ValidationException::withMessages([
                'email' => __('Too many attempts. Try again in :seconds seconds.', ['seconds' => RateLimiter::availableIn($throttleKey)]),
            ]);
        }

        if (! Auth::validate($credentials)) {
            RateLimiter::hit($throttleKey);
            throw ValidationException::withMessages(['email' => __('The email or password is wrong.')]);
        }
        RateLimiter::clear($throttleKey);

        /** @var User $user */
        $user = User::whereRaw('LOWER(email) = ?', [$credentials['email']])->firstOrFail();
        if (! $user->is_active) {
            throw ValidationException::withMessages(['email' => __('Your account is disabled. Contact your company owner.')]);
        }
        if (! $user->company_id) {
            throw ValidationException::withMessages(['email' => __('This account does not belong to a company. Platform admins use the admin login.')]);
        }
        $stores = $user->availableStores();
        if ($stores->isEmpty() && ! $user->isOwner()) {
            throw ValidationException::withMessages(['email' => __('You are not assigned to any open store yet. Ask your company owner.')]);
        }

        return [$user, $stores];
    }

    public function destroy(Request $request): RedirectResponse
    {
        Auth::guard('web')->logout();

        $request->session()->invalidate();

        $request->session()->regenerateToken();

        return redirect('/');
    }
}
