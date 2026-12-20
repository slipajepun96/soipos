<?php

namespace Tests\Feature;

use App\Models\Company;
use App\Models\DiningTable;
use App\Models\Product;
use App\Models\Sale;
use App\Models\Store;
use App\Models\TableOrder;
use App\Models\User;
use App\Services\BillingService;
use App\Services\StockLedger;
use App\Support\CurrentStore;
use App\Support\PosLock;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Str;
use Tests\TestCase;

/**
 * Restaurants: tables, orders by waiter and QR code, payment at the end. Needs MySQL:
 *   DB_CONNECTION=mysql DB_DATABASE=soipos_phpunit php artisan test --filter=RestaurantTest
 */
class RestaurantTest extends TestCase
{
    use RefreshDatabase;

    private Company $company;

    private Store $store;

    private User $owner;

    private Product $rice;

    private Product $cake;

    protected function setUp(): void
    {
        parent::setUp();
        $this->withoutVite();
        [$this->company, $this->store, $this->owner] = app(BillingService::class)
            ->signUp('Restoran Ali', 'Restoran Ali', ['name' => 'Ali', 'email' => 'ali@example.com', 'password' => 'secret-pass-1']);
        CurrentStore::using($this->store->id, function () {
            $this->rice = Product::create(['product_name' => 'Nasi Goreng', 'product_price' => 8, 'product_unit' => 'Unit', 'track_stock' => false]);
            $this->cake = Product::create(['product_name' => 'Kek', 'product_price' => 5, 'product_unit' => 'Unit', 'track_stock' => true]);
            PosLock::sellingAs($this->owner, fn () => app(StockLedger::class)->createDocument('Opening Stock', now()->toDateString(), [], [
                ['product' => $this->cake, 'entry_type' => 'in', 'quantity' => 3, 'unit_cost' => 1, 'total_cost' => 3],
            ]));
        });
    }

    private function open(int $tables = 2): DiningTable
    {
        $this->pos()->post(route('onboarding.store'), ['business_type' => 'restaurant', 'tables' => $tables])->assertRedirect(route('setup.show'));
        $this->company->forceFill(['setup_completed_at' => now()])->save();

        return DiningTable::withoutGlobalScope('store')->where('store_id', $this->store->id)->where('name', '1')->first();
    }

    private function pos(): static
    {
        return $this->actingAs($this->owner->fresh())->withSession([
            'store_id' => $this->store->id,
            PosLock::SESSION_KEY => PosLock::sessionValue($this->owner->fresh(), $this->store->id),
        ]);
    }

    private function customerOrders(DiningTable $table, Product $product, int $quantity, ?string $batch = null, array $extra = [])
    {
        $this->app['auth']->forgetGuards();
        $this->flushSession();

        return $this->from(route('table.show', $table->token))->post(route('table.order', $table->token), [
            'batch' => $batch ?? (string) Str::uuid(), 'items' => [['product_id' => $product->id, 'quantity' => $quantity] + $extra],
        ]);
    }

    private function waiterOrders(DiningTable $table, Product $product, int $quantity)
    {
        return $this->pos()->postJson(route('pos.tables.order', $table->id), [
            'batch' => (string) Str::uuid(), 'items' => [['product_id' => $product->id, 'quantity' => $quantity, 'unit_price' => $product->product_price, 'note' => 'Kurang pedas']],
        ]);
    }

    private function pay(array $ids, array $items, float $total)
    {
        return $this->pos()->postJson(route('sales.checkout'), [
            'document_type' => 'receipt', 'payment_method' => 'Cash', 'amount_tendered' => 100, 'expected_total' => $total,
            'table_item_ids' => $ids, 'items' => $items,
        ]);
    }

    private function line(Product $product, int $quantity): array
    {
        return ['product_id' => $product->id, 'quantity' => $quantity, 'unit_price' => (float) $product->product_price];
    }

    private function posTable(string $name = '1'): array
    {
        return collect($this->pos()->getJson(route('pos.tables.index'))->assertOk()->json('tables'))->firstWhere('name', $name);
    }

    private function stock(): float
    {
        return (float) CurrentStore::using($this->store->id, fn () => app(StockLedger::class)->saleableMap()[$this->cake->id]);
    }

    public function test_the_owner_is_asked_for_the_business_type_once(): void
    {
        $this->pos()->get(route('dashboard'))->assertRedirect(route('onboarding.show'));
        $this->pos()->get(route('onboarding.show'))->assertInertia(fn ($p) => $p->component('Onboarding'));
        $this->pos()->post(route('onboarding.store'), [])->assertSessionHasErrors('business_type');
        $this->pos()->get(route('tables.index'))->assertStatus(404);
        $this->open(3);
        $this->pos()->get(route('onboarding.show'))->assertRedirect(route('dashboard'));
        $this->pos()->get(route('tables.index'))->assertInertia(fn ($p) => $p->component('Tables')->has('tables', 3));
        $this->pos()->get(route('dashboard'))->assertInertia(fn ($p) => $p->where('stats.tables', 3)->where('stats.open_tables', 0));
    }

    public function test_a_shop_has_no_tables(): void
    {
        $this->pos()->post(route('onboarding.store'), ['business_type' => 'retail', 'tables' => 5])->assertRedirect(route('setup.show'));
        $this->assertSame(0, DiningTable::withoutGlobalScope('store')->count());
        $this->pos()->getJson(route('pos.tables.index'))->assertStatus(404);
        $this->pos()->get(route('sales.pos'))->assertInertia(fn ($p) => $p->where('restaurant', false));
    }

    public function test_customer_and_waiter_share_one_open_order_until_payment(): void
    {
        $table = $this->open();
        $this->get(route('table.show', $table->token))->assertInertia(fn ($p) => $p->component('Public/TableOrder')->where('table', '1')->where('order', null)->has('menu', 1));

        // A price from the phone is ignored, and sending the same order twice saves it once.
        $batch = (string) Str::uuid();
        $this->customerOrders($table, $this->rice, 2, $batch, ['unit_price' => 0.01])->assertRedirect(route('table.show', $table->token));
        $this->customerOrders($table, $this->rice, 2, $batch)->assertSessionHasNoErrors();
        $this->waiterOrders($table, $this->cake, 1)->assertCreated();

        $this->get(route('table.show', $table->token))->assertInertia(fn ($p) => $p->has('order.items', 2)->where('order.total', 21));
        $state = $this->posTable();
        $this->assertEquals([21, 2], [$state['total'], $state['to_serve']]);
        $this->assertSame([null, 'Ali'], array_column($state['items'], 'ordered_by'));
        $this->assertSame(0, Sale::withoutGlobalScope('store')->count());
        $this->assertSame(3.0, $this->stock());
        $this->pos()->delete(route('tables.destroy', $table->id));
        $this->assertNotNull(DiningTable::withoutGlobalScope('store')->find($table->id)); // open order

        $this->pos()->postJson(route('pos.tables.serve', $state['items'][0]['id']), ['served' => true])->assertOk();
        $this->assertSame(1, $this->posTable()['to_serve']);

        $ids = array_column($state['items'], 'id');
        $this->pay($ids, [$this->line($this->rice, 1), $this->line($this->cake, 1)], 13)->assertJsonValidationErrors('table_item_ids');
        $this->pay($ids, [$this->line($this->rice, 2), $this->line($this->cake, 1)], 21)->assertSuccessful();
        $this->assertSame(2.0, $this->stock());
        $this->assertSame('closed', TableOrder::withoutGlobalScope('store')->sole()->status);
        $this->assertSame([], $this->posTable()['items']);
        $this->pay($ids, [$this->line($this->rice, 2), $this->line($this->cake, 1)], 21)->assertJsonValidationErrors('table_item_ids');
        $this->assertSame(1, Sale::withoutGlobalScope('store')->count());

        // The next guests start with an empty bill.
        $this->get(route('table.show', $table->token))->assertInertia(fn ($p) => $p->where('order', null));
        $this->customerOrders($table, $this->rice, 1)->assertSessionHasNoErrors();
        $this->assertSame(2, TableOrder::withoutGlobalScope('store')->count());
    }

    public function test_a_split_bill_keeps_the_rest_open_and_items_can_be_taken_off(): void
    {
        $table = $this->open();
        $this->waiterOrders($table, $this->rice, 1)->assertCreated();
        $this->waiterOrders($table, $this->rice, 2)->assertCreated();
        $this->waiterOrders($table, $this->cake, 1)->assertCreated();
        [$first, $second, $cake] = array_column($this->posTable()['items'], 'id');

        $this->pay([$first], [$this->line($this->rice, 1)], 8)->assertSuccessful();
        $this->assertEquals(21, $this->posTable()['total']);
        $this->pos()->postJson(route('pos.tables.remove', $first))->assertStatus(422); // paid
        $this->pos()->postJson(route('pos.tables.remove', $cake))->assertOk();
        $this->pos()->postJson(route('pos.tables.remove', $second))->assertOk();
        $this->assertSame('closed', TableOrder::withoutGlobalScope('store')->sole()->status);
    }

    public function test_stock_promised_to_tables_cannot_be_ordered_again(): void
    {
        $table = $this->open();
        $this->customerOrders($table, $this->cake, 2)->assertSessionHasNoErrors();
        $this->customerOrders($table, $this->cake, 2)->assertSessionHasErrors('items');
        $this->waiterOrders($table, $this->cake, 2)->assertStatus(422);
        $this->customerOrders($table, $this->cake, 1)->assertSessionHasNoErrors();
    }

    public function test_codes_are_private_to_the_store_and_can_be_replaced(): void
    {
        $table = $this->open();
        $this->get(route('table.show', 'nope'))->assertNotFound();
        $old = $table->token;
        $this->pos()->post(route('tables.code', $table->id));
        $this->get(route('table.show', $old))->assertNotFound();
        $this->get(route('table.show', $table->fresh()->token))->assertOk();

        [$other, $otherStore, $stranger] = app(BillingService::class)->signUp('Lain', 'Lain', ['name' => 'Lee', 'email' => 'lee@example.com', 'password' => 'secret-pass-1']);
        $other->update(['business_type' => 'restaurant']);
        $theirs = CurrentStore::using($otherStore->id, fn () => Product::create(['product_name' => 'Mee', 'product_price' => 6, 'product_unit' => 'Unit', 'track_stock' => false]));
        $this->customerOrders($table->fresh(), $theirs, 1)->assertSessionHasErrors('items');
        $this->flushSession();
        $this->actingAs($stranger)->withSession(['store_id' => $otherStore->id, PosLock::SESSION_KEY => PosLock::sessionValue($stranger->fresh(), $otherStore->id)])
            ->postJson(route('pos.tables.order', $table->id), ['batch' => (string) Str::uuid(), 'items' => [$this->line($theirs, 1)]])->assertNotFound();

        $this->company->update(['business_type' => 'retail']);
        $this->get(route('table.show', $table->fresh()->token))->assertNotFound();
    }

    public function test_qr_codes_print_one_a5_page_per_table(): void
    {
        $table = $this->open(3);
        $all = $this->pos()->get(route('tables.qr'))->assertOk()->assertHeader('content-type', 'application/pdf')->getContent();
        $this->assertSame(3, preg_match_all('~/Type /Page\b~', $all));
        $this->assertMatchesRegularExpression('~MediaBox \[0\.000 0\.000 419\.5\d* 595\.2\d*\]~', $all);
        $one = $this->pos()->get(route('tables.qr', ['table' => $table->id]))->getContent();
        $this->assertSame(1, preg_match_all('~/Type /Page\b~', $one));
    }
}
