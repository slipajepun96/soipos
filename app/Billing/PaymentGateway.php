<?php

namespace App\Billing;

use App\Models\Company;
use App\Models\SubscriptionInvoice;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * How companies pay their subscription bills. Chosen with BILLING_GATEWAY in .env
 * (config/billing.php). Bookkeeping stays in BillingService; a gateway only collects money
 * and reports it back by calling BillingService::markPaid(). Bank transfer always stays possible.
 */
interface PaymentGateway
{
    /** Short name stored on paid bills (payment_method), e.g. "manual" or "stripe". */
    public function name(): string;

    /** Bills can be paid online now. */
    public function isOnline(): bool;

    /** The smallest bill that can be paid online. */
    public function minimum(): float;

    /** Opens a payment page for the bill and returns its address. With $saveCard, a card then pays later bills by itself. */
    public function payUrl(SubscriptionInvoice $invoice, bool $saveCard): string;

    /** The customer came back from the payment page. Returns the bill once it is paid. */
    public function confirm(string $checkoutId): ?SubscriptionInvoice;

    /** Pays the bill with the company's saved card. Returns whether it is paid. */
    public function chargeSavedCard(SubscriptionInvoice $invoice): bool;

    public function forgetCard(Company $company): void;

    /** Payment notifications from the provider. */
    public function handleWebhook(Request $request): Response;
}
