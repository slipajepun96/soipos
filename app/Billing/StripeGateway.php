<?php

namespace App\Billing;

use App\Models\Company;
use App\Models\SubscriptionInvoice;
use App\Services\BillingService;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
use Stripe\Exception\ApiErrorException;
use Stripe\Exception\CardException;
use Stripe\Exception\InvalidRequestException;
use Stripe\Exception\SignatureVerificationException;
use Stripe\PaymentIntent;
use Stripe\StripeClient;
use Stripe\Webhook;
use Symfony\Component\HttpFoundation\Response;

/**
 * Bills paid on Stripe's payment page (card, FPX and whatever is switched on in the Stripe Dashboard),
 * or by themselves with a card the owner chose to save. The amount and dates are ours (BillingService);
 * Stripe only takes the money, so Stripe's own "Subscriptions" are not used.
 *
 * Setting up: STRIPE_SECRET, and a webhook in the Dashboard to https://…/billing/webhook for
 * payment_intent.succeeded, whose signing secret is STRIPE_WEBHOOK_SECRET. Then BILLING_GATEWAY=stripe.
 */
class StripeGateway implements PaymentGateway
{
    private const CURRENCY = 'myr';

    public function __construct(private BillingService $billing) {}

    public function name(): string
    {
        return 'stripe';
    }

    public function isOnline(): bool
    {
        return filled(config('billing.stripe.secret'));
    }

    public function minimum(): float
    {
        return 2.0; // Stripe's for ringgit
    }

    public function payUrl(SubscriptionInvoice $invoice, bool $saveCard): string
    {
        $this->closeLastCheckout($invoice);
        $metadata = ['invoice_id' => $invoice->id, 'save_card' => $saveCard ? '1' : '0'];
        $open = fn () => $this->stripe()->checkout->sessions->create([
            'mode' => 'payment',
            'customer' => $this->customer($invoice->company),
            'client_reference_id' => $invoice->id,
            'line_items' => [[
                'quantity' => 1,
                'price_data' => [
                    'currency' => self::CURRENCY,
                    'unit_amount' => self::sen($invoice),
                    'product_data' => ['name' => config('app.name').' '.$invoice->number, 'description' => $invoice->description],
                ],
            ]],
            'payment_intent_data' => ['description' => "{$invoice->number}: {$invoice->description}", 'metadata' => $metadata],
            // Stripe fills in {CHECKOUT_SESSION_ID}, so it may not be encoded.
            'success_url' => route('company.billing.return').'?checkout={CHECKOUT_SESSION_ID}',
            'cancel_url' => route('company.show', ['tab' => 'billing']),
        ] + ($saveCard ? ['payment_method_options' => ['card' => ['setup_future_usage' => 'off_session']]] : []));

        try {
            $session = $open();
        } catch (InvalidRequestException $e) {
            if ($e->getStripeParam() !== 'customer') {
                throw $e;
            }
            // Not known there: made with other keys (test, then live). Its card is of no use either.
            $invoice->company->forceFill(['stripe_customer_id' => null, 'stripe_payment_method_id' => null, 'stripe_card' => null])->save();
            $session = $open();
        }
        $invoice->forceFill(['checkout_id' => $session->id])->save();

        return $session->url;
    }

    public function confirm(string $checkoutId): ?SubscriptionInvoice
    {
        $session = $this->stripe()->checkout->sessions->retrieve($checkoutId, ['expand' => ['payment_intent']]);

        return $session->payment_intent instanceof PaymentIntent ? $this->settle($session->payment_intent) : null;
    }

    public function chargeSavedCard(SubscriptionInvoice $invoice): bool
    {
        $company = $invoice->company;
        try {
            $this->closeLastCheckout($invoice);
        } catch (ValidationException) {
            return $invoice->fresh()->status === 'paid'; // paid, or being paid, by hand
        } catch (ApiErrorException $e) {
            report($e);

            return false;
        }

        $attempt = $invoice->auto_pay_attempts + 1;
        try {
            $payment = $this->stripe()->paymentIntents->create([
                'amount' => self::sen($invoice),
                'currency' => self::CURRENCY,
                'customer' => $company->stripe_customer_id,
                'payment_method' => $company->stripe_payment_method_id,
                'payment_method_types' => ['card'],
                'off_session' => true,
                'confirm' => true,
                'description' => "{$invoice->number}: {$invoice->description}",
                'metadata' => ['invoice_id' => $invoice->id],
            ], ['idempotency_key' => "bill-{$invoice->id}-{$attempt}-".self::sen($invoice)]); // trying again never charges twice
        } catch (CardException|InvalidRequestException $e) {
            if ($e instanceof InvalidRequestException) {
                report($e);
            }
            $reason = $e instanceof CardException ? $e->getMessage() : 'The saved card cannot be used any more.';
            $invoice->forceFill(['auto_pay_attempts' => $attempt, 'auto_pay_error' => Str::limit($reason, 250, '')])->save();

            return false;
        } catch (ApiErrorException $e) {
            report($e); // no answer: the same attempt again next time, and the webhook tells if it went through

            return false;
        }
        $invoice->forceFill(['auto_pay_attempts' => $attempt])->save();

        return $this->settle($payment)?->status === 'paid';
    }

    public function forgetCard(Company $company): void
    {
        $card = $company->stripe_payment_method_id;
        $company->forceFill(['stripe_payment_method_id' => null, 'stripe_card' => null])->save();
        if ($card) {
            try {
                $this->stripe()->paymentMethods->detach($card);
            } catch (ApiErrorException $e) {
                report($e); // we no longer use it, which is what counts
            }
        }
    }

    public function handleWebhook(Request $request): Response
    {
        $secret = config('billing.stripe.webhook_secret');
        abort_if(blank($secret), 503, 'STRIPE_WEBHOOK_SECRET is not set.');
        try {
            $event = Webhook::constructEvent($request->getContent(), (string) $request->header('Stripe-Signature'), $secret);
        } catch (SignatureVerificationException|\UnexpectedValueException) {
            abort(400, 'Invalid signature.');
        }
        if ($event->type === 'payment_intent.succeeded') {
            $this->settle($event->data->object);
        }

        return response()->noContent();
    }

    /** Books a payment that went through. Safe to call again: the webhook and the customer's return both do. */
    private function settle(PaymentIntent $payment): ?SubscriptionInvoice
    {
        $id = $payment->metadata['invoice_id'] ?? null;
        if (! $id || $payment->status !== PaymentIntent::STATUS_SUCCEEDED) {
            return null;
        }

        [$invoice, $isNew] = DB::transaction(function () use ($id, $payment) {
            $invoice = SubscriptionInvoice::lockForUpdate()->find($id);
            if (! $invoice || ($invoice->status === 'paid' && $invoice->gateway_reference === $payment->id)) {
                return [$invoice, false];
            }
            $received = $payment->currency === self::CURRENCY ? $payment->amount_received : 0;
            $short = $received < self::sen($invoice);
            if ($invoice->status !== 'unpaid' || $short || $received > self::sen($invoice)) {
                $this->tellAdmin($invoice, $payment, match (true) {
                    $invoice->status !== 'unpaid' => "the bill was already {$invoice->status}",
                    $short => 'the bill has gone up since, and is still unpaid',
                    default => 'the bill has gone down since',
                });
            }
            if ($invoice->status !== 'unpaid' || $short) {
                return [$invoice, false];
            }
            $this->billing->markPaid($invoice, 'stripe', $payment->id);
            $invoice->forceFill(['gateway_reference' => $payment->id, 'auto_pay_error' => null])->save();

            return [$invoice, true];
        });

        if ($isNew && ($payment->metadata['save_card'] ?? '0') === '1') {
            $this->saveCard($invoice->company()->first(), $payment);
        }

        return $invoice;
    }

    /** Money arrived that does not fit the bill: the master admin decides, on the company's notes. */
    private function tellAdmin(SubscriptionInvoice $invoice, PaymentIntent $payment, string $why): void
    {
        $company = $invoice->company()->lockForUpdate()->first();
        if (str_contains((string) $company->admin_notes, $payment->id)) {
            return;
        }
        $note = now()->format('j M Y').": Stripe payment {$payment->id} of RM ".number_format($payment->amount_received / 100, 2)
            ." for {$invoice->number}, but {$why}. Check it, and refund in Stripe if needed.";
        Log::warning($note);
        $company->update(['admin_notes' => trim("{$note}\n{$company->admin_notes}")]);
    }

    private function saveCard(Company $company, PaymentIntent $payment): void
    {
        try {
            $method = $this->stripe()->paymentMethods->retrieve(is_string($payment->payment_method) ? $payment->payment_method : $payment->payment_method->id);
        } catch (ApiErrorException $e) {
            report($e); // the bill is paid; the card can be saved with the next one

            return;
        }
        if ($method->type !== 'card') {
            return; // e.g. FPX: each payment needs the customer
        }
        $company->forceFill([
            'stripe_payment_method_id' => $method->id,
            'stripe_card' => Str::title($method->card->brand).' '.$method->card->last4,
        ])->save();
        $company->invoices()->where('status', 'unpaid')->update(['auto_pay_attempts' => 0, 'auto_pay_error' => null]);
    }

    /** Only one payment page per bill can take money. Throws when the last one was used after all. */
    private function closeLastCheckout(SubscriptionInvoice $invoice): void
    {
        if (! $invoice->checkout_id) {
            return;
        }
        $sessions = $this->stripe()->checkout->sessions;
        try {
            $session = $sessions->retrieve($invoice->checkout_id, ['expand' => ['payment_intent']]);
            if ($session->status === 'open') {
                $sessions->expire($session->id);
            }
        } catch (InvalidRequestException) {
            return; // made with other keys, or completed this very moment: settle() then sorts it out
        }
        if ($session->status !== 'complete' || ! $session->payment_intent instanceof PaymentIntent) {
            return;
        }
        if ($this->settle($session->payment_intent)?->status === 'paid') {
            throw ValidationException::withMessages(['invoice' => __('Bill :number is already paid.', ['number' => $invoice->number])]);
        }
        if ($session->payment_intent->status === PaymentIntent::STATUS_PROCESSING) {
            throw ValidationException::withMessages(['invoice' => __('The payment of bill :number is still being processed.', ['number' => $invoice->number])]);
        }
    }

    private function customer(Company $company): string
    {
        if (! $company->stripe_customer_id) {
            $customer = $this->stripe()->customers->create(array_filter([
                'name' => $company->name,
                'email' => $company->owner?->email,
                'metadata' => ['company_id' => $company->id],
            ]));
            $company->forceFill(['stripe_customer_id' => $customer->id])->save();
        }

        return $company->stripe_customer_id;
    }

    private static function sen(SubscriptionInvoice $invoice): int
    {
        return (int) round($invoice->amount * 100);
    }

    private function stripe(): StripeClient
    {
        return new StripeClient(['api_key' => config('billing.stripe.secret')]);
    }
}
