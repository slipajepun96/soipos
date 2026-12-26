<?php

namespace App\Http\Middleware;

use App\Models\Company;
use App\Support\CurrentCompany;
use App\Support\NativeApp;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/** The Essential plan has the POS, products and inventory. These pages need Business. */
class EnsurePlanAllows
{
    private const BUSINESS_ROUTES = [
        'sales.index', 'sales.tax', 'sales.tax.*',
        'sales.quotations.*', 'sales.invoices.*', 'sales.versions.*', 'sales.payments.store', 'sales.payments.destroy',
        'sales.events.*', 'sales.joint.*',
        'preorders.*', 'pos.preorders.*', 'api.pos.preorders.*',
    ];

    public function handle(Request $request, Closure $next): Response
    {
        if (! $request->routeIs(...self::BUSINESS_ROUTES) || Company::find(CurrentCompany::id())?->isBusiness() !== false) {
            return $next($request);
        }

        // The phone app may not mention buying a plan.
        $message = NativeApp::is($request) ? __('This is not part of your plan.') : __('This is part of the Business plan.');
        if ($request->expectsJson() || ! $request->isMethod('GET')) {
            abort(403, $message);
        }
        $to = ! NativeApp::is($request) && $request->user()?->isOwner()
            ? route('company.show', ['tab' => 'billing'])
            : route('dashboard');

        return redirect($to)->with(['type' => 'error', 'message' => $message]);
    }
}
