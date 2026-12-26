<?php

namespace App\Http\Middleware;

use App\Models\Company;
use App\Support\CurrentCompany;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/** Tables are only for companies that run a restaurant. */
class EnsureRestaurant
{
    public function handle(Request $request, Closure $next): Response
    {
        abort_unless(Company::find(CurrentCompany::id())?->isRestaurant(), 404, __('Tables are for restaurants. The owner can change the business type in Settings.'));

        return $next($request);
    }
}
