<?php

namespace Tests\Feature;

use App\Models\ChipPayment;
use App\Models\Company;
use App\Models\Product;
use App\Models\Sale;
use App\Models\Store;
use App\Models\User;
use App\Services\BillingService;
use App\Services\StockLedger;
use App\Support\CurrentStore;
use App\Support\PosLock;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Tests\TestCase;

/**
 * DuitNow QR at the POS through CHIP, with a pretend CHIP. Needs MySQL:
 *   DB_CONNECTION=mysql DB_DATABASE=soipos_phpunit php artisan test --filter=ChipPaymentTest
 */
class ChipPaymentTest extends TestCase
{
    use RefreshDatabase;

    private const BRAND = '75a76529-91c7-4d98-90a9-8a641d70ee52';

    private const PURCHASE = '11111111-2222-4333-8444-555555555555';

    private Company $company;

    private Store $store;

    private User $owner;

    private Product $product;

    private \OpenSSLAsymmetricKey $key;

    /** What CHIP knows: changed by the tests. */
    private array $purchase;

    private array $methods = ['fpx', 'dnqr'];

    private bool $down = false;

    protected function setUp(): void
    {
        parent::setUp();
        $this->withoutVite();
        $this->key = openssl_pkey_new(['private_key_bits' => 2048]);
        $pem = openssl_pkey_get_details($this->key)['key'];
        $this->purchase = ['id' => self::PURCHASE, 'status' => 'created', 'is_test' => true, 'checkout_url' => 'https://gate.chip-in.asia/p/'.self::PURCHASE.'/', 'purchase' => ['currency' => 'MYR', 'total' => 0]];

        Http::preventStrayRequests();
        Http::fake(function ($request) use ($pem) {
            if ($this->down) {
                return Http::failedConnection();
            }
            if ($request->header('Authorization')[0] !== 'Bearer good-key') {
                return Http::response(['__all__' => [['message' => 'Invalid key', 'code' => 'authentication_failed']]], 401);
            }
            if (str_ends_with($request->url(), '/purchases/')) {
                $this->purchase['purchase']['total'] = $request['purchase']['products'][0]['price'];

                return Http::response($this->purchase, 201);
            }
            if (str_ends_with($request->url(), '/cancel/')) {
                if ($this->purchase['status'] !== 'created') {
                    return Http::response(['__all__' => [['message' => 'Cannot cancel', 'code' => 'x']]], 400);
                }
                $this->purchase['status'] = 'cancelled';
            }

            return match (true) {
                str_contains($request->url(), '/payment_methods/') => Http::response(['available_payment_methods' => $this->methods]),
                str_contains($request->url(), '/public_key/') => Http::response(json_encode($pem)),
                default => Http::response($this->purchase),
            };
        });

        [$this->company, $this->store, $this->owner] = app(BillingService::class)
            ->signUp('Kedai Ali', 'Kedai Ali HQ', ['name' => 'Ali', 'email' => 'ali@example.com', 'password' => 'secret-pass-1']);
        CurrentStore::using($this->store->id, function () {
            $this->product = Product::create(['product_name' => 'Kopi', 'product_price' => 5, 'product_unit' => 'Unit', 'track_stock' => true]);
            PosLock::sellingAs($this->owner, fn () => app(StockLedger::class)->createDocument('Opening Stock', now()->toDateString(), [], [
                ['product' => $this->product, 'entry_type' => 'in', 'quantity' => 10, 'unit_cost' => 1, 'total_cost' => 10],
            ]));
        });
    }

    private function connect(array $data = [])
    {
        $admin = User::factory()->create();
        $admin->forceFill(['is_master_admin' => true, 'is_active' => true])->save();
        $response = $this->actingAs($admin)->putJson(route('admin.companies.chip', $this->company->id), $data + ['enabled' => true, 'brand_id' => self::BRAND, 'secret_key' => 'good-key']);
        $this->app['auth']->forgetGuards();
        $this->flushSession();

        return $response;
    }

    private function pos(): static
    {
        return $this->actingAs($this->owner->fresh())->withSession([
            'store_id' => $this->store->id,
            PosLock::SESSION_KEY => PosLock::sessionValue($this->owner->fresh(), $this->store->id),
        ]);
    }

    private function start(array $data = [])
    {
        return $this->pos()->postJson(route('pos.chip.store'), $data + [
            'document_type' => 'receipt', 'payment_method' => 'E-Wallet', 'expected_total' => 10,
            'items' => [['product_id' => $this->product->id, 'quantity' => 2, 'unit_price' => 5]],
        ]);
    }

    private function sales()
    {
        return Sale::withoutGlobalScope('store')->get();
    }

    private function chipCalls(string $id, ?array $purchase = null, ?string $signature = null)
    {
        $body = json_encode(($purchase ?? $this->purchase) + ['event_type' => 'purchase.paid']);
        openssl_sign($body, $signed, $this->key, OPENSSL_ALGO_SHA256);

        return $this->call('POST', route('api.chip.callback', $id), [], [], [], ['HTTP_X_SIGNATURE' => $signature ?? base64_encode($signed), 'CONTENT_TYPE' => 'application/json'], $body);
    }

    private function stock(): float
    {
        return (float) CurrentStore::using($this->store->id, fn () => app(StockLedger::class)->saleableMap()[$this->product->id]);
    }

    public function test_master_admin_connects_a_merchant_and_the_key_stays_secret(): void
    {
        $this->connect(['secret_key' => 'wrong'])->assertJsonValidationErrors(['secret_key' => 'CHIP refused the secret key.']);
        $this->methods = ['fpx'];
        $this->connect()->assertJsonValidationErrors('secret_key');
        $this->assertFalse($this->company->fresh()->chip_enabled);

        $this->methods = ['duitnow_qr'];
        $this->connect()->assertRedirect();
        $this->assertTrue($this->company->fresh()->chip_enabled);
        $this->assertSame('duitnow_qr', $this->company->fresh()->chip_settings['method']);
        $this->assertStringNotContainsString('good-key', DB::table('companies')->where('id', $this->company->id)->value('chip_settings'));
        $this->assertStringNotContainsString('chip_settings', $this->company->fresh()->toJson());
        $this->connect(['secret_key' => ''])->assertRedirect(); // keeps the saved one

        $admin = User::where('is_master_admin', true)->first();
        $page = $this->actingAs($admin)->get(route('admin.companies.show', $this->company->id))->assertOk()
            ->assertInertia(fn ($p) => $p->where('chip.enabled', true)->where('chip.has_key', true)->where('chip.brand_id', self::BRAND));
        $this->assertStringNotContainsString('good-key', $page->getContent());

        $this->flushSession();
        $this->actingAs($this->owner)->withSession(['store_id' => $this->store->id])
            ->put(route('admin.companies.chip', $this->company->id), ['enabled' => false]);
        $this->assertTrue($this->company->fresh()->chip_enabled); // merchants cannot change it
    }

    public function test_the_sale_is_saved_only_after_chip_confirms(): void
    {
        $this->start()->assertJsonValidationErrors('payment_method'); // not set up
        $this->connect();
        $this->pos()->get(route('sales.pos'))->assertInertia(fn ($p) => $p->where('chipQr', true));

        $payment = $this->start()->assertCreated()->assertJsonPath('payment.status', 'pending')
            ->assertJsonPath('payment.checkout_url', 'https://gate.chip-in.asia/p/'.self::PURCHASE.'/?preferred=dnqr')->json('payment');
        Http::assertSent(fn ($r) => str_ends_with($r->url(), '/purchases/') && $r['purchase']['products'][0]['price'] === 1000
            && $r['payment_method_whitelist'] === ['dnqr'] && $r['purchase']['due_strict'] === true && $r['brand_id'] === self::BRAND
            && ! str_contains($r->body(), 'ali@example.com'));
        $this->assertCount(0, $this->sales());
        $this->assertSame(10.0, $this->stock());

        $this->pos()->getJson(route('pos.chip.show', $payment['id']))->assertJsonPath('payment.status', 'pending')->assertJsonPath('payment.sale', null);

        $this->purchase['status'] = 'paid';
        $this->travel(5)->seconds();
        $this->pos()->getJson(route('pos.chip.show', $payment['id']))->assertJsonPath('payment.status', 'paid')->assertJsonPath('payment.sale.total', 10)
            ->assertJsonPath('payment.sale.payment_method', 'E-Wallet')->assertJsonPath('payment.sale.payment_status', 'paid')
            ->assertJsonPath('payment.sale.payment_reference', 'CHIP TEST '.self::PURCHASE)->assertJsonPath('payment.sale.cashier_name', 'Ali');
        $this->assertSame(8.0, $this->stock());

        // The callback arrives too: still one sale.
        $this->chipCalls($payment['id'])->assertOk();
        $this->assertCount(1, $this->sales());
        $this->assertSame(8.0, $this->stock());
    }

    public function test_the_callback_alone_saves_the_sale_even_when_prices_and_stock_changed(): void
    {
        $this->connect();
        $id = $this->start()->json('payment.id');
        $this->purchase['status'] = 'paid';
        $this->app['auth']->forgetGuards();
        $this->flushSession();

        CurrentStore::using($this->store->id, fn () => PosLock::sellingAs($this->owner, fn () => app(StockLedger::class)->createDocument('Sales Invoice', now()->toDateString(), [], [
            ['product' => $this->product, 'entry_type' => 'out', 'quantity' => 9, 'unit_cost' => 1, 'total_cost' => 9],
        ])));
        $this->company->fresh()->update(['tax_settings' => ['enabled' => true, 'inclusive' => false, 'rate' => 8]]);

        $this->chipCalls($id, signature: base64_encode('nonsense'))->assertUnauthorized();
        $this->chipCalls($id, signature: '')->assertUnauthorized();
        $this->assertCount(0, $this->sales());

        $this->chipCalls($id)->assertOk();
        $this->assertCount(1, $this->sales());
        $this->assertSame(10.0, (float) $this->sales()[0]->total);
        $this->assertSame('Ali', $this->sales()[0]->cashier_name);
        $this->assertSame($this->store->id, $this->sales()[0]->store_id);
    }

    public function test_another_amount_or_purchase_is_not_accepted(): void
    {
        $this->connect();
        $id = $this->start()->json('payment.id');
        $this->purchase['status'] = 'paid';
        $this->chipCalls($id, array_replace_recursive($this->purchase, ['purchase' => ['total' => 100]]))->assertStatus(422);
        $this->chipCalls($id, ['id' => 'other'] + $this->purchase)->assertStatus(422);
        $this->assertCount(0, $this->sales());
        $this->assertSame('pending', ChipPayment::withoutGlobalScope('store')->find($id)->status);
    }

    public function test_a_sale_that_cannot_be_made_never_reaches_the_customer(): void
    {
        $this->connect();
        Http::assertSentCount(2);
        $this->start(['items' => [['product_id' => $this->product->id, 'quantity' => 11, 'unit_price' => 5]], 'expected_total' => 55])->assertUnprocessable();
        $this->start(['expected_total' => 9])->assertJsonValidationErrors('expected_total');
        Http::assertSentCount(2);

        $this->down = true;
        $this->start()->assertJsonValidationErrors(['payment_method' => 'Could not reach CHIP']);
        $this->assertCount(0, $this->sales());
    }

    public function test_cancelling_asks_chip_whether_it_was_paid_after_all(): void
    {
        $this->connect();
        $id = $this->start()->json('payment.id');
        $this->down = true;
        $this->pos()->postJson(route('pos.chip.cancel', $id))->assertOk()->assertJsonPath('payment.status', 'pending')->assertJsonPath('problem', 'Could not reach CHIP. Check the connection and try again.');
        $this->down = false;
        $this->pos()->postJson(route('pos.chip.cancel', $id))->assertJsonPath('payment.status', 'cancelled')->assertJsonPath('payment.sale', null);

        $this->purchase['status'] = 'created';
        $this->purchase['id'] = '22222222-2222-4333-8444-555555555555';
        $id = $this->start()->json('payment.id');
        $this->purchase['status'] = 'paid';
        $this->pos()->postJson(route('pos.chip.cancel', $id))->assertJsonPath('payment.status', 'paid')->assertJsonPath('payment.sale.total', 10);
    }

    public function test_the_schedule_finds_payments_nobody_waits_for(): void
    {
        $this->connect();
        $this->start();
        $this->purchase['status'] = 'paid';
        $this->travel(3)->minutes();
        $this->artisan('chip:check')->assertOk();
        $this->assertCount(1, $this->sales());
    }

    public function test_the_phone_app_uses_it_and_other_companies_cannot(): void
    {
        $this->connect();
        $phone = function (User $user, Store $store) {
            $this->app['auth']->forgetGuards();
            $this->flushSession();
            $token = $this->actingAs($user)->withSession(['store_id' => $store->id])->postJson(route('pos.app.open'))->json('token');
            $this->app['auth']->forgetGuards();
            $this->flushSession();

            return ['Authorization' => "Bearer {$token}", 'X-Pos-Seller' => $user->id.':'.PosLock::fingerprint($user->fresh(), $store->id)];
        };
        $mine = $phone($this->owner, $this->store);
        $this->getJson('/api/pos/data', $mine)->assertJsonPath('chipQr', true);
        $id = $this->postJson('/api/pos/chip', ['document_type' => 'receipt', 'payment_method' => 'E-Wallet', 'expected_total' => 5,
            'items' => [['product_id' => $this->product->id, 'quantity' => 1, 'unit_price' => 5]]], $mine)->assertCreated()->json('payment.id');
        $this->purchase['status'] = 'paid';

        [, $otherStore, $other] = app(BillingService::class)->signUp('Kedai Siti', 'Siti HQ', ['name' => 'Siti', 'email' => 'siti@example.com', 'password' => 'secret-pass-1']);
        $theirs = $phone($other, $otherStore);
        $this->getJson("/api/pos/chip/{$id}", $theirs)->assertNotFound();
        $this->getJson('/api/pos/data', $theirs)->assertJsonPath('chipQr', false);

        $this->app['auth']->forgetGuards();
        $this->getJson("/api/pos/chip/{$id}", $mine)->assertOk()->assertJsonPath('payment.sale.total', 5);
        $this->getJson("/api/pos/chip/{$id}", ['Authorization' => $mine['Authorization']])->assertStatus(423);
    }
}
