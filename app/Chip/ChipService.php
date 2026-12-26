<?php

namespace App\Chip;

use App\Models\ChipPayment;
use App\Models\Company;
use App\Models\Sale;
use App\Models\Store;
use App\Models\User;
use App\Services\SaleService;
use App\Support\CurrentCompany;
use App\Support\CurrentStore;
use App\Support\PosLock;
use App\Support\Tax;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Illuminate\Validation\ValidationException;
use Throwable;

/**
 * DuitNow QR at the POS through the merchant's CHIP account: start() asks CHIP for a payment of the
 * exact total, and settle() records the sale once CHIP says it is paid. CHIP tells us twice over:
 * its callback, and our own question while the POS waits (and every few minutes after that).
 */
class ChipService
{
    private const PAID = ['paid', 'cleared', 'settled'];

    private const ENDED = ['cancelled' => 'cancelled', 'expired' => 'expired'];

    private const MINUTES = 10;

    /** What CHIP calls DuitNow QR; older accounts list the second name. */
    private const METHODS = ['dnqr', 'duitnow_qr'];

    public function __construct(private SaleService $sales) {}

    /** Check a merchant's keys with CHIP. @return array what to keep in Company::$chip_settings */
    public function connect(string $brandId, string $secretKey): array
    {
        $client = new ChipClient($brandId, $secretKey);
        $method = array_values(array_intersect(self::METHODS, $client->paymentMethods()))[0]
            ?? throw new ChipException(__('DuitNow QR is not active on this CHIP brand. Ask CHIP to turn it on, then save again.'));
        $publicKey = $client->publicKey();
        if (! openssl_pkey_get_public($publicKey)) {
            throw new ChipException(__('CHIP did not give its public key. Try again.'));
        }

        return ['brand_id' => $brandId, 'secret_key' => $secretKey, 'public_key' => $publicKey, 'method' => $method];
    }

    /** @param  array  $data  a sale, validated against SaleService::rules() */
    public function start(array $data): ChipPayment
    {
        $company = Company::find(CurrentCompany::id());
        if (! $company?->chip_enabled || ! $company->chip_settings) {
            throw ValidationException::withMessages(['payment_method' => __('CHIP payments are switched off. Refresh the page.')]);
        }
        if ($data['pay_later'] ?? false) {
            throw ValidationException::withMessages(['pay_later' => __('A QR payment is paid now, not later.')]);
        }
        unset($data['sale_date'], $data['payment_amount'], $data['amount_tendered']);
        $data['payment_method'] = 'E-Wallet';

        // Everything that could refuse the sale must do so before the customer pays.
        $sale = $this->rehearse($data);

        // Kept as it was told to the customer, even if prices or tax change before they pay.
        $data['tax'] = Tax::current();
        $data['items'] = $sale->items->map(fn ($item) => [
            'product_id' => $item->product_id, 'name' => $item->product_name, 'quantity' => (float) $item->quantity,
            'unit_price' => (float) $item->unit_price, 'tax_rate' => (float) $item->tax_rate,
        ])->all();

        $payment = ChipPayment::create([
            'amount' => $sale->total,
            'payload' => $data,
            'seller_id' => PosLock::recordedBy()?->getKey(),
            'expires_at' => now()->addMinutes(self::MINUTES),
        ]);

        try {
            $purchase = $this->client($company)->createPurchase($this->request($payment, $company));
            if (empty($purchase['id']) || empty($purchase['checkout_url']) || ! str_starts_with($purchase['checkout_url'], 'https://')) {
                throw new ChipException(__('CHIP did not give a payment page. Try again.'));
            }
        } catch (ChipException $e) {
            $payment->update(['status' => 'failed', 'error' => $e->getMessage()]);
            throw ValidationException::withMessages(['payment_method' => $e->getMessage()]);
        }

        $payment->update([
            'purchase_id' => $purchase['id'],
            'is_test' => (bool) ($purchase['is_test'] ?? false),
            // Straight to the QR, without CHIP's list of payment methods.
            'checkout_url' => $purchase['checkout_url'].(str_contains($purchase['checkout_url'], '?') ? '&' : '?').'preferred='.$company->chip_settings['method'],
        ]);

        return $payment;
    }

    /** Ask CHIP how the payment stands, at most once every few seconds. */
    public function refresh(ChipPayment $payment, bool $force = false): ChipPayment
    {
        if (! $payment->isOpen() || ! $payment->purchase_id || (! $force && ! Cache::add("chip-check:{$payment->id}", 1, 3))) {
            return $payment;
        }
        if ($payment->status === 'paid') {
            return $this->record($payment);
        }

        return $this->settle($payment, $this->client($this->companyOf($payment))->purchase($payment->purchase_id));
    }

    /** The cashier gave up on it. It may have been paid in that very moment, so CHIP has the last word. */
    public function cancel(ChipPayment $payment): ChipPayment
    {
        if ($payment->status !== 'pending' || ! $payment->purchase_id) {
            return $payment;
        }
        try {
            $this->client($this->companyOf($payment))->cancel($payment->purchase_id);
        } catch (ChipException) {
            // Already paid or ended, or no connection: the next question tells which.
        }

        return $this->refresh($payment, force: true);
    }

    public function isSigned(ChipPayment $payment, string $body, string $signature): bool
    {
        $key = $this->companyOf($payment)->chip_settings['public_key'] ?? '';
        $raw = base64_decode($signature, true);

        return $key !== '' && $raw && openssl_verify($body, $raw, $key, OPENSSL_ALGO_SHA256) === 1;
    }

    /** @param  array  $purchase  the purchase, from CHIP's API or a signed callback */
    public function settle(ChipPayment $payment, array $purchase): ChipPayment
    {
        if (($purchase['id'] ?? null) !== $payment->purchase_id) {
            throw new ChipException(__('CHIP answered about another payment.'));
        }
        $status = $purchase['status'] ?? '';
        if (isset(self::ENDED[$status])) {
            ChipPayment::withoutGlobalScope('store')->whereKey($payment->id)->where('status', 'pending')->update(['status' => self::ENDED[$status]]);

            return $payment->refresh();
        }
        if (! in_array($status, self::PAID, true)) {
            return $payment;
        }
        $details = $purchase['purchase'] ?? [];
        if (($details['currency'] ?? null) !== 'MYR' || (int) ($details['total'] ?? -1) !== (int) round($payment->amount * 100)) {
            Log::error('CHIP payment with another amount', ['payment' => $payment->id]);
            throw new ChipException(__('CHIP reports another amount than this sale. Check the payment in the CHIP portal.'));
        }

        // Money was received: keep that fact whatever happens to the sale.
        ChipPayment::withoutGlobalScope('store')->whereKey($payment->id)->where('status', '!=', 'paid')->update(['status' => 'paid', 'paid_at' => now()]);

        return $this->record($payment->refresh());
    }

    /** Payments nobody is waiting for any more: the POS was closed and no callback came. */
    public function checkOpen(): int
    {
        $open = ChipPayment::withoutGlobalScope('store')->whereNotNull('purchase_id')->where('created_at', '>', now()->subDays(3))
            ->where(fn ($q) => $q->where('status', 'pending')->orWhere(fn ($q) => $q->where('status', 'paid')->whereNull('sale_id')))
            ->where('created_at', '<', now()->subMinutes(2))->get();
        foreach ($open as $payment) {
            try {
                $this->refresh($payment, force: true);
            } catch (Throwable $e) {
                Log::warning('CHIP payment not checked', ['payment' => $payment->id, 'reason' => $e->getMessage()]);
            }
        }

        return $open->count();
    }

    /** Save the sale of a paid payment, once. */
    private function record(ChipPayment $payment): ChipPayment
    {
        try {
            CurrentStore::using($payment->store_id, fn () => PosLock::sellingAs(
                $payment->seller_id ? User::find($payment->seller_id) : null,
                fn () => DB::transaction(function () use ($payment) {
                    $locked = ChipPayment::lockForUpdate()->findOrFail($payment->id);
                    if ($locked->sale_id) {
                        return;
                    }
                    $sale = $this->sales->create([
                        ...$locked->payload,
                        'client_uuid' => $locked->id,
                        'sold_at' => $locked->paid_at,
                        'sale_date' => $locked->paid_at->toDateString(),
                        'expected_total' => $locked->amount,
                        'payment_reference' => ($locked->is_test ? 'CHIP TEST ' : 'CHIP ').$locked->purchase_id,
                    ]);
                    $locked->update(['sale_id' => $sale->id, 'error' => null]);
                }),
            ));
        } catch (Throwable $e) {
            report($e);
            $reason = $e instanceof ValidationException ? $e->getMessage() : __('The server had a problem.');
            ChipPayment::withoutGlobalScope('store')->whereKey($payment->id)->whereNull('sale_id')->update(['error' => $reason]);
        }

        return $payment->refresh();
    }

    /** Make the sale and undo it again. Throws what the real one would. */
    private function rehearse(array $data): Sale
    {
        DB::beginTransaction();
        try {
            return $this->sales->create($data);
        } finally {
            DB::rollBack();
        }
    }

    private function request(ChipPayment $payment, Company $company): array
    {
        $host = parse_url(config('app.url'), PHP_URL_HOST) ?: 'example.com';
        $callback = route('api.chip.callback', $payment->id);
        $reachable = parse_url($callback, PHP_URL_SCHEME) === 'https' && parse_url($callback, PHP_URL_PORT) === null; // CHIP refuses others

        return [
            'client' => ['email' => "pos@{$host}"], // required by CHIP; nothing is sent to it
            'purchase' => [
                'currency' => 'MYR',
                'products' => [['name' => mb_substr('Sale at '.Store::find($payment->store_id)->name, 0, 256), 'price' => (int) round($payment->amount * 100), 'quantity' => 1]],
                'due_strict' => true,
            ],
            'due' => $payment->expires_at->getTimestamp(),
            'reference' => $payment->id,
            'payment_method_whitelist' => [$company->chip_settings['method']],
            'send_receipt' => false,
            'success_redirect' => route('chip.done'),
            'failure_redirect' => route('chip.done', ['failed' => 1]),
        ] + ($reachable ? ['success_callback' => $callback] : []);
    }

    private function companyOf(ChipPayment $payment): Company
    {
        return Company::findOrFail(Store::findOrFail($payment->store_id)->company_id);
    }

    private function client(Company $company): ChipClient
    {
        return new ChipClient($company->chip_settings['brand_id'] ?? '', $company->chip_settings['secret_key'] ?? '');
    }
}
