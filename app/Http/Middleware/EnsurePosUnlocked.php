<?php

namespace App\Http\Middleware;

use App\Support\PosLock;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/** POS pages open only after someone scanned their code; sales are recorded under that person. */
class EnsurePosUnlocked
{
    public function handle(Request $request, Closure $next): Response
    {
        if ($request->attributes->has('pos_device')) { // phone app: AuthenticatePosDevice checked the seller
            return PosLock::hasSeller() ? $next($request) : response()->json(['message' => __('Scan your code again to continue.')], 423);
        }
        if (PosLock::isOpen($request)) {
            return PosLock::sellingAs(PosLock::scannedBy($request), fn () => $next($request));
        }
        if ($request->expectsJson() || ! $request->isMethod('GET')) {
            return response()->json(['message' => __('The POS is locked. Refresh the page and scan a code.')], 423);
        }
        redirect()->setIntendedUrl($request->fullUrl());

        return redirect()->route('pos.lock');
    }
}
