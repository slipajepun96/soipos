<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/** Cashiers only use the POS: every other store page is closed unless listed here. */
class EnsureRoleAllowed
{
    private const CASHIER_ROUTES = [
        'sales.pos', 'sales.checkout', 'pos.*', // pos.tables.*: waiters take orders
        'sales.receipt', 'sales.receipt.a4', 'sales.invoice', 'sales.payments.proof.store', // finish and print a sale
        'sales.void',                                                   // needs a manager's code
        'sales.events.jointPos', 'sales.events.jointCheckout', 'sales.joint.receipt', 'sales.joint.proof',
    ];

    public function handle(Request $request, Closure $next): Response
    {
        if (! $request->user()?->isCashier() || $request->routeIs(...self::CASHIER_ROUTES)) {
            return $next($request);
        }
        if ($request->isMethod('GET') && ! $request->expectsJson()) {
            return redirect()->route('sales.pos');
        }
        abort(403, __('Cashiers can only use the POS.'));
    }
}
