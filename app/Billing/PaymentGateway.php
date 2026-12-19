<?php

namespace App\Billing;

use App\Models\SubscriptionInvoice;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * How companies pay their subscription bills. Chosen with BILLING_GATEWAY in .env
 * (config/billing.php). Bookkeeping stays in BillingService; a gateway only collects money
 * and reports it back by calling BillingService::markPaid().
 *
 * Adding Stripe later:
 *  1. composer require stripe/stripe-php, set STRIPE_KEY / STRIPE_SECRET / STRIPE_WEBHOOK_SECRET.
 *  2. StripeGateway::payUrl() creates a Checkout Session for the bill (amount in sen, currency myr,
 *     metadata.invoice_id = bill id, customer = companies.stripe_customer_id) and returns its url.
 *  3. StripeGateway::handleWebhook() verifies the signature and, on checkout.session.completed,
 *     calls markPaid($invoice, 'stripe', $session->payment_intent) and saves gateway_reference.
 *  4. Register it in config/billing.php and set BILLING_GATEWAY=stripe. The webhook route
 *     (POST /billing/webhook) is already wired to the active gateway.
 */
interface PaymentGateway
{
    /** Short name stored on paid bills (payment_method), e.g. "manual" or "stripe". */
    public function name(): string;

    /**
     * Where the customer pays this bill online, or null when they pay offline
     * (bank transfer: the subscription page shows the bank details and a proof upload).
     */
    public function payUrl(SubscriptionInvoice $invoice): ?string;

    /** Payment notifications from the provider. */
    public function handleWebhook(Request $request): Response;
}
