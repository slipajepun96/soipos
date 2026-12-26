<?php

namespace Tests\Feature;

use App\Models\Company;
use App\Models\DiningTable;
use App\Models\PlatformSetting;
use App\Models\Store;
use App\Models\SubscriptionInvoice;
use App\Models\User;
use App\Services\BillingService;
use App\Support\CurrentStore;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
use Inertia\Testing\AssertableInertia as Assert;
use Stripe\ApiRequestor;
use Stripe\HttpClient\ClientInterface;
use Stripe\HttpClient\CurlClient;
use Tests\TestCase;

/**
 * Paying bills with Stripe (a stand-in for its API: nothing leaves this computer), and the QR ordering add-on. Needs MySQL:
 *   DB_CONNECTION=mysql DB_DATABASE=soipos_phpunit php artisan test --filter=StripeBillingTest
 */
class StripeBillingTest extends TestCase implements ClientInterface
{
    use RefreshDatabase;

    private BillingService $billing;

    private Company $company;

    private Store $store;

    private User $owner;

    /** @var array<int,array{0:string,1:array,2:array}> what was asked of Stripe */
    private array $calls = [];

    /** @var array<string,array{0:int,1:array}|callable> answers by "method path" */
    private array $answers = [];

    protected function setUp(): void
    {
        parent::setUp();
        Carbon::setTestNow('2026-12-11 10:00');
        config(['billing.gateway' => 'stripe', 'billing.stripe' => ['secret' => 'sk_test_x', 'webhook_secret' => 'whsec_x']]);
        ApiRequestor::setHttpClient($this);
        PlatformSetting::setMany(['base_price' => 50, 'extra_store_price' => 30, 'qr_ordering_price' => 10, 'trial_days' => 7, 'grace_days' => 7, 'renewal_notice_days' => 7]);
        $this->withoutVite();
        $this->billing = app(BillingService::class);
        [$this->company, $this->store, $this->owner] = $this->billing->signUp('Restoran Ali', 'Ali HQ', ['name' => 'Ali', 'email' => 'ali@example.com', 'password' => 'secret-pass-1']);
        $this->company->update(['business_type' => 'restaurant', 'trial_ends_at' => now()->subDays(20), 'paid_until' => '2026-12-20']); // 21 Nov .. 20 Dec
        $this->answers = [
            'post /v1/customers' => [200, ['id' => 'cus_1', 'object' => 'customer']],
            'post /v1/checkout/sessions' => fn () => [200, ['id' => 'cs_'.count($this->calls), 'object' => 'checkout.session', 'url' => 'https://checkout.stripe.com/c/pay/x']],
            'get /v1/payment_methods/pm_1' => [200, ['id' => 'pm_1', 'object' => 'payment_method', 'type' => 'card', 'card' => ['brand' => 'visa', 'last4' => '4242']]],
            'get /v1/payment_methods/pm_fpx' => [200, ['id' => 'pm_fpx', 'object' => 'payment_method', 'type' => 'fpx']],
        ];
    }

    protected function tearDown(): void
    {
        ApiRequestor::setHttpClient(CurlClient::instance());
        Carbon::setTestNow();
        parent::tearDown();
    }

    public function request($method, $absUrl, $headers, $params, $hasFile, $apiMode = 'v1', $maxNetworkRetries = null)
    {
        $key = $method.' '.parse_url($absUrl, PHP_URL_PATH);
        $this->calls[] = [$key, $params, $headers];
        $answer = $this->answers[$key] ?? $this->fail("Unexpected request to Stripe: {$key}");
        [$status, $body] = is_callable($answer) ? $answer($params) : $answer;

        return [json_encode($body), $status, []];
    }

    private function bill(): SubscriptionInvoice
    {
        return $this->billing->issueRenewal($this->company->fresh()); // RM 50 for 21 Dec .. 20 Jan
    }

    private function payment(SubscriptionInvoice $bill, array $more = []): array
    {
        return [...['id' => 'pi_1', 'object' => 'payment_intent', 'status' => 'succeeded', 'currency' => 'myr', 'amount_received' => 5000,
            'payment_method' => 'pm_1', 'metadata' => ['invoice_id' => $bill->id, 'save_card' => '0']], ...$more];
    }

    private function webhook(array $payment, string $secret = 'whsec_x')
    {
        $body = json_encode(['id' => 'evt_1', 'object' => 'event', 'type' => 'payment_intent.succeeded', 'data' => ['object' => $payment]]);
        $time = time();
        $signature = "t={$time},v1=".hash_hmac('sha256', "{$time}.{$body}", $secret);

        return $this->call('POST', '/billing/webhook', [], [], [], ['HTTP_STRIPE_SIGNATURE' => $signature, 'CONTENT_TYPE' => 'application/json'], $body);
    }

    public function test_owner_is_sent_to_the_payment_page_of_a_bill(): void
    {
        $bill = $this->bill();
        $this->actingAs($this->owner)->get(route('company.show', ['tab' => 'billing']))
            ->assertInertia(fn (Assert $page) => $page->where('payOnline', true)->where('savedCard', null)->where('invoices.0.can_pay_online', true));
        $this->actingAs($this->owner)->post(route('company.invoices.pay', $bill), [], ['X-Inertia' => 'true'])
            ->assertStatus(409)->assertHeader('X-Inertia-Location', 'https://checkout.stripe.com/c/pay/x');

        [, $asked] = collect($this->calls)->firstWhere(0, 'post /v1/checkout/sessions');
        $this->assertSame(5000, $asked['line_items'][0]['price_data']['unit_amount']);
        $this->assertSame('myr', $asked['line_items'][0]['price_data']['currency']);
        $this->assertSame($bill->id, $asked['payment_intent_data']['metadata']['invoice_id']);
        $this->assertStringEndsWith('?checkout={CHECKOUT_SESSION_ID}', $asked['success_url']);
        $this->assertArrayNotHasKey('payment_method_options', $asked);
        $this->assertSame('cus_1', $this->company->fresh()->stripe_customer_id);
    }

    public function test_only_the_owner_pays_and_not_in_the_phone_app(): void
    {
        $bill = $this->bill();
        [, , $other] = $this->billing->signUp('Other Co', 'Other', ['name' => 'Abu', 'email' => 'abu@example.com', 'password' => 'secret-pass-1']);
        $this->actingAs($other)->post(route('company.invoices.pay', $bill))->assertNotFound();
        $this->actingAs($this->owner)->post(route('company.invoices.pay', $bill), [], ['User-Agent' => 'SoiPOSApp/2'])->assertForbidden();
        $this->assertSame([], $this->calls);
    }

    public function test_webhook_pays_the_bill_once_and_needs_the_right_signature(): void
    {
        $bill = $this->bill();
        $this->webhook($this->payment($bill), 'whsec_wrong')->assertStatus(400);
        $this->assertSame('unpaid', $bill->fresh()->status);

        $this->webhook($this->payment($bill))->assertNoContent();
        $this->webhook($this->payment($bill))->assertNoContent();
        $this->assertSame(['paid', 'stripe', 'pi_1'], array_values($bill->fresh()->only(['status', 'payment_method', 'gateway_reference'])));
        $this->assertSame('2027-01-20', $this->company->fresh()->paid_until->toDateString());
        $this->assertNull($this->company->fresh()->admin_notes);

        $this->webhook(['metadata' => []] + $this->payment($bill))->assertNoContent(); // another product on the same Stripe account
    }

    public function test_coming_back_from_the_payment_page_also_confirms_it(): void
    {
        $bill = $this->bill();
        $this->answers['get /v1/checkout/sessions/cs_9'] = [200, ['id' => 'cs_9', 'object' => 'checkout.session', 'status' => 'complete', 'payment_intent' => $this->payment($bill)]];
        $this->actingAs($this->owner)->get(route('company.billing.return', ['checkout' => 'cs_9']))
            ->assertRedirect(route('company.show', ['tab' => 'billing']))->assertSessionHas('message', "Bill {$bill->number} is paid. Thank you!");
        $this->webhook($this->payment($bill))->assertNoContent();
        $this->assertSame('2027-01-20', $this->company->fresh()->paid_until->toDateString());
    }

    public function test_money_that_does_not_fit_the_bill_is_reported_to_the_admin(): void
    {
        $bill = $this->bill();
        $this->webhook($this->payment($bill, ['amount_received' => 4000]));
        $this->assertSame('unpaid', $bill->fresh()->status);
        $this->assertStringContainsString('pi_1 of RM 40.00', $this->company->fresh()->admin_notes);

        $this->billing->markPaid($bill->fresh(), 'manual');
        $this->webhook($this->payment($bill, ['id' => 'pi_2']));
        $this->assertStringContainsString('already paid', $this->company->fresh()->admin_notes);
        $this->assertSame('manual', $bill->fresh()->payment_method);
    }

    public function test_a_second_payment_page_closes_the_first(): void
    {
        $bill = $this->bill();
        $bill->forceFill(['checkout_id' => 'cs_old'])->save();
        $this->answers['get /v1/checkout/sessions/cs_old'] = [200, ['id' => 'cs_old', 'object' => 'checkout.session', 'status' => 'open', 'payment_intent' => null]];
        $this->answers['post /v1/checkout/sessions/cs_old/expire'] = [200, ['id' => 'cs_old', 'object' => 'checkout.session', 'status' => 'expired']];
        $this->actingAs($this->owner)->post(route('company.invoices.pay', $bill))->assertRedirect('https://checkout.stripe.com/c/pay/x');
        $this->assertContains('post /v1/checkout/sessions/cs_old/expire', array_column($this->calls, 0));

        // It was paid after all, and we had not heard yet.
        $bill->refresh()->forceFill(['checkout_id' => 'cs_old'])->save();
        $this->answers['get /v1/checkout/sessions/cs_old'] = [200, ['id' => 'cs_old', 'object' => 'checkout.session', 'status' => 'complete', 'payment_intent' => $this->payment($bill)]];
        $this->actingAs($this->owner)->post(route('company.invoices.pay', $bill))->assertSessionHasErrors('invoice');
        $this->assertSame('paid', $bill->fresh()->status);
    }

    public function test_a_card_is_saved_only_when_asked_and_only_cards(): void
    {
        $this->webhook($this->payment($this->bill()));
        $this->assertNull($this->company->fresh()->stripe_payment_method_id);
        $this->webhook($this->payment($this->bill(), ['id' => 'pi_2', 'payment_method' => 'pm_fpx', 'metadata' => ['invoice_id' => SubscriptionInvoice::where('status', 'unpaid')->value('id'), 'save_card' => '1']]));
        $this->assertNull($this->company->fresh()->stripe_payment_method_id);

        $bill = $this->bill();
        $this->actingAs($this->owner)->post(route('company.invoices.pay', $bill), ['save_card' => true]);
        $asked = collect($this->calls)->last(fn ($c) => $c[0] === 'post /v1/checkout/sessions')[1];
        $this->assertSame('off_session', $asked['payment_method_options']['card']['setup_future_usage']);
        $this->webhook($this->payment($bill, ['id' => 'pi_3', 'metadata' => ['invoice_id' => $bill->id, 'save_card' => '1']]));
        $this->assertSame('Visa 4242', $this->company->fresh()->stripe_card);

        $this->answers['post /v1/payment_methods/pm_1/detach'] = [200, ['id' => 'pm_1', 'object' => 'payment_method']];
        $this->actingAs($this->owner)->delete(route('company.billing.card.destroy'))->assertRedirect();
        $this->assertNull($this->company->fresh()->stripe_payment_method_id);
    }

    public function test_a_saved_card_pays_on_the_due_date(): void
    {
        $this->company->forceFill(['stripe_customer_id' => 'cus_1', 'stripe_payment_method_id' => 'pm_1', 'stripe_card' => 'Visa 4242'])->save();
        Carbon::setTestNow('2026-12-14 01:00');
        $this->artisan('billing:run')->assertSuccessful(); // bill issued a week early, not charged yet
        $bill = $this->company->invoices()->sole();
        $this->assertSame([], $this->calls);

        Carbon::setTestNow('2026-12-21 01:00');
        $this->answers['post /v1/payment_intents'] = [200, $this->payment($bill)];
        $this->artisan('billing:run')->assertSuccessful();
        $this->artisan('billing:run')->assertSuccessful();
        $this->assertCount(1, $this->calls);
        $this->assertSame(5000, $this->calls[0][1]['amount']);
        $this->assertContains("Idempotency-Key: bill-{$bill->id}-1-5000", $this->calls[0][2]);
        $this->assertSame('paid', $bill->fresh()->status);
        $this->assertSame('2027-01-20', $this->company->fresh()->paid_until->toDateString());
    }

    public function test_a_declined_card_is_tried_three_times_and_shown(): void
    {
        $this->company->forceFill(['stripe_customer_id' => 'cus_1', 'stripe_payment_method_id' => 'pm_1', 'stripe_card' => 'Visa 4242'])->save();
        $bill = $this->bill();
        $this->answers['post /v1/payment_intents'] = [402, ['error' => ['type' => 'card_error', 'code' => 'card_declined', 'message' => 'Your card was declined.']]];
        foreach (range(21, 25) as $day) {
            Carbon::setTestNow("2026-12-{$day} 01:00");
            $this->artisan('billing:run')->assertSuccessful();
        }
        $this->assertCount(3, $this->calls);
        $this->assertSame('Your card was declined.', $bill->fresh()->auto_pay_error);
        $this->assertSame('past_due', $this->company->fresh()->billingStatus());
    }

    public function test_bank_transfer_only_when_stripe_is_not_set_up(): void
    {
        config(['billing.stripe.secret' => null]);
        $bill = $this->bill();
        $this->actingAs($this->owner)->get(route('company.show', ['tab' => 'billing']))->assertInertia(fn (Assert $page) => $page->where('payOnline', false)->where('invoices.0.can_pay_online', false));
        $this->actingAs($this->owner)->post(route('company.invoices.pay', $bill))->assertNotFound();
    }

    /* ---------- QR ordering ---------- */

    private function table(): DiningTable
    {
        return CurrentStore::using($this->store->id, fn () => DiningTable::create(['name' => '1']));
    }

    private function switchQr(bool $on)
    {
        return $this->actingAs($this->owner)->put(route('company.stores.qr', $this->store), ['enabled' => $on]);
    }

    public function test_qr_ordering_opens_when_switched_on_and_is_billed(): void
    {
        $table = $this->table();
        $this->get(route('table.show', $table->token))->assertInertia(fn (Assert $page) => $page->component('Public/TableClosed'));
        $this->post(route('table.order', $table->token), [])->assertRedirect(route('table.show', $table->token))->assertSessionHasNoErrors();

        $this->switchQr(true)->assertSessionHasNoErrors();
        $this->get(route('table.show', $table->token))->assertInertia(fn (Assert $page) => $page->component('Public/TableOrder'));
        $bill = $this->company->invoices()->sole();
        $this->assertSame(['qr_addon', 3.33], [$bill->type, $bill->amount]); // 10 of 30 days
        $this->assertSame(60.0, $this->company->fresh()->monthlyPrice());
        $this->assertSame(60.0, $this->bill()->amount);
    }

    public function test_switching_off_and_on_does_not_charge_twice(): void
    {
        $this->switchQr(true);
        $this->switchQr(false);
        $this->assertSame('void', $this->company->invoices()->sole()->status); // same day: a mistake
        $this->switchQr(true);
        $this->billing->markPaid($this->company->invoices()->where('status', 'unpaid')->sole());

        Carbon::setTestNow('2026-12-13 10:00');
        $renewal = $this->bill();
        $this->switchQr(false);
        $this->assertSame(50.0, $renewal->fresh()->amount);
        $this->switchQr(true);
        $this->assertSame(60.0, $renewal->fresh()->amount);
        $this->assertSame(0, $this->company->invoices()->where('type', 'qr_addon')->where('status', 'unpaid')->count());
    }

    public function test_qr_ordering_needs_a_restaurant_on_business(): void
    {
        $this->company->update(['business_type' => 'retail']);
        $this->switchQr(true)->assertSessionHasErrors('qr_ordering');
        $this->company->update(['business_type' => 'restaurant']);
        $this->switchQr(true)->assertSessionHasNoErrors();
        $this->billing->changePlan($this->company->fresh(), 'essential');
        $this->assertFalse($this->store->fresh()->hasQrOrdering());
        $this->switchQr(true)->assertSessionHasErrors('qr_ordering');
    }

    public function test_stores_that_had_it_before_keep_it_free(): void
    {
        $this->store->forceFill(['qr_ordering' => true, 'qr_ordering_free' => true])->save();
        $this->assertSame(50.0, $this->company->fresh()->monthlyPrice());
        $this->billing->changePlan($this->company->fresh(), 'essential');
        $this->assertTrue($this->store->fresh()->hasQrOrdering());
    }
}
