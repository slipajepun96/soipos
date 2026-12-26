<?php

namespace App\Http\Middleware;

use App\Models\PosDevice;
use App\Models\User;
use App\Support\AppPages;
use Illuminate\Contracts\Session\Session;
use Illuminate\Http\Request;
use Illuminate\Session\Middleware\StartSession as BaseStartSession;
use Illuminate\Support\Facades\Auth;
use Symfony\Component\HttpFoundation\Response;

/** The normal session, except for the phone app's pages: see AppPages. */
class StartSession extends BaseStartSession
{
    public function getSession(Request $request)
    {
        $token = AppPages::token($request);
        if ($token === null) {
            return parent::getSession($request);
        }

        return tap($this->manager->driver(), fn ($session) => $session->setId(AppPages::sessionId($token)));
    }

    protected function startSession(Request $request, $session)
    {
        $session = parent::startSession($request, $session);
        if (($token = AppPages::token($request)) !== null) {
            $this->signIn($request, $session, $token);
        }

        return $session;
    }

    private function signIn(Request $request, Session $session, string $token): void
    {
        $page = (string) $request->header(AppPages::PAGE);
        $request->headers->set('referer', url(preg_match('#^/(?![/\\\\])[^\s\\\\]*$#', $page) ? $page : '/'));

        $device = PosDevice::findByToken($token);
        $user = $device ? User::find($device->user_id) : null;
        if (! $user?->is_active) {
            return; // the pages answer with the login screen
        }
        Auth::guard('web')->setUser($user); // for this request only: the token is checked every time
        $request->attributes->set('app_device', $device);
        if (! $session->has('store_id') && $device->store_id) {
            $session->put('store_id', $device->store_id);
        }
    }

    protected function addCookieToResponse(Response $response, Session $session)
    {
        if (AppPages::token(request()) === null) {
            parent::addCookieToResponse($response, $session);
        }
    }
}
