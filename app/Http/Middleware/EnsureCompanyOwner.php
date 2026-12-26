<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/** Company pages (stores, staff, subscription) are for the company owner. */
class EnsureCompanyOwner
{
    public function handle(Request $request, Closure $next): Response
    {
        $user = $request->user();
        abort_unless($user?->is_active && $user->isOwner(), 403, __('Only the company owner can open this page.'));

        return $next($request);
    }
}
