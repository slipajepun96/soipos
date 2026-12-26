<?php

namespace App\Chip;

use Illuminate\Http\Client\ConnectionException;
use Illuminate\Http\Client\PendingRequest;
use Illuminate\Http\Client\Response;
use Illuminate\Support\Facades\Http;

/** CHIP Collect API (docs.chip-in.asia), with one merchant's own keys. Never log its requests: they carry the secret key. */
class ChipClient
{
    private const URL = 'https://gate.chip-in.asia/api/v1';

    public function __construct(private string $brandId, private string $secretKey) {}

    /** @return string[] names of the payment methods this brand may use */
    public function paymentMethods(): array
    {
        return $this->json(fn ($http) => $http->get('/payment_methods/', ['brand_id' => $this->brandId, 'currency' => 'MYR', 'amount' => 1000]))['available_payment_methods'] ?? [];
    }

    /** PEM key that CHIP signs its callbacks with. */
    public function publicKey(): string
    {
        return (string) $this->send(fn ($http) => $http->get('/public_key/'))->json();
    }

    public function createPurchase(array $purchase): array
    {
        return $this->json(fn ($http) => $http->post('/purchases/', ['brand_id' => $this->brandId] + $purchase));
    }

    public function purchase(string $id): array
    {
        return $this->json(fn ($http) => $http->get("/purchases/{$id}/"));
    }

    public function cancel(string $id): array
    {
        return $this->json(fn ($http) => $http->withBody('{}')->post("/purchases/{$id}/cancel/"));
    }

    private function json(callable $call): array
    {
        $body = $this->send($call)->json();

        return is_array($body) ? $body : throw new ChipException(__('CHIP gave an answer that could not be read. Try again.'));
    }

    private function send(callable $call): Response
    {
        try {
            $response = $call($this->http());
        } catch (ConnectionException) {
            throw new ChipException(__('Could not reach CHIP. Check the connection and try again.'));
        }
        if ($response->successful()) {
            return $response;
        }

        throw new ChipException(match (true) {
            in_array($response->status(), [401, 403], true) => __('CHIP refused the secret key.'),
            $response->status() >= 500 => __('CHIP has a problem right now. Try again in a moment.'),
            default => __('CHIP refused this: :reason.', ['reason' => self::reason($response->json()) ?: "error {$response->status()}"]),
        });
    }

    private function http(): PendingRequest
    {
        return Http::baseUrl(self::URL)->withToken($this->secretKey)->acceptJson()->asJson()->connectTimeout(5)->timeout(12);
    }

    /** Errors come as { field: [{ message, code }] }, also nested. */
    private static function reason(mixed $body): string
    {
        $messages = [];
        if (is_array($body)) {
            array_walk_recursive($body, function ($value, $key) use (&$messages) {
                if ($key === 'message' && is_string($value)) {
                    $messages[] = rtrim($value, '.');
                }
            });
        }

        return mb_substr(implode('; ', array_unique($messages)), 0, 200);
    }
}
