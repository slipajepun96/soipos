<?php

namespace Tests\Feature;

use App\Models\Company;
use App\Models\PlatformSetting;
use App\Models\PosDevice;
use App\Models\Product;
use App\Models\Sale;
use App\Models\Store;
use App\Models\User;
use App\Services\BillingService;
use App\Services\StockLedger;
use App\Support\CurrentStore;
use App\Support\PosLock;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Str;
use Tests\TestCase;

/**
 * The POS inside the phone app: its sign-in, and sales sent after working offline. Needs MySQL:
 *   DB_CONNECTION=mysql DB_DATABASE=soipos_phpunit php artisan test --filter=PosAppTest
 */
class PosAppTest extends TestCase
{
    use RefreshDatabase;

    private const TAX = ['enabled' => false, 'inclusive' => true, 'name' => 'SST', 'reg_no' => null, 'rate' => 0, 'service_charge_enabled' => false, 'service_charge_rate' => 10];

    private Company $company;

    private Store $store;

    private User $owner;

    private string $token;

    protected function setUp(): void
    {
        parent::setUp();
        PlatformSetting::setMany(['base_price' => 50, 'extra_store_price' => 30, 'trial_days' => 7, 'grace_days' => 7, 'renewal_notice_days' => 7]);
        $this->withoutVite();
        [$this->company, $this->store, $this->owner] = $this->signUp();
        $this->token = $this->actingAs($this->owner)->withSession(['store_id' => $this->store->id])
            ->postJson(route('pos.app.open'))->assertCreated()->json('token');
        $this->signOutOfTheWebsite();
    }

    private function signUp(string $company = 'Kedai Ali', string $email = 'ali@example.com'): array
    {
        return app(BillingService::class)->signUp($company, "{$company} HQ", ['name' => 'Ali', 'email' => $email, 'password' => 'secret-pass-1']);
    }

    private function signOutOfTheWebsite(): void
    {
        $this->app['auth']->forgetGuards();
        $this->flushSession();
    }

    private function product(string $name, float $price, ?float $stock = null): Product
    {
        return CurrentStore::using($this->store->id, function () use ($name, $price, $stock) {
            $product = Product::create(['product_name' => $name, 'product_price' => $price, 'product_unit' => 'Unit', 'track_stock' => $stock !== null]);
            if ($stock) {
                PosLock::sellingAs($this->owner, fn () => app(StockLedger::class)->createDocument('Opening Stock', now()->toDateString(), [], [
                    ['product' => $product, 'entry_type' => 'in', 'quantity' => $stock, 'unit_cost' => 1, 'total_cost' => $stock],
                ]));
            }

            return $product;
        });
    }

    private function stockOf(Product $product): float
    {
        return CurrentStore::using($this->store->id, fn () => app(StockLedger::class)->availableMap()[$product->id]);
    }

    /** What the phone works out after scanning someone's card. */
    private function seller(?User $user = null): array
    {
        $user = ($user ?? $this->owner)->fresh();

        return ['id' => (string) $user->id, 'key' => hash('sha256', "{$user->id}|{$this->store->id}|{$user->access_code}")];
    }

    private function phone(?array $seller = null): self
    {
        $this->signOutOfTheWebsite();

        return $this->withHeaders(['Authorization' => "Bearer {$this->token}", 'X-Pos-Seller' => $seller ? "{$seller['id']}:{$seller['key']}" : '']);
    }

    private function sale(Product $product, float $quantity, float $total, array $more = []): array
    {
        return [...[
            'client_uuid' => (string) Str::uuid(), 'document_type' => 'receipt', 'payment_method' => 'Cash', 'expected_total' => $total, 'amount_tendered' => $total,
            'items' => [['product_id' => $product->id, 'name' => $product->product_name, 'quantity' => $quantity, 'unit_price' => (float) $product->product_price, 'tax_rate' => 0]],
        ], ...$more];
    }

    private function offline(array $sale, array $more = []): array
    {
        return [...$sale, 'offline' => true, 'sold_at' => now()->subHours(3)->toIso8601String(), 'reference' => 'T-ABCD1234', 'seller' => $this->seller(), 'tax' => self::TAX, ...$more];
    }

    public function test_the_phone_gets_the_pos_data_without_any_codes(): void
    {
        $this->product('Jam', 12, 5);
        $response = $this->phone()->getJson('/api/pos/data')->assertOk()
            ->assertJsonPath('products.0.product_name', 'Jam')->assertJsonPath('store.id', $this->store->id)
            ->assertJsonPath('staff.0.check', hash('sha256', $this->seller()['key']));

        $this->assertStringNotContainsString($this->owner->fresh()->access_code, $response->getContent());
        $this->assertStringNotContainsString($this->seller()['key'], $response->getContent());
        $this->assertStringNotContainsString($this->token, PosDevice::first()->toJson());
    }

    public function test_a_wrong_or_ended_sign_in_is_refused(): void
    {
        $this->getJson('/api/pos/data')->assertUnauthorized();
        $this->withHeader('Authorization', 'Bearer nonsense')->getJson('/api/pos/data')->assertUnauthorized();

        $this->phone()->getJson('/api/pos/data')->assertOk();
        $this->owner->fresh()->update(['password' => 'another-pass-2']);
        $this->phone()->getJson('/api/pos/data')->assertUnauthorized();
    }

    public function test_logging_out_and_blocking_the_member_end_the_sign_in(): void
    {
        $second = PosDevice::issue($this->owner, $this->store->id);
        $this->phone()->deleteJson('/api/pos/session')->assertOk();
        $this->phone()->getJson('/api/pos/data')->assertUnauthorized();

        $this->token = $second;
        $this->phone()->getJson('/api/pos/data')->assertOk();
        $this->owner->fresh()->update(['is_active' => false]);
        $this->phone()->getJson('/api/pos/data')->assertUnauthorized();
    }

    public function test_other_companies_data_stays_closed(): void
    {
        $jam = $this->product('Jam', 12);
        $id = $this->phone($this->seller())->postJson('/api/pos/sales', $this->sale($jam, 1, 12))->assertCreated()->json('sale.id');

        [, $otherStore, $other] = $this->signUp('Other Co', 'other@example.com');
        $this->token = PosDevice::issue($other, $otherStore->id);
        $this->phone()->getJson("/api/pos/sales/{$id}/receipt")->assertNotFound();
        $this->phone()->getJson('/api/pos/sales')->assertOk()->assertJsonCount(0, 'sales');
        $this->phone($this->seller())->postJson('/api/pos/sales', $this->sale($jam, 1, 12))->assertStatus(423); // and Ali's card does not count there
    }

    public function test_an_online_sale_checks_seller_and_stock(): void
    {
        $jam = $this->product('Jam', 12, 2);
        $this->phone()->postJson('/api/pos/sales', $this->sale($jam, 1, 12))->assertStatus(423);
        $this->phone($this->seller())->postJson('/api/pos/sales', $this->sale($jam, 3, 36))->assertUnprocessable();
        $sale = $this->phone($this->seller())->postJson('/api/pos/sales', $this->sale($jam, 2, 24))->assertCreated()->json('sale');

        $this->assertSame('Ali', $sale['cashier_name']);
        $this->assertSame(0.0, $this->stockOf($jam));
        $this->phone()->get("/api/pos/sales/{$sale['id']}/receipt")->assertOk()->assertHeader('content-type', 'application/pdf');
    }

    public function test_sending_a_sale_twice_saves_it_once(): void
    {
        $jam = $this->product('Jam', 12, 10);
        $sale = $this->sale($jam, 1, 12);
        $first = $this->phone($this->seller())->postJson('/api/pos/sales', $sale)->assertCreated()->json('sale.id');
        $second = $this->phone()->postJson('/api/pos/sales', $this->offline($sale))->assertOk()->json('sale.id');

        $this->assertSame($first, $second);
        $this->assertSame(9.0, $this->stockOf($jam));
        $this->assertSame(1, Sale::withoutGlobalScopes()->count());
    }

    public function test_an_offline_sale_is_kept_even_when_stock_ran_out_and_can_be_voided(): void
    {
        $jam = $this->product('Jam', 12, 1);
        $id = $this->phone()->postJson('/api/pos/sales', $this->offline($this->sale($jam, 3, 36)))->assertCreated()->json('sale.id');
        $sale = Sale::withoutGlobalScopes()->find($id);

        $this->assertSame(-2.0, $this->stockOf($jam));
        $this->assertStringContainsString('T-ABCD1234', $sale->notes);
        $this->assertEqualsWithDelta(now()->subHours(3)->timestamp, $sale->created_at->timestamp, 5);
        $this->assertSame($sale->created_at->toDateString(), $sale->sale_date->toDateString());

        $this->phone($this->seller())->postJson("/api/pos/sales/{$id}/void", ['reason' => 'Wrong', 'manager_code' => 'SPNOPE'])->assertUnprocessable();
        $this->phone($this->seller())->postJson("/api/pos/sales/{$id}/void", ['reason' => 'Wrong', 'manager_code' => $this->owner->fresh()->access_code])->assertOk();
        $this->assertSame(1.0, $this->stockOf($jam));
    }

    public function test_an_offline_sale_keeps_the_tax_it_was_sold_with(): void
    {
        $jam = $this->product('Jam', 100);
        $tax = [...self::TAX, 'enabled' => true, 'inclusive' => false, 'rate' => 6];
        $sale = $this->sale($jam, 1, 106);
        $sale['items'][0]['tax_rate'] = 6;

        // The company's own settings have no tax now.
        $saved = $this->phone()->postJson('/api/pos/sales', $this->offline($sale, ['tax' => $tax]))->assertCreated()->json('sale');
        $this->assertEquals(106, $saved['total']);
        $this->assertEquals(6, $saved['tax_total']);
    }

    public function test_an_offline_sale_survives_a_deleted_product_and_a_replaced_card(): void
    {
        $jam = $this->product('Jam', 12);
        $sale = $this->offline($this->sale($jam, 1, 12));
        $this->owner->fresh()->forceFill(['access_code' => User::newAccessCode()])->save();
        CurrentStore::using($this->store->id, fn () => Product::whereKey($jam->id)->delete());

        $saved = $this->phone()->postJson('/api/pos/sales', $sale)->assertCreated()->json('sale');
        $this->assertSame('Jam', $saved['items'][0]['product_name']);
        $this->assertSame('Ali', $saved['cashier_name']);
        $this->assertStringContainsString('card could not be checked', $saved['notes']);
    }

    public function test_invoices_cannot_be_made_offline(): void
    {
        $sale = $this->offline($this->sale($this->product('Jam', 12), 1, 12, ['document_type' => 'invoice', 'customer_name' => 'Siti']));
        $this->phone()->postJson('/api/pos/sales', $sale)->assertJsonValidationErrors('document_type');
    }

    public function test_the_seller_key_is_the_one_the_website_uses(): void
    {
        $this->assertSame($this->seller()['key'], PosLock::sessionValue($this->owner->fresh(), $this->store->id)['key']);
    }

    public function test_an_expired_subscription_closes_the_phone_pos(): void
    {
        $this->company->update(['trial_ends_at' => now()->subDays(30)]);
        $this->phone()->getJson('/api/pos/data')->assertStatus(402);
    }

    private const APP = ['User-Agent' => 'Mozilla/5.0 (iPhone) SoiPOSApp/2'];

    private function appLogin(array $more = [])
    {
        $this->signOutOfTheWebsite();
        $this->defaultHeaders = [];

        return $this->postJson('/api/app/login', [...['email' => 'ali@example.com', 'password' => 'secret-pass-1'], ...$more]);
    }

    public function test_one_login_in_the_app_opens_the_pos_and_the_website(): void
    {
        $this->appLogin(['password' => 'wrong'])->assertJsonValidationErrors('email');
        $login = $this->appLogin()->assertCreated()->assertJsonPath('store_id', $this->store->id)->assertJsonPath('user.role', 'owner')->json();

        $this->token = $login['token'];
        $this->phone()->getJson('/api/pos/data')->assertOk();

        $this->signOutOfTheWebsite();
        $this->post('/app/enter', ['ticket' => $login['ticket']], self::APP)->assertRedirect(route('dashboard'));
        $this->assertAuthenticatedAs($this->owner);
        $this->assertSame($this->store->id, session('store_id'));
    }

    public function test_a_website_ticket_works_once_for_a_minute_and_only_in_the_app(): void
    {
        $ticket = $this->appLogin()->json('ticket');
        $this->post('/app/enter', ['ticket' => $ticket])->assertRedirect(route('login')); // a normal browser
        $this->post('/app/enter', ['ticket' => 'nonsense'], self::APP)->assertRedirect(route('login'));
        $this->assertGuest();
        $this->post('/app/enter', ['ticket' => $ticket], self::APP)->assertRedirect(route('dashboard'));
        $this->signOutOfTheWebsite();
        $this->post('/app/enter', ['ticket' => $ticket], self::APP)->assertRedirect(route('login'));

        $late = $this->phone()->postJson('/api/pos/website-ticket')->assertOk()->json('ticket');
        $this->travel(2)->minutes();
        $this->signOutOfTheWebsite();
        $this->post('/app/enter', ['ticket' => $late], self::APP)->assertRedirect(route('login'));
        $this->assertGuest();
    }

    public function test_after_the_website_session_ends_the_app_returns_to_the_same_page(): void
    {
        $this->signOutOfTheWebsite();
        $this->get('/inventory?q=1')->assertRedirect(route('login'));
        $this->get('/login')->assertInertia(fn ($page) => $page->where('intended', '/inventory?q=1'));

        foreach (['/inventory?q=1' => '/inventory?q=1', '//evil.example' => '/home', 'https://evil.example' => '/home', '/\\evil.example' => '/home', '' => '/home'] as $to => $expected) {
            $ticket = $this->phone()->postJson('/api/pos/website-ticket')->json('ticket');
            $this->signOutOfTheWebsite();
            $this->post('/app/enter', ['ticket' => $ticket, 'to' => $to], self::APP)->assertRedirect(url($expected));
        }
    }

    public function test_with_several_stores_the_app_asks_once_which_one(): void
    {
        $branch = app(BillingService::class)->createStore($this->company, 'Branch B');
        $this->appLogin()->assertOk()->assertJsonCount(2, 'stores')->assertJsonMissingPath('token');
        $this->appLogin(['store_id' => 'not-mine'])->assertOk()->assertJsonCount(2, 'stores');
        $this->appLogin(['store_id' => $branch->id])->assertCreated()->assertJsonPath('store_id', $branch->id);
        $this->appLogin()->assertCreated()->assertJsonPath('store_id', $branch->id);
    }
}
