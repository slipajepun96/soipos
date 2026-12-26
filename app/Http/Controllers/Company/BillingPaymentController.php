<?php

namespace App\Http\Controllers\Company;

use App\Billing\PaymentGateway;
use App\Http\Controllers\Controller;
use App\Models\Store;
use App\Models\SubscriptionInvoice;
use App\Services\BillingService;
use App\Support\NativeApp;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;
use Stripe\Exception\ApiErrorException;
use Symfony\Component\HttpFoundation\Response;

/** The owner pays bills online, and switches add-ons. Not in the phone app: the stores do not allow it. */
class BillingPaymentController extends Controller
{
    public function __construct(private PaymentGateway $gateway) {}

    public function pay(Request $request, SubscriptionInvoice $invoice): Response
    {
        abort_if(NativeApp::is($request), 403);
        abort_unless($invoice->company_id === $request->user()->company_id && $this->gateway->isOnline(), 404);
        if ($invoice->status !== 'unpaid') {
            throw ValidationException::withMessages(['invoice' => __('Bill :number is already :status.', ['number' => $invoice->number, 'status' => __($invoice->status)])]);
        }
        if ($invoice->amount < $this->gateway->minimum()) {
            throw ValidationException::withMessages(['invoice' => __('This bill is too small to pay online. Pay it by bank transfer.')]);
        }

        try {
            return Inertia::location($this->gateway->payUrl($invoice, $request->boolean('save_card')));
        } catch (ApiErrorException $e) {
            report($e);

            return $this->billingPage('error', __('Online payment is not available right now. Try again later, or pay by bank transfer.'));
        }
    }

    /** Back from the payment page. */
    public function returned(Request $request): RedirectResponse
    {
        try {
            $invoice = $this->gateway->confirm((string) $request->query('checkout'));
        } catch (ApiErrorException $e) {
            report($e);
            $invoice = null;
        }

        return $invoice?->status === 'paid' && $invoice->company_id === $request->user()->company_id
            ? $this->billingPage('success', __('Bill :number is paid. Thank you!', ['number' => $invoice->number]))
            : $this->billingPage('success', __('Your payment is being confirmed. The bill changes to paid by itself.'));
    }

    public function forgetCard(Request $request): RedirectResponse
    {
        abort_if(NativeApp::is($request), 403);
        $this->gateway->forgetCard($request->user()->company()->firstOrFail());

        return back()->with(['type' => 'success', 'message' => __('Card removed. You pay each bill yourself again.')]);
    }

    public function qrOrdering(Request $request, Store $store, BillingService $billing): RedirectResponse
    {
        abort_if(NativeApp::is($request), 403);
        $company = $request->user()->company()->firstOrFail();
        abort_unless($store->company_id === $company->id, 404);
        $on = $request->validate(['enabled' => ['required', 'boolean']])['enabled'];
        $invoice = $billing->setQrOrdering($company, $store, (bool) $on);

        return back()->with(['type' => 'success', 'message' => ($on ? __('QR ordering is on for :name.', ['name' => $store->name]) : __('QR ordering is off for :name.', ['name' => $store->name]))
            .($invoice ? ' '.__('Bill :number of :amount covers the rest of this month.', ['number' => $invoice->number, 'amount' => config('billing.currency').' '.number_format($invoice->amount, 2)]) : '')]);
    }

    private function billingPage(string $type, string $message): RedirectResponse
    {
        return redirect()->route('company.show', ['tab' => 'billing'])->with(['type' => $type, 'message' => $message]);
    }
}
