<?php

namespace App\Billing;

use App\Models\Company;
use App\Models\SubscriptionInvoice;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * Bank transfer only: the company pays to the account set on the master admin's Pricing page,
 * uploads the transfer slip, and the master admin marks the bill paid.
 */
class ManualGateway implements PaymentGateway
{
    public function name(): string
    {
        return 'manual';
    }

    public function isOnline(): bool
    {
        return false;
    }

    public function minimum(): float
    {
        return 0;
    }

    public function payUrl(SubscriptionInvoice $invoice, bool $saveCard): string
    {
        abort(404);
    }

    public function confirm(string $checkoutId): ?SubscriptionInvoice
    {
        return null;
    }

    public function chargeSavedCard(SubscriptionInvoice $invoice): bool
    {
        return false;
    }

    public function forgetCard(Company $company): void {}

    public function handleWebhook(Request $request): Response
    {
        return response()->noContent(404);
    }
}
