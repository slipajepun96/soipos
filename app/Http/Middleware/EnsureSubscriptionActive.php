<?php

namespace App\Http\Middleware;

use App\Models\Company;
use App\Support\CurrentCompany;
use App\Support\NativeApp;
use Closure;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Symfony\Component\HttpFoundation\Response;

/**
 * Store pages only open while the store's company may operate (free, trial, paid, or in
 * the grace days). Otherwise owners go to the subscription page; staff see a notice.
 * Master admins can always enter, to help.
 */
class EnsureSubscriptionActive
{
    public function handle(Request $request, Closure $next): Response
    {
        $user = $request->user();
        $company = ($id = CurrentCompany::id()) ? Company::find($id) : null;

        if (! $company || $company->canOperate() || $user?->is_master_admin) {
            return $next($request);
        }

        $message = $company->billingStatus() === 'suspended'
            ? __('This account is suspended.').($company->suspended_reason ? " {$company->suspended_reason}" : '')
            : __('The subscription has expired.');

        if ($request->expectsJson()) {
            return response()->json(['message' => $message.' '.__('Renew it to continue.')], 402);
        }
        if (! NativeApp::is($request) && $user?->isOwner() && $user->company_id === $company->id) {
            return redirect()->route('company.show', ['tab' => 'billing'])->with(['type' => 'error', 'message' => $message.' '.__('Pay the bill below to continue.')]);
        }

        return Inertia::render('Company/Inactive', ['message' => $message, 'companyName' => $company->name])
            ->toResponse($request)->setStatusCode(402);
    }
}
