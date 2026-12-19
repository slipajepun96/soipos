<?php

namespace App\Billing;

use App\Models\SubscriptionInvoice;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * Bank transfer: the company pays to the account set on the master admin's Pricing page,
 * uploads the transfer slip, and the master admin marks the bill paid.
 */
class ManualGateway implements PaymentGateway
{
    public function name(): string
    {
        return 'manual';
    }

    public function payUrl(SubscriptionInvoice $invoice): ?string
    {
        return null;
    }

    public function handleWebhook(Request $request): Response
    {
        return response()->noContent(404);
    }
}
