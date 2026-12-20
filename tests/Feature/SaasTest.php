<?php

namespace Tests\Feature;

use App\Models\Company;
use App\Models\PlatformSetting;
use App\Models\Product;
use App\Models\Store;
use App\Models\SubscriptionInvoice;
use App\Models\User;
use App\Services\BillingService;
use App\Support\CurrentStore;
use App\Support\PosLock;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Inertia\Testing\AssertableInertia as Assert;
use Laravel\Socialite\Facades\Socialite;
use Laravel\Socialite\Two\User as GoogleUser;
use Mockery;
use Tests\TestCase;

/**
 * Companies, shared catalog, subscription billing and access.
 * Needs MySQL (the migrations use MySQL-only SQL):
 *   DB_CONNECTION=mysql DB_DATABASE=soipos_phpunit php artisan test --filter=SaasTest
 */
class SaasTest extends TestCase
{
    use RefreshDatabase;

    private BillingService $billing;

    protected function setUp(): void
    {
        parent::setUp();
        $this->billing = app(BillingService::class);
        PlatformSetting::setMany(['base_price' => 50, 'extra_store_price' => 30, 'trial_days' => 7, 'grace_days' => 7, 'renewal_notice_days' => 7]);
        $this->withoutVite();
    }

    protected function tearDown(): void
    {
        Carbon::setTestNow();
        parent::tearDown();
    }

    private function signUp(string $company = 'Kedai Ali', string $email = 'ali@example.com'): array
    {
        $made = $this->billing->signUp($company, "{$company} HQ", ['name' => 'Ali', 'email' => $email, 'password' => 'secret-pass-1']);
        $made[0]->update(['business_type' => 'retail']); // answered after sign-up

        return $made;
    }

    private function actingInStore(User $user, Store $store)
    {
        return $this->actingAs($user)->withSession([
            'store_id' => $store->id,
            PosLock::SESSION_KEY => PosLock::sessionValue($user->fresh(), $store->id), // already scanned their code
        ]);
    }

    public function test_sign_up_creates_company_store_and_owner_on_trial(): void
    {
        [$company, $store, $owner] = $this->signUp();

        $this->assertSame('owner', $owner->role);
        $this->assertSame($company->id, $owner->company_id);
        $this->assertSame($company->id, $store->company_id);
        $this->assertSame('trial', $company->billingStatus());
        $this->assertTrue($company->trial_ends_at->isSameDay(now()->addDays(7)));
        $this->assertTrue($owner->canUseStore($store->id));
        $this->assertSame(50.0, $company->monthlyPrice());
    }

    public function test_catalog_is_shared_by_a_companys_stores_and_hidden_from_other_companies(): void
    {
        [$company, $storeA] = $this->signUp();
        $storeB = $this->billing->createStore($company, 'Branch B');
        [, $otherStore] = $this->signUp('Other Co', 'other@example.com');

        CurrentStore::using($storeA->id, fn () => Product::create(['product_name' => 'Strawberry Jam', 'product_price' => 12, 'product_unit' => 'Unit']));

        $this->assertSame(1, CurrentStore::using($storeB->id, fn () => Product::count()));
        $this->assertSame(0, CurrentStore::using($otherStore->id, fn () => Product::count()));
    }

    public function test_staff_cannot_use_another_companys_store(): void
    {
        [, $store, $owner] = $this->signUp();
        [, $otherStore] = $this->signUp('Other Co', 'other@example.com');

        $this->assertFalse($owner->canUseStore($otherStore->id));
        $this->actingInStore($owner, $otherStore)->get(route('dashboard'))->assertRedirect(route('store.choose'));
    }

    public function test_adding_a_store_during_trial_is_free_and_raises_the_monthly_price(): void
    {
        [$company] = $this->signUp();

        [$store, $invoice] = $this->billing->addStore($company, 'Branch B');

        $this->assertNull($invoice);
        $this->assertSame(80.0, $company->monthlyPrice());
    }

    public function test_adding_a_store_mid_month_bills_the_prorated_rest_of_the_month(): void
    {
        Carbon::setTestNow('2026-12-11 10:00');
        [$company] = $this->signUp();
        $company->update(['trial_ends_at' => now()->subDays(20), 'paid_until' => '2026-12-20']); // paid 21 Nov .. 20 Dec (30 days)

        $quote = $this->billing->quoteExtraStore($company->fresh());
        $this->assertSame(10, $quote['remaining_days']);   // 11..20 Dec
        $this->assertSame(30, $quote['period_days']);
        $this->assertSame(10.0, $quote['charge_now']);     // 30 * 10/30

        [, $invoice] = $this->billing->addStore($company->fresh(), 'Branch B');
        $this->assertSame('store_addon', $invoice->type);
        $this->assertSame(10.0, $invoice->amount);
        $this->assertSame('unpaid', $invoice->status);
    }

    public function test_renewal_is_issued_before_the_trial_ends_and_payment_extends_one_month(): void
    {
        Carbon::setTestNow('2026-12-01 09:00');
        [$company] = $this->signUp(); // trial until 8 Dec

        $this->assertSame(1, $this->billing->issueDueRenewals());
        $this->assertSame(0, $this->billing->issueDueRenewals(), 'only one open renewal bill at a time');

        $invoice = $company->invoices()->first();
        $this->assertSame('2026-12-09', $invoice->period_start->toDateString());
        $this->assertSame('2027-01-08', $invoice->period_end->toDateString());
        $this->assertSame(50.0, $invoice->amount);

        $this->billing->markPaid($invoice, 'manual', 'FPX 123');
        $company->refresh();
        $this->assertSame('2027-01-08', $company->paid_until->toDateString());
        $this->assertSame('paid', $invoice->fresh()->status);
        $this->assertStringStartsWith('SUB-2026-', $invoice->number);
    }

    public function test_unpaid_company_goes_past_due_then_expired_and_is_blocked(): void
    {
        Carbon::setTestNow('2026-12-01 09:00');
        [$company, $store, $owner] = $this->signUp(); // trial until 8 Dec, grace 7 days
        $staff = User::create(['name' => 'Siti', 'email' => 'siti@example.com', 'is_active' => true]);
        $staff->forceFill(['company_id' => $company->id, 'role' => 'manager'])->save();
        $staff->stores()->sync([$store->id]);

        Carbon::setTestNow('2026-12-10 09:00');
        $this->assertSame('past_due', $company->fresh()->billingStatus());
        $this->actingInStore($owner, $store)->get(route('dashboard'))->assertOk();

        Carbon::setTestNow('2026-12-16 09:00');
        $this->assertSame('expired', $company->fresh()->billingStatus());
        $this->actingInStore($owner, $store)->get(route('dashboard'))->assertRedirect(route('company.show', ['tab' => 'billing']));
        $this->actingInStore($staff, $store)->get(route('dashboard'))->assertStatus(402);
        $this->actingAs($owner)->get(route('company.show'))->assertOk(); // can still pay
    }

    public function test_late_payment_starts_the_month_from_today(): void
    {
        Carbon::setTestNow('2026-12-01 09:00');
        [$company] = $this->signUp();
        $this->billing->issueDueRenewals();

        Carbon::setTestNow('2026-12-20 09:00'); // expired on 8 Dec
        $this->billing->markPaid($company->invoices()->first());

        $this->assertSame('2027-01-19', $company->fresh()->paid_until->toDateString());
        $this->assertSame('active', $company->fresh()->billingStatus());
    }

    public function test_free_and_suspended_override_billing(): void
    {
        Carbon::setTestNow('2026-12-01 09:00');
        [$company, $store, $owner] = $this->signUp();
        Carbon::setTestNow('2027-02-01 09:00');
        $this->assertSame('expired', $company->fresh()->billingStatus());

        $company->update(['is_free' => true]);
        $this->assertSame('free', $company->fresh()->billingStatus());
        $this->assertSame(0, $this->billing->issueDueRenewals());
        $this->actingInStore($owner, $store)->get(route('dashboard'))->assertOk();

        $company->update(['is_free' => false, 'is_suspended' => true, 'paid_until' => '2027-12-31']);
        $this->assertSame('suspended', $company->fresh()->billingStatus());
        $this->actingInStore($owner, $store)->get(route('dashboard'))->assertRedirect();
    }

    public function test_owner_adds_staff_only_to_own_stores(): void
    {
        [$company, $store, $owner] = $this->signUp();
        [, $otherStore] = $this->signUp('Other Co', 'other@example.com');

        $this->actingAs($owner)->post(route('company.staff.store'), [
            'name' => 'Siti', 'email' => 'siti@example.com', 'password' => 'staff-pass-1', 'role' => 'manager', 'store_ids' => [$otherStore->id],
        ])->assertSessionHasErrors('store_ids.0');

        $this->actingAs($owner)->post(route('company.staff.store'), [
            'name' => 'Siti', 'email' => 'Siti@Example.com', 'password' => 'staff-pass-1', 'role' => 'manager', 'store_ids' => [$store->id],
        ])->assertSessionHasNoErrors();

        $siti = User::where('email', 'siti@example.com')->firstOrFail();
        $this->assertSame($company->id, $siti->company_id);
        $this->assertTrue($siti->canUseStore($store->id));
        $this->assertFalse($siti->canUseStore($otherStore->id));
    }

    public function test_owner_pages_are_owner_only(): void
    {
        [$company, $store] = $this->signUp();
        $staff = User::create(['name' => 'Siti', 'email' => 'siti@example.com', 'is_active' => true]);
        $staff->forceFill(['company_id' => $company->id, 'role' => 'manager'])->save();

        $this->actingAs($staff)->get(route('company.show'))->assertForbidden();
    }

    public function test_master_admin_marks_a_bill_paid_and_sees_companies(): void
    {
        Carbon::setTestNow('2026-12-01 09:00');
        [$company] = $this->signUp();
        $invoice = $this->billing->issueRenewal($company);
        $admin = User::create(['name' => 'Admin', 'email' => 'admin@example.com', 'is_active' => true]);
        $admin->forceFill(['is_master_admin' => true])->save();

        $this->actingAs($admin)->get(route('admin.dashboard'))->assertOk();
        $this->actingAs($admin)->get(route('admin.companies.show', $company))->assertOk();
        $this->actingAs($admin)->post(route('admin.invoices.paid', $invoice), ['payment_reference' => 'Maybank 555'])->assertSessionHasNoErrors();

        $this->assertSame('paid', $invoice->fresh()->status);
        $this->assertSame('2027-01-08', $company->fresh()->paid_until->toDateString());
        $this->assertInstanceOf(SubscriptionInvoice::class, $invoice);
    }

    public function test_setup_guide_adds_a_category_and_a_sellable_product_then_is_done(): void
    {
        [$company, $store, $owner] = $this->signUp();
        $this->signUp('Other Co', 'other@example.com');
        $this->actingInStore($owner, $store);

        $this->get(route('setup.show'))->assertOk()
            ->assertInertia(fn (Assert $page) => $page->component('Setup')->has('categories', 0)->has('products', 0)->where('company.setup_done', false));

        $this->post(route('setup.category'), ['name' => 'Drinks'])->assertSessionHasNoErrors();
        $this->post(route('setup.category'), ['name' => 'Drinks'])->assertSessionHasErrors('name');
        $category = \App\Models\ProductCategory::withoutGlobalScope('company')->where('company_id', $company->id)->sole();

        $product = [
            'product_name' => 'Iced Coffee', 'product_category_id' => $category->id, 'sold_by' => 'unit',
            'product_num_of_measure' => 1, 'product_unit' => 'Unit', 'product_price' => 6.5,
            'track_stock' => true, 'opening_stock' => 20, 'unit_cost' => 2, 'product_low_stock_limit' => 5,
        ];
        $this->post(route('setup.product'), ['opening_stock' => 1.5] + $product)->assertSessionHasErrors('opening_stock');
        $this->post(route('setup.product'), $product)->assertSessionHasNoErrors();

        $saved = Product::withoutGlobalScope('company')->where('company_id', $company->id)->sole();
        $this->get(route('sales.pos'))->assertInertia(fn (Assert $page) => $page->has('products', 1)->where("availableStock.{$saved->id}", fn ($qty) => (float) $qty === 20.0));

        // A weighed product without stock tracking needs neither a size nor a stock limit.
        $this->post(route('setup.product'), ['product_name' => 'Strawberries', 'sold_by' => 'weight', 'product_price' => 30, 'track_stock' => false])
            ->assertSessionHasNoErrors();
        $this->get(route('setup.show'))->assertInertia(fn (Assert $page) => $page->has('products', 2));

        $this->post(route('setup.complete'), ['next' => 'pos'])->assertRedirect(route('sales.pos'));
        $this->assertNotNull($company->fresh()->setup_completed_at);
    }

    public function test_staff_cannot_mark_the_companys_setup_done(): void
    {
        [$company, $store] = $this->signUp();
        $staff = User::create(['name' => 'Siti', 'email' => 'siti@example.com', 'is_active' => true]);
        $staff->forceFill(['company_id' => $company->id, 'role' => 'manager'])->save();
        $staff->stores()->sync([$store->id]);

        $this->actingInStore($staff, $store)->post(route('setup.complete'))->assertRedirect(route('dashboard'));
        $this->assertNull($company->fresh()->setup_completed_at);
    }

    private function member(Company $company, Store $store, string $role, string $name): User
    {
        $user = User::create(['name' => $name, 'email' => strtolower($name).'@example.com', 'password' => 'member-pass-1', 'is_active' => true]);
        $user->forceFill(['company_id' => $company->id, 'role' => $role])->save();
        $user->stores()->sync($role === 'owner' ? [] : [$store->id]);

        return $user->fresh();
    }

    public function test_pos_opens_only_with_the_code_of_a_member_of_the_store(): void
    {
        [$company, $store, $owner] = $this->signUp();
        $cashier = $this->member($company, $store, 'cashier', 'Siti');
        $this->assertNotSame($owner->access_code, $cashier->access_code);

        $this->actingAs($cashier)->withSession(['store_id' => $store->id]);
        $this->get(route('sales.pos'))->assertRedirect(route('pos.lock'));
        $this->postJson(route('sales.checkout'))->assertStatus(423);
        $this->get(route('pos.lock'))->assertInertia(fn (Assert $page) => $page->component('Sales/PosLock')->missing('auth.user.access_code'));

        $branch = $this->billing->createStore($company, 'Branch B');
        [, , $stranger] = $this->signUp('Other Co', 'other@example.com');
        foreach ([$this->member($company, $branch, 'cashier', 'Budi'), $stranger] as $outsider) {
            $this->post(route('pos.unlock'), ['code' => $outsider->access_code])->assertSessionHasErrors('code');
        }
        $this->get(route('sales.pos'))->assertRedirect(route('pos.lock'));
        $this->post(route('pos.unlock'), ['code' => ' '.strtolower($cashier->access_code)])->assertRedirect(route('sales.pos'));
        $this->get(route('sales.pos'))->assertOk();

        // A new code closes the POS until it is scanned.
        $this->actingAs($owner)->post(route('company.staff.code', $cashier))->assertSessionHasNoErrors();
        $this->assertNotSame($cashier->access_code, $cashier->fresh()->access_code);
        $this->actingAs($cashier->fresh())->get(route('sales.pos'))->assertRedirect(route('pos.lock'));
    }

    public function test_sales_are_recorded_under_whoever_scanned_while_the_login_stays(): void
    {
        [$company, $store, $owner] = $this->signUp();
        $siti = $this->member($company, $store, 'cashier', 'Siti');
        $mira = $this->member($company, $store, 'manager', 'Mira');
        $product = CurrentStore::using($store->id, fn () => Product::create(['product_name' => 'Cake', 'product_price' => 10, 'product_unit' => 'Unit', 'track_stock' => false]));
        $sell = function () use ($product) {
            $id = $this->postJson(route('sales.checkout'), [
                'document_type' => 'receipt', 'pay_later' => false, 'discount' => 0, 'payment_method' => 'Cash', 'amount_tendered' => 10,
                'items' => [['product_id' => $product->id, 'quantity' => 1, 'unit_price' => 10]],
            ])->assertCreated()->json('sale.id');

            return DB::table('sales')->where('id', $id)->first();
        };

        $this->actingInStore($siti, $store);
        $this->assertSame('Siti', $sell()->cashier_name);

        // Mira scans on the open POS: her sales, Siti's login and access.
        $this->from(route('sales.pos'))->post(route('pos.unlock'), ['code' => $mira->access_code])->assertRedirect(route('sales.pos'));
        $this->get(route('sales.pos'))->assertInertia(fn (Assert $page) => $page->where('seller.name', 'Mira')->where('auth.user.name', 'Siti'));
        $sale = $sell();
        $this->assertSame('Mira', $sale->cashier_name);
        $this->assertSame((string) $mira->id, (string) $sale->cashier_id);
        $this->assertSame('Mira', DB::table('sale_payments')->where('sale_id', $sale->id)->value('received_by'));
        $this->assertAuthenticatedAs($siti);
        $this->get(route('sales.index'))->assertRedirect(route('sales.pos'));

        // Blocking the seller locks the POS.
        $mira->update(['is_active' => false]);
        $this->get(route('sales.pos'))->assertRedirect(route('pos.lock'));
    }

    public function test_cashier_only_reaches_the_pos(): void
    {
        [$company, $store] = $this->signUp();
        $cashier = $this->member($company, $store, 'cashier', 'Siti');
        $this->actingInStore($cashier, $store);

        $this->get(route('sales.pos'))->assertOk();
        $this->getJson(route('pos.sales'))->assertOk();
        foreach (['dashboard', 'sales.index', 'inventory.index', 'product.index', 'settings.edit', 'profile.edit', 'setup.show', 'preorders.index'] as $name) {
            $this->get(route($name))->assertRedirect(route('sales.pos'));
        }
        $this->post(route('setup.category'), ['name' => 'Drinks'])->assertForbidden();
        $this->get(route('company.show'))->assertForbidden();

        $manager = $this->member($company, $store, 'manager', 'Mira');
        $this->actingInStore($manager, $store)->get(route('sales.index'))->assertOk();
        $this->get(route('company.show'))->assertForbidden();
    }

    public function test_voiding_needs_the_code_of_a_manager_of_the_store(): void
    {
        [$company, $store, $owner] = $this->signUp();
        $branch = $this->billing->createStore($company, 'Branch B');
        [, , $stranger] = $this->signUp('Other Co', 'other@example.com');
        $cashier = $this->member($company, $store, 'cashier', 'Siti');
        $manager = $this->member($company, $store, 'manager', 'Mira');
        $branchManager = $this->member($company, $branch, 'manager', 'Budi');
        $blocked = $this->member($company, $store, 'manager', 'Zul');
        $blocked->update(['is_active' => false]);
        $product = CurrentStore::using($store->id, fn () => Product::create(['product_name' => 'Cake', 'product_price' => 10, 'product_unit' => 'Unit', 'track_stock' => false]));

        $this->actingInStore($cashier, $store);
        $sell = fn () => $this->postJson(route('sales.checkout'), [
            'document_type' => 'receipt', 'pay_later' => false, 'discount' => 0, 'payment_method' => 'Cash', 'amount_tendered' => 10,
            'items' => [['product_id' => $product->id, 'quantity' => 1, 'unit_price' => 10]],
        ])->assertCreated()->json('sale.id');
        $status = fn ($id) => DB::table('sales')->where('id', $id)->value('status');

        $sale = $sell();
        $this->post(route('sales.void', $sale), ['reason' => 'Wrong item'])->assertSessionHasErrors('manager_code');
        foreach ([$cashier, $branchManager, $blocked, $stranger] as $user) {
            $this->post(route('sales.void', $sale), ['reason' => 'Wrong item', 'manager_code' => $user->access_code])->assertSessionHasErrors('manager_code');
        }
        $this->assertSame('completed', $status($sale));

        $this->post(route('sales.void', $sale), ['reason' => 'Wrong item', 'manager_code' => $manager->access_code])->assertSessionHasNoErrors();
        $this->assertSame('voided', $status($sale));
        $this->assertSame('Mira (asked by Siti)', DB::table('sales')->where('id', $sale)->value('voided_by'));

        $sale = $sell();
        $this->post(route('sales.void', $sale), ['reason' => 'Wrong item', 'manager_code' => $owner->access_code])->assertSessionHasNoErrors();
        $this->assertSame('voided', $status($sale));
    }

    private function fakeGoogle(string $email, string $id = 'google-1', string $name = 'Ali'): void
    {
        $google = (new GoogleUser)->setRaw(['email_verified' => true])->map(['id' => $id, 'name' => $name, 'email' => $email, 'avatar' => null]);
        $provider = Mockery::mock();
        $provider->shouldReceive('setHttpClient')->andReturnSelf();
        $provider->shouldReceive('user')->andReturn($google);
        Socialite::shouldReceive('driver')->with('google')->andReturn($provider);
    }

    public function test_register_creates_the_company_and_enters_its_store(): void
    {
        $this->post(route('register.store'), [
            'company_name' => 'Kedai Ali', 'store_name' => 'Kuantan', 'name' => 'Ali', 'email' => 'Ali@Example.com',
            'password' => 'secret-pass-1', 'password_confirmation' => 'secret-pass-1', 'accept_terms' => '1',
        ])->assertRedirect(route('onboarding.show'));

        $user = User::where('email', 'ali@example.com')->firstOrFail();
        $this->assertAuthenticatedAs($user);
        $this->assertTrue($user->isOwner());
        $store = Store::where('company_id', $user->company_id)->firstOrFail();
        $this->assertSame('Kuantan', $store->name);
        $this->assertSame($store->id, session('store_id'));

        // The same email cannot sign up twice.
        auth()->logout();
        $this->post(route('register.store'), [
            'company_name' => 'Again', 'store_name' => 'Again', 'name' => 'Ali', 'email' => 'ali@example.com',
            'password' => 'secret-pass-1', 'password_confirmation' => 'secret-pass-1', 'accept_terms' => '1',
        ])->assertSessionHasErrors('email');
        $this->assertFalse(Company::where('name', 'Again')->exists());
    }

    public function test_login_with_several_stores_asks_which_one_then_remembers_it(): void
    {
        [$company, $storeA, $owner] = $this->signUp();
        $storeB = $this->billing->createStore($company, 'Branch B');

        $this->post(route('login.store'), ['email' => 'ALI@example.com', 'password' => 'secret-pass-1'])
            ->assertRedirect(route('store.choose'));
        $this->assertAuthenticatedAs($owner);

        $this->get(route('store.choose'))->assertInertia(fn (Assert $page) => $page->component('Auth/ChooseStore')->has('stores', 2));
        $this->post(route('store.select'), ['store_id' => $storeB->id])->assertRedirect(route('dashboard'));
        $this->assertSame($storeB->id, $owner->fresh()->last_store_id);

        auth()->logout();
        $this->post(route('login.store'), ['email' => 'ali@example.com', 'password' => 'secret-pass-1'])->assertRedirect(route('dashboard'));
        $this->assertSame($storeB->id, session('store_id'));
    }

    public function test_wrong_password_and_disabled_or_admin_accounts_cannot_log_in(): void
    {
        [, , $owner] = $this->signUp();
        $this->post(route('login.store'), ['email' => 'ali@example.com', 'password' => 'nope'])->assertSessionHasErrors('email');
        $this->assertGuest();

        $owner->update(['is_active' => false]);
        $this->post(route('login.store'), ['email' => 'ali@example.com', 'password' => 'secret-pass-1'])->assertSessionHasErrors('email');
        $this->assertGuest();

        $admin = User::create(['name' => 'Admin', 'email' => 'admin@example.com', 'password' => 'admin-pass-1', 'is_active' => true]);
        $admin->forceFill(['is_master_admin' => true])->save();
        $this->post(route('login.store'), ['email' => 'admin@example.com', 'password' => 'admin-pass-1'])->assertSessionHasErrors('email');
        $this->assertGuest();
    }

    public function test_google_sign_in_is_only_for_master_admins(): void
    {
        $this->signUp(); // ali@example.com is a company owner
        $this->fakeGoogle('ali@example.com');
        $this->get(route('auth.google.callback'))->assertRedirect(route('admin.login'))->assertSessionHasErrors('google');
        $this->assertGuest();
    }

    public function test_master_admin_signs_in_with_google(): void
    {
        $admin = User::create(['name' => 'Admin', 'email' => 'admin@example.com', 'is_active' => true]);
        $admin->forceFill(['is_master_admin' => true])->save();
        $this->fakeGoogle('admin@example.com', 'google-2');
        $this->get(route('auth.google.callback'))->assertRedirect(route('admin.dashboard'));
        $this->assertAuthenticatedAs($admin);
    }

    public function test_owner_resets_a_staff_password_and_staff_changes_their_own(): void
    {
        [$company, $store, $owner] = $this->signUp();
        $this->actingAs($owner)->post(route('company.staff.store'), [
            'name' => 'Siti', 'email' => 'siti@example.com', 'password' => 'staff-pass-1', 'role' => 'manager', 'store_ids' => [$store->id],
        ])->assertSessionHasNoErrors();
        $siti = User::where('email', 'siti@example.com')->firstOrFail();

        $this->actingAs($owner)->put(route('company.staff.update', $siti), [
            'name' => 'Siti', 'email' => 'siti@example.com', 'password' => 'new-staff-pass', 'role' => 'manager', 'is_active' => true, 'store_ids' => [$store->id],
        ])->assertSessionHasNoErrors();
        $this->assertTrue(\Illuminate\Support\Facades\Hash::check('new-staff-pass', $siti->fresh()->password));

        $this->actingInStore($siti->fresh(), $store)->put(route('profile.password'), [
            'current_password' => 'wrong', 'password' => 'mine-pass-123', 'password_confirmation' => 'mine-pass-123',
        ])->assertSessionHasErrors('current_password');
        $this->actingInStore($siti->fresh(), $store)->put(route('profile.password'), [
            'current_password' => 'new-staff-pass', 'password' => 'mine-pass-123', 'password_confirmation' => 'mine-pass-123',
        ])->assertSessionHasNoErrors();
        $this->assertTrue(\Illuminate\Support\Facades\Hash::check('mine-pass-123', $siti->fresh()->password));
    }

    public function test_forgot_password_emails_a_working_reset_link(): void
    {
        \Illuminate\Support\Facades\Notification::fake();
        [, , $owner] = $this->signUp();

        $this->post(route('password.email'), ['email' => 'ali@example.com'])->assertSessionHas('status');
        $token = null;
        \Illuminate\Support\Facades\Notification::assertSentTo($owner, \Illuminate\Auth\Notifications\ResetPassword::class, function ($n) use (&$token) {
            $token = $n->token;

            return true;
        });

        $this->post(route('password.store'), [
            'token' => $token, 'email' => 'ali@example.com', 'password' => 'brand-new-pass', 'password_confirmation' => 'brand-new-pass',
        ])->assertRedirect(route('login'));
        $this->post(route('login.store'), ['email' => 'ali@example.com', 'password' => 'brand-new-pass'])->assertRedirect(route('dashboard'));
    }

    public function test_pages_render_with_company_data(): void
    {
        Carbon::setTestNow('2026-12-01 09:00');
        [$company, $store, $owner] = $this->signUp();
        $admin = User::create(['name' => 'Admin', 'email' => 'admin@example.com', 'is_active' => true]);
        $admin->forceFill(['is_master_admin' => true])->save();

        $this->actingInStore($owner, $store)->get(route('dashboard'))
            ->assertInertia(fn (Assert $page) => $page->where('company.name', 'Kedai Ali')->where('company.is_owner', true)->where('company.subscription.status', 'trial'));
        $this->actingAs($owner)->get(route('company.show', ['tab' => 'billing']))
            ->assertInertia(fn (Assert $page) => $page->component('Company/Manage')->where('tab', 'billing')->has('stores', 1)->where('storeQuote.charge_now', 0)->where('company.is_owner', true));
        $this->actingAs($admin)->get(route('admin.dashboard'))
            ->assertInertia(fn (Assert $page) => $page->component('Admin/Companies')->where('totals.trial', 1));
        $this->actingAs($admin)->get(route('admin.companies.show', $company))->assertInertia(fn (Assert $page) => $page->component('Admin/Company'));
        $this->actingAs($admin)->get(route('admin.pricing.edit'))->assertInertia(fn (Assert $page) => $page->component('Admin/Pricing'));
        $this->actingAs($admin)->get(route('admin.users.index'))->assertInertia(fn (Assert $page) => $page->component('Admin/Users'));
        auth()->logout();
        $this->get(route('register'))->assertInertia(fn (Assert $page) => $page->component('Auth/Register')->where('trialDays', 7));
        $this->get(route('login'))->assertInertia(fn (Assert $page) => $page->component('Auth/Login'));
        $this->get(route('password.request'))->assertInertia(fn (Assert $page) => $page->component('Auth/ForgotPassword'));
        $this->get(route('password.reset', 'abc'))->assertInertia(fn (Assert $page) => $page->component('Auth/ResetPassword'));
    }

    public function test_store_pages_work_with_the_shared_catalog(): void
    {
        [$company, $storeA, $owner] = $this->signUp();
        $storeB = $this->billing->createStore($company, 'Branch B');
        CurrentStore::using($storeA->id, function () {
            $cat = \App\Models\ProductCategory::create(['product_categories_name' => 'Jam', 'product_categories_sub_level' => 1]);
            \App\Models\Supplier::create(['supplier_name' => 'Farm', 'supplier_address' => 'Cameron', 'supplier_phone_num' => '012', 'supplier_rob_num' => 'R1', 'supplier_contact_person' => 'Abu', 'supplier_email' => 'farm@example.com', 'supplier_tax_identification_num' => 'T1', 'supplier_remark' => '-']);
            Product::create(['product_name' => 'Strawberry Jam', 'product_price' => 12, 'product_unit' => 'Unit', 'product_category_id' => $cat->id]);
        });

        foreach (['/home', '/pos', '/sales', '/product', '/product/category', '/supplier', '/inventory', '/inventory/stock-balance',
            '/inventory/stock-in', '/inventory/stock-out', '/inventory/adjustment', '/preorders', '/sales/events', '/sales/invoices', '/settings'] as $url) {
            $this->actingInStore($owner, $storeB)->get($url)->assertOk();
        }
        $this->actingInStore($owner, $storeB)->get('/pos')
            ->assertInertia(fn (Assert $page) => $page->has('products', 1)->where('products.0.product_name', 'Strawberry Jam'));
    }

    private const TAX = ['enabled' => true, 'name' => 'SST', 'reg_no' => 'W10-1', 'rate' => 6, 'inclusive' => true, 'service_charge_enabled' => false];

    private function product(Store $store, string $name, float $price, array $more = []): Product
    {
        return CurrentStore::using($store->id, fn () => Product::create(['product_name' => $name, 'product_price' => $price, 'product_unit' => 'Unit', 'track_stock' => false] + $more));
    }

    private function checkout(array $items, array $more = [])
    {
        return $this->postJson(route('sales.checkout'), $more + [
            'document_type' => 'receipt', 'payment_method' => 'Card',
            'items' => collect($items)->map(fn ($i) => ['product_id' => $i[0]->id, 'quantity' => $i[1], 'unit_price' => $i[0]->product_price])->all(),
        ]);
    }

    public function test_only_the_owner_sets_tax_and_a_registration_number_is_needed(): void
    {
        [$company, $store, $owner] = $this->signUp();
        $manager = $this->member($company, $store, 'manager', 'Mira');
        $this->actingInStore($manager, $store)->put(route('company.tax.update'), self::TAX)->assertForbidden();

        $this->actingInStore($owner, $store)->put(route('company.tax.update'), ['reg_no' => ''] + self::TAX)->assertSessionHasErrors('reg_no');
        $this->put(route('company.tax.update'), ['rate' => 0] + self::TAX)->assertSessionHasErrors('rate');
        $this->put(route('company.tax.update'), self::TAX)->assertSessionHasNoErrors();
        $this->put(route('company.tax.update'), ['enabled' => false, 'service_charge_enabled' => false])->assertSessionHasNoErrors();
        $saved = $company->fresh()->tax_settings;
        $this->assertFalse($saved['enabled']);
        $this->assertSame('W10-1', $saved['reg_no']); // kept for switching it on again
        $this->get(route('company.show', ['tab' => 'tax']))->assertInertia(fn (Assert $page) => $page->where('tab', 'tax')->where('tax.reg_no', 'W10-1'));
    }

    public function test_tax_is_included_in_or_added_to_the_price_and_discount_is_shared_over_rates(): void
    {
        [$company, $store, $owner] = $this->signUp();
        $cake = $this->product($store, 'Cake', 106);
        $rice = $this->product($store, 'Rice', 100, ['tax_rate' => 0]);
        $this->actingInStore($owner, $store);

        // Tax off: nothing changes.
        $this->checkout([[$cake, 1]])->assertCreated()->assertJsonPath('sale.total', 106)->assertJsonPath('sale.tax_lines', null);

        $company->update(['tax_settings' => self::TAX]);
        $sale = $this->checkout([[$cake, 1], [$rice, 1]], ['service_charge' => true])->assertCreated()->json('sale');
        $this->assertEquals([206, 6, 0], [$sale['total'], $sale['tax_total'], $sale['service_charge']]); // service charge is off
        $this->assertEquals([['rate' => 6, 'taxable' => 100, 'tax' => 6], ['rate' => 0, 'taxable' => 100, 'tax' => 0]], $sale['tax_lines']);

        // Added on top, after the discount; the service charge is on the price before tax and not taxed.
        $company->update(['tax_settings' => ['inclusive' => false, 'service_charge_enabled' => true, 'service_charge_rate' => 10] + self::TAX]);
        $sale = $this->checkout([[$cake, 1], [$rice, 1]], ['discount' => 20.6, 'service_charge' => true])->assertCreated()->json('sale');
        $this->assertEquals([185.4, 5.72, 18.54], [$sale['subtotal'] - $sale['discount'], $sale['tax_total'], $sale['service_charge']]);
        $this->assertEquals(209.66, $sale['total']);
        $this->assertEquals(209.66, $sale['amount_paid']);

        // The cashier may leave the charge out; a screen with old settings cannot save another total.
        $this->checkout([[$rice, 1]], ['service_charge' => false, 'expected_total' => 100])->assertCreated()->assertJsonPath('sale.total', 100);
        $this->checkout([[$cake, 1]], ['service_charge' => false, 'expected_total' => 106])->assertJsonValidationErrors('expected_total');

        $this->get(route('sales.receipt', $sale['id']))->assertOk();
        $this->get(route('sales.receipt.a4', $sale['id']))->assertOk();
        foreach (['58', '80', 'x'] as $paper) {
            $this->get(route('sales.receipt', [$sale['id'], 'paper' => $paper]))->assertOk()->assertHeader('content-type', 'application/pdf'); // Bluetooth printers
        }
        $this->get(route('sales.invoice', $sale['id']))->assertOk();
    }

    public function test_only_sales_paid_in_full_with_cash_are_rounded_to_5_sen(): void
    {
        [, $store, $owner] = $this->signUp();
        $this->actingInStore($owner, $store);
        foreach ([[7.11, 7.10], [7.12, 7.10], [7.13, 7.15], [7.18, 7.20], [7.15, 7.15]] as $i => [$price, $cash]) {
            $item = $this->product($store, "Item {$i}", $price);
            $sale = $this->checkout([[$item, 1]], ['payment_method' => 'Cash', 'amount_tendered' => 10, 'expected_total' => $cash])->assertCreated()->json('sale');
            $this->assertEqualsWithDelta([$cash, $cash - $price, $cash, 10 - $cash, 0], [$sale['total'], $sale['rounding'], $sale['amount_paid'], $sale['change_due'], $sale['balance_due']], 0.0001);
            $this->checkout([[$item, 1]], ['payment_method' => 'E-Wallet', 'expected_total' => $price])->assertCreated();
        }
        $this->get(route('sales.receipt', $sale['id']))->assertOk();

        // Unpaid and part-paid invoices keep the exact amount; paid in full with cash is rounded.
        $invoice = ['document_type' => 'invoice', 'customer_name' => 'Aminah', 'payment_method' => 'Cash'];
        $item = $this->product($store, 'Cake', 7.12);
        $this->checkout([[$item, 1]], ['pay_later' => true] + $invoice)->assertJsonPath('sale.total', 7.12);
        $this->checkout([[$item, 1]], ['payment_amount' => 5] + $invoice)->assertJsonPath('sale.balance_due', 2.12);
        $this->checkout([[$item, 1]], $invoice)->assertJsonPath('sale.total', 7.1)->assertJsonPath('sale.payment_status', 'paid');
        // 5 cash + 5 e-wallet pairs, three invoices: rounding -0.01 -0.02 +0.02 +0.02 -0.02
        $this->get(route('sales.tax'))->assertInertia(fn (Assert $page) => $page->where('summary.rounding', -0.01)->where('summary.untaxed', 92.74)->where('summary.total', 92.73));
    }

    public function test_tax_rate_follows_product_then_category_then_parent_then_company(): void
    {
        [$company, $store] = $this->signUp();
        $company->update(['tax_settings' => self::TAX]);
        CurrentStore::using($store->id, function () use ($store) {
            $main = \App\Models\ProductCategory::create(['product_categories_name' => 'Food', 'product_categories_sub_level' => 1, 'tax_rate' => 0]);
            $sub = \App\Models\ProductCategory::create(['product_categories_name' => 'Rice', 'product_categories_sub_level' => 2, 'product_categories_parent_uuid' => $main->id]);
            $a = $this->product($store, 'A', 1);
            $b = $this->product($store, 'B', 1, ['product_category_id' => $sub->id]);
            $c = $this->product($store, 'C', 1, ['product_category_id' => $sub->id, 'tax_rate' => 8]);
            $rates = \App\Support\Tax::rates(Product::get());
            $this->assertSame([6.0, 0.0, 8.0], [$rates[$a->id], $rates[$b->id], $rates[$c->id]]);
        });
    }

    public function test_joint_sale_charges_tax_per_store_and_collected_preorders_keep_their_price(): void
    {
        [$company, $host, $owner] = $this->signUp();
        $partner = $this->billing->createStore($company, 'Branch B');
        $company->update(['tax_settings' => ['inclusive' => false] + self::TAX]);
        $this->actingInStore($owner, $host)->post(route('sales.events.store'), ['name' => 'Bazaar', 'start_date' => today()->toDateString(), 'end_date' => today()->toDateString(), 'partner_store_ids' => [$partner->id]])->assertSessionHasNoErrors();
        $events = \App\Models\SalesEvent::withoutGlobalScope('store')->get()->keyBy('store_id');
        $tea = $this->product($host, 'Tea', 10);
        $bun = $this->product($host, 'Bun', 5);
        foreach ([[$host, $tea], [$partner, $bun]] as [$store, $product]) {
            CurrentStore::using($store->id, fn () => \App\Models\SalesEventProduct::create(['sales_event_id' => $events[$store->id]->id, 'product_id' => $product->id, 'price' => $product->product_price]));
        }
        $this->get(route('sales.events.jointPos', $events[$host->id]->id))->assertInertia(fn (Assert $page) => $page->component('Sales/Pos')->has('products', 2)->where('tax.service_charge_enabled', false));
        $joint = $this->postJson(route('sales.events.jointCheckout', $events[$host->id]->id), [
            'items' => [['product_id' => $tea->id, 'quantity' => 1, 'unit_price' => 10], ['product_id' => $bun->id, 'quantity' => 1, 'unit_price' => 5]],
            'payment_method' => 'Cash', 'amount_tendered' => 20, 'expected_total' => 15.9,
        ])->assertCreated()->json('sale');
        $this->assertEquals([15.9, 4.1], [$joint['total'], $joint['change_due']]);
        $this->get(route('sales.joint.receipt', $joint['id']))->assertOk();

        // 15.17 in cash is rounded once, on the host's part: 10.60 + 4.57 => 15.15
        CurrentStore::using($partner->id, fn () => \App\Models\SalesEventProduct::where('product_id', $bun->id)->update(['price' => 4.31]));
        $joint = $this->postJson(route('sales.events.jointCheckout', $events[$host->id]->id), [
            'items' => [['product_id' => $tea->id, 'quantity' => 1, 'unit_price' => 10], ['product_id' => $bun->id, 'quantity' => 1, 'unit_price' => 4.31]],
            'payment_method' => 'Cash', 'amount_tendered' => 20, 'expected_total' => 15.15,
        ])->assertCreated()->json('sale');
        $this->assertEquals([15.15, 4.85, [10.58, 4.57]], [$joint['total'], $joint['change_due'], array_column($joint['parts'], 'total')]);
        $this->get(route('sales.joint.receipt', $joint['id']))->assertOk();

        $sale = CurrentStore::using($host->id, function () use ($tea) {
            $session = \App\Models\PreorderSession::forceCreate(['name' => 'Raya', 'pickup_location' => 'Shop', 'pickup_date' => today(), 'status' => 'open', 'public_token' => 'tok']);
            $order = $session->orders()->make()->forceFill(['order_no' => 'PO1', 'customer_name' => 'Aminah', 'customer_phone' => '012', 'total' => 10.6, 'status' => 'pending']);
            $order->save();
            $order->lines()->make()->forceFill(['product_id' => $tea->id, 'label' => 'Tea', 'quantity' => 1, 'unit_quantity' => 1, 'unit_price' => 10.6, 'line_total' => 10.6])->save();

            return app(\App\Services\SaleService::class)->collectPreorder($order, ['payment_method' => 'Card']);
        });
        $this->assertEquals([10.6, 0.6, true], [$sale->total, $sale->tax_total, $sale->tax_inclusive]);
    }

    public function test_tax_report_adds_up_by_month_and_store_without_voided_sales(): void
    {
        [$company, $store, $owner] = $this->signUp();
        $branch = $this->billing->createStore($company, '=Branch');
        $manager = $this->member($company, $branch, 'manager', 'Mira');
        $cake = $this->product($store, 'Cake', 106);
        $rice = $this->product($store, 'Rice', 100, ['tax_rate' => 0]);
        $this->actingInStore($owner, $store);
        $this->checkout([[$rice, 1]])->assertCreated(); // before tax was switched on
        $company->update(['tax_settings' => ['service_charge_enabled' => true, 'service_charge_rate' => 10] + self::TAX]);
        $this->checkout([[$cake, 2], [$rice, 1]], ['service_charge' => true])->assertCreated();
        $this->postJson(route('sales.void', $this->checkout([[$cake, 1]])->json('sale.id')), ['reason' => 'x', 'manager_code' => $owner->fresh()->access_code]);
        $this->actingInStore($manager, $branch);
        $this->checkout([[$cake, 1]])->assertCreated();

        $this->get(route('sales.tax'))->assertInertia(fn (Assert $page) => $page->component('Sales/TaxReport')->has('rows', 1)->has('stores', 1)->where('summary.tax', 6));
        $this->actingInStore($owner, $store)->get(route('sales.tax'))->assertInertia(fn (Assert $page) => $page->has('rows', 2)
            ->where('summary.count', 3)->where('summary.taxable', 300)->where('summary.untaxed', 200)->where('summary.service_charge', 30)
            ->where('summary.tax', 18)->where('summary.total', 548));
        $csv = $this->get(route('sales.tax.csv'))->assertOk()->streamedContent();
        $this->assertStringContainsString("'=Branch", $csv);
        $this->assertStringContainsString('6,200.00,12.00', $csv);

        $this->actingInStore($this->member($company, $store, 'cashier', 'Siti'), $store)->get(route('sales.tax'))->assertRedirect(route('sales.pos'));
    }

    public function test_quotation_becomes_an_invoice_once_and_reopens_when_that_is_voided(): void
    {
        [$company, $store, $owner] = $this->signUp();
        $company->update(['tax_settings' => ['inclusive' => false] + self::TAX]);
        $cake = $this->product($store, 'Cake', 100);
        $this->actingInStore($owner, $store);
        $form = ['customer_name' => 'Aminah', 'sale_date' => today()->toDateString(), 'due_date' => today()->addDays(14)->toDateString(),
            'items' => [['product_id' => $cake->id, 'quantity' => 2, 'unit_price' => 90]], 'discount' => 10, 'expected_total' => 180.2];
        $quote = fn () => CurrentStore::using($store->id, fn () => \App\Models\Quotation::with('items')->latest('quote_no')->first());

        $this->post(route('sales.quotations.store'), ['customer_name' => ''] + $form)->assertSessionHasErrors('customer_name');
        $this->post(route('sales.quotations.store'), $form)->assertSessionHasNoErrors();
        $this->post(route('sales.quotations.store'), $form)->assertSessionHasNoErrors();
        $q = $quote();
        $this->assertMatchesRegularExpression('/QTN\d{2}0000002$/', $q->quote_no);
        $this->assertEquals([180.2, 10.2, 'open', 90], [$q->total, $q->tax_total, $q->status, $q->items[0]->unit_price]);
        $this->assertSame(0, DB::table('sales')->count());

        $this->put(route('sales.quotations.update', $q), ['discount' => 0, 'expected_total' => null, 'version' => 1, 'reason' => 'No discount'] + $form)->assertSessionHasNoErrors();
        $this->assertEquals(190.8, $quote()->total);
        $this->assertCount(1, $quote()->items);

        // The first version is kept as it was; a stale page cannot overwrite the new one.
        $this->assertSame(2, $quote()->version);
        $this->put(route('sales.quotations.update', $q), ['version' => 1] + $form)->assertSessionHasErrors('version');
        $old = CurrentStore::using($store->id, fn () => \App\Models\DocumentVersion::sole());
        $this->assertSame(['quotation', 1, 'No discount', $owner->name], [$old->document_type, $old->version, $old->reason, $old->created_by]);
        $this->assertEquals([180.2, 10, 90], [$old->document()->total, $old->document()->discount, $old->document()->items[0]->unit_price]);
        $this->get(route('sales.versions.pdf', $old))->assertOk();
        $this->get(route('sales.quotations.pdf', $q))->assertOk();
        $this->post(route('sales.quotations.decline', $q));
        $this->assertSame('declined', $quote()->status);
        $this->get(route('sales.invoices.create', ['quotation' => $q->id]))->assertRedirect(route('sales.quotations.index'));
        $this->post(route('sales.quotations.decline', $q));

        $this->get(route('sales.invoices.create', ['quotation' => $q->id]))->assertInertia(fn (Assert $page) => $page->component('Sales/InvoiceForm')->where('type', 'invoice')->where('quotation.id', $q->id)->has('quotation.items', 1));
        $invoice = ['quotation_id' => $q->id, 'pay_later' => true, 'discount' => 0, 'expected_total' => 190.8] + $form;
        $this->post(route('sales.invoices.store'), $invoice)->assertSessionHasNoErrors();
        $this->assertSame('invoiced', $quote()->status);
        $this->post(route('sales.invoices.store'), $invoice)->assertSessionHasErrors('quotation_id');
        $this->assertSame(1, DB::table('sales')->count());
        $this->put(route('sales.quotations.update', $q), ['version' => 2] + $form)->assertSessionHasErrors('quotation');
        $saleId = $quote()->sale_id;
        $this->get(route('sales.invoice', $saleId))->assertOk();
        $this->get(route('sales.receipt.a4', $saleId))->assertNotFound(); // nothing paid yet

        $this->post(route('sales.void', $saleId), ['reason' => 'x', 'manager_code' => $owner->fresh()->access_code])->assertSessionHasNoErrors();
        $this->assertSame(['open', null], [$quote()->status, $quote()->sale_id]);

        Carbon::setTestNow(now()->addDays(15));
        $this->assertTrue($quote()->is_expired);
        Carbon::setTestNow();

        // Another company cannot open it; cashiers cannot reach the module.
        [, $otherStore, $other] = $this->signUp('Kedai B', 'b@example.com');
        $this->actingInStore($other, $otherStore)->get(route('sales.quotations.pdf', $q->id))->assertNotFound();
        $this->post(route('sales.invoices.store'), $invoice)->assertStatus(302);
        $this->assertSame('open', $quote()->status);
        $this->actingInStore($this->member($company, $store, 'cashier', 'Siti'), $store)->get(route('sales.quotations.index'))->assertRedirect(route('sales.pos'));
    }

    public function test_amending_an_invoice_corrects_stock_and_keeps_the_old_version(): void
    {
        [$company, $store, $owner] = $this->signUp();
        $company->update(['tax_settings' => ['inclusive' => false] + self::TAX]);
        $cake = $this->product($store, 'Cake', 100);
        $tart = $this->product($store, 'Tart', 10);
        $receive = fn ($cost) => CurrentStore::using($store->id, fn () => app(\App\Services\StockLedger::class)->createDocument('Opening Stock', today()->toDateString(), [],
            array_map(fn ($p) => ['product' => $p, 'entry_type' => 'in', 'quantity' => 10, 'unit_cost' => $cost, 'total_cost' => 10 * $cost], [$cake, $tart])));
        foreach ([$cake, $tart] as $p) {
            $p->update(['track_stock' => true]);
        }
        $this->actingInStore($owner, $store);
        $receive(4);
        $stock = fn ($p) => CurrentStore::using($store->id, fn () => app(\App\Services\StockLedger::class)->saleableMap()[$p->id]);
        [$cakes, $tarts] = [$stock($cake), $stock($tart)];
        $form = ['customer_name' => 'Aminah', 'due_date' => today()->addDays(14)->toDateString(),
            'items' => [['product_id' => $cake->id, 'quantity' => 2, 'unit_price' => 100]]];
        $this->post(route('sales.invoices.store'), ['sale_date' => today()->toDateString(), 'payment_method' => 'Card', 'payment_amount' => 50] + $form)->assertSessionHasNoErrors();
        $sale = fn () => CurrentStore::using($store->id, fn () => \App\Models\Sale::with('items', 'payments')->sole());
        $first = $sale();
        $this->assertEquals([212, 162, $cakes - 2], [$first->total, $first->balance_due, $stock($cake)]);

        $receive(20); // later stock costs more: what was already sold keeps its cost
        [$cakes, $tarts] = [$cakes + 10, $tarts + 10];

        // The tax rules change and the cake is no longer sold: the invoice keeps its own tax, the added tart too.
        $company->update(['tax_settings' => ['enabled' => false] + self::TAX]);
        $cake->update(['is_active' => '0']);
        $this->get(route('sales.invoices.edit', $first))->assertInertia(fn (Assert $page) => $page->component('Sales/InvoiceForm')
            ->where('invoice.id', $first->id)->where('tax.enabled', true)->where('tax.inclusive', false)->has('products', 2));
        $amend = ['version' => 1, 'reason' => 'One cake returned', 'expected_total' => 127.2, 'items' => [
            ['product_id' => $cake->id, 'quantity' => 1, 'unit_price' => 100], ['product_id' => $tart->id, 'quantity' => 2, 'unit_price' => 10],
        ]] + $form;
        $url = route('sales.invoices.update', $first);
        $this->put($url, ['reason' => ''] + $amend)->assertSessionHasErrors('reason');
        $this->put($url, ['items' => [['product_id' => $cake->id, 'quantity' => 9999, 'unit_price' => 100]], 'expected_total' => null] + $amend)->assertSessionHasErrors('items');
        $this->put($url, ['items' => [['product_id' => $tart->id, 'quantity' => 1, 'unit_price' => 10]], 'expected_total' => null] + $amend)->assertSessionHasErrors('expected_total'); // below what is paid
        $this->assertEquals([1, $cakes - 2, 0], [$sale()->version, $stock($cake), DB::table('document_versions')->count()]);

        $this->put($url, $amend)->assertSessionHasNoErrors();
        $now = $sale();
        $this->assertEquals([127.2, 7.2, 50, 77.2, 'partial', 2], [$now->total, $now->tax_total, $now->amount_paid, $now->balance_due, $now->payment_status, $now->version]);
        $this->assertSame([$first->receipt_no, $first->stock_doc_num], [$now->receipt_no, $now->stock_doc_num]);
        $this->assertEquals([$cakes - 1, $tarts - 2], [$stock($cake), $stock($tart)]);
        $this->assertSame(1, DB::table('stock_docs')->where('stock_doc_num', $now->stock_doc_num)->count());
        $this->assertEquals(4, DB::table('stocks')->where('stock_doc_num', $now->stock_doc_num)->where('stock_product_id', $cake->id)->value('stock_unit_cost'));
        $this->put($url, $amend)->assertSessionHasErrors('version'); // a stale page

        // Only the customer changes: stock is left alone.
        $rows = DB::table('stocks')->where('stock_doc_num', $now->stock_doc_num)->pluck('id')->sort()->values()->all();
        $this->put($url, ['version' => 2, 'reason' => 'Name', 'customer_name' => 'Aminah Ali'] + $amend)->assertSessionHasNoErrors();
        $this->assertSame($rows, DB::table('stocks')->where('stock_doc_num', $now->stock_doc_num)->pluck('id')->sort()->values()->all());

        $versions = $this->getJson(route('sales.show', $first))->assertOk()->assertJsonMissingPath('sale.versions.0.snapshot')->json('sale.versions');
        $this->assertSame([[2, 'Name'], [1, 'One cake returned']], array_map(fn ($v) => [$v['version'], $v['reason']], $versions));
        $this->get(route('sales.versions.pdf', $versions[1]['id']))->assertOk();
        $old = CurrentStore::using($store->id, fn () => \App\Models\DocumentVersion::find($versions[1]['id'])->document());
        $this->assertEquals([212, 1, 2], [$old->total, $old->items->count(), $old->items[0]->quantity]);

        $this->actingInStore($this->member($company, $store, 'cashier', 'Siti'), $store)->put($url, $amend)->assertForbidden();
        [, $otherStore, $other] = $this->signUp('Kedai B', 'b@example.com');
        $this->actingInStore($other, $otherStore)->get(route('sales.versions.pdf', $versions[1]['id']))->assertNotFound();
        $this->put($url, $amend)->assertNotFound();

        // Voiding returns what the latest version took. A voided invoice cannot be amended.
        $this->actingInStore($owner, $store)->post(route('sales.void', $first), ['reason' => 'x', 'manager_code' => $owner->fresh()->access_code])->assertSessionHasNoErrors();
        $this->assertEquals([$cakes, $tarts], [$stock($cake), $stock($tart)]);
        $this->put($url, ['version' => 3] + $amend)->assertSessionHasErrors('version');
        $this->get(route('sales.invoices.edit', $first))->assertRedirect(route('sales.invoices.index'));
    }

    public function test_owner_logo_prints_on_every_document_of_the_company(): void
    {
        \Illuminate\Support\Facades\Storage::fake('public');
        [$company, $store, $owner] = $this->signUp();
        $manager = $this->member($company, $store, 'manager', 'Mira');
        $picture = fn () => \Illuminate\Http\UploadedFile::fake()->image('logo.png', 400, 100);
        $this->actingInStore($manager, $store)->post(route('company.logo.store'), ['logo' => $picture()])->assertForbidden();
        $this->get(route('settings.edit'))->assertInertia(fn (Assert $page) => $page->where('logo', null)->missing('settings.logo'));

        $this->actingInStore($owner, $store)->post(route('company.logo.store'), ['logo' => \Illuminate\Http\UploadedFile::fake()->create('x.pdf', 10, 'application/pdf')])->assertSessionHasErrors('logo');
        $this->post(route('company.logo.store'), ['logo' => $picture()])->assertSessionHasNoErrors();
        $first = $company->fresh()->logo;
        $this->post(route('company.logo.store'), ['logo' => $picture()])->assertSessionHasNoErrors();
        $path = $company->fresh()->logo;
        \Illuminate\Support\Facades\Storage::disk('public')->assertMissing($first); // the old one is not left behind
        \Illuminate\Support\Facades\Storage::disk('public')->assertExists($path);
        $this->get(route('settings.edit'))->assertInertia(fn (Assert $page) => $page->where('logo', '/storage/'.$path));

        // Fitted in its box, and on the receipt, the A4 cash sale and the stock documents.
        $this->assertEquals([130, 32.5], array_values(array_slice(\App\Support\Logo::fit($path, 130, 48), 1)));
        $cake = $this->product($store, 'Cake', 10);
        $id = $this->checkout([[$cake, 1]])->assertCreated()->json('sale.id');
        $sale = CurrentStore::using($store->id, fn () => \App\Models\Sale::with('items', 'payments', 'quotation')->find($id));
        $shop = CurrentStore::using($store->id, fn () => \App\Models\Setting::store());
        foreach ([view('pdf.receipt', compact('sale', 'shop')), view('pdf.invoice', ['sale' => $sale, 'shop' => $shop, 'isReceipt' => true])] as $view) {
            $this->assertStringContainsString('src="data:image/png;base64,', $view->render());
        }
        $this->get(route('sales.receipt', $id))->assertOk();
        $this->get(route('sales.receipt.a4', $id))->assertOk();

        // Another company's documents stay without it.
        [, $otherStore] = $this->signUp('Kedai B', 'b@example.com');
        $this->assertNull(CurrentStore::using($otherStore->id, fn () => \App\Models\Setting::store())['logo']);

        $this->delete(route('company.logo.destroy'))->assertSessionHasNoErrors();
        $this->assertNull($company->fresh()->logo);
        \Illuminate\Support\Facades\Storage::disk('public')->assertMissing($path);
    }

    public function test_a_pack_sold_by_unit_is_not_a_weight_on_the_receipt(): void
    {
        [, $store, $owner] = $this->signUp();
        $milo = $this->product($store, 'Milo', 20, ['product_unit' => 'KG', 'product_num_of_measure' => 1]);
        $berry = $this->product($store, 'Strawberry', 30, ['product_unit' => 'kg', 'sold_by' => 'weight']);
        $id = $this->actingInStore($owner, $store)->checkout([[$milo, 2], [$berry, 0.5]])->assertCreated()->json('sale.id');
        $sale = CurrentStore::using($store->id, fn () => \App\Models\Sale::with('items', 'payments')->find($id));
        $html = preg_replace('/\s+/', ' ', view('pdf.receipt', ['sale' => $sale, 'shop' => CurrentStore::using($store->id, fn () => \App\Models\Setting::store())])->render());
        $this->assertStringContainsString('2 x 20.00', $html);
        $this->assertStringNotContainsString('2 kg x', $html);
        $this->assertStringContainsString('0.5 kg x 30.00/kg', $html);
        $this->assertStringContainsString('<td>Items</td><td class="right">3</td>', $html);
    }

    public function test_receipt_barcode_is_code_128_of_the_receipt_number(): void
    {
        $barcode = \App\Support\Barcode::code128('KUA-SIN260000002');
        $svg = base64_decode(substr($barcode['src'], strlen('data:image/svg+xml;base64,')));

        // Start + 16 characters + checksum at 11 modules each, then the 13 module stop.
        $this->assertStringContainsString('width="211"', $svg);
        $this->assertSame(18 * 3 + 4, substr_count($svg, '<rect '));
        $this->assertLessThan(72, \App\Support\Barcode::code128('UPTOWN-SIN260000002')['width']); // printable width of 80 mm paper
    }

    public function test_homepage_and_privacy_notice_are_public(): void
    {
        PlatformSetting::setMany(['operator_name' => 'SoiPOS Solutions Sdn Bhd', 'contact_email' => 'privacy@example.com']);

        $this->get(route('landing'))->assertInertia(fn (Assert $page) => $page->component('Public/Landing')
            ->where('pricing.base_price', 50)->where('pricing.extra_store_price', 30)->where('pricing.trial_days', 7)
            ->where('operator.name', 'SoiPOS Solutions Sdn Bhd'));
        $this->get(route('privacy'))->assertInertia(fn (Assert $page) => $page->component('Public/Privacy')->where('operator.email', 'privacy@example.com'));

        [, $store, $owner] = $this->signUp();
        $this->actingInStore($owner, $store)->get(route('landing'))->assertRedirect(route('dashboard'));
    }

    /** App stores do not allow selling the subscription in the iPhone / Android app. */
    public function test_phone_app_has_no_sign_up_pricing_or_billing(): void
    {
        $app = ['User-Agent' => 'Mozilla/5.0 (iPhone) SoiPOSApp'];
        $this->get('/', $app)->assertRedirect(route('login'));
        $this->get('/register', $app)->assertRedirect(route('login'));

        [$company, $store, $owner] = $this->signUp();
        $this->actingInStore($owner, $store)->get('/company?tab=billing', $app)
            ->assertInertia(fn (Assert $page) => $page->component('Company/Manage')->where('tab', 'stores'));

        $company->update(['trial_ends_at' => now()->subDays(30)]);
        $this->actingInStore($owner, $store)->get('/home', $app)
            ->assertStatus(402)->assertInertia(fn (Assert $page) => $page->component('Company/Inactive'));
        $this->actingInStore($owner, $store)->get('/home')->assertRedirect(route('company.show', ['tab' => 'billing']));
    }

    public function test_essential_is_free_and_only_opens_the_pos_products_and_inventory(): void
    {
        [$company, $store, $owner] = $this->billing->signUp('Kedai Kecil', 'Kecil', ['name' => 'Siti', 'email' => 'siti@example.com', 'password' => 'secret-pass-1'], 'essential');
        $this->assertNull($company->trial_ends_at);
        $company->update(['business_type' => 'retail']);
        Carbon::setTestNow(now()->addYear());
        $this->assertSame('free', $company->fresh()->billingStatus());
        $this->assertSame(0.0, $company->fresh()->monthlyPrice());
        $this->assertSame(0, $this->billing->issueDueRenewals());

        $as = fn () => $this->actingInStore($owner, $store);
        foreach (['dashboard', 'product.index', 'inventory.index', 'inventory.stockIn.index', 'supplier.index', 'settings.edit', 'pos.sales'] as $open) {
            $as()->get(route($open))->assertOk();
        }
        $as()->get(route('sales.pos'))->assertInertia(fn (Assert $page) => $page->where('business', false)->where('events', []));
        $as()->get(route('dashboard'))->assertInertia(fn (Assert $page) => $page->missing('stats.today_total')->has('stats.products'));
        foreach (['sales.index', 'sales.tax', 'sales.tax.csv', 'preorders.index', 'sales.quotations.index', 'sales.invoices.index', 'sales.events.index'] as $closed) {
            $as()->get(route($closed))->assertRedirect(route('company.show', ['tab' => 'billing']));
        }
        $as()->getJson(route('pos.preorders.search'))->assertForbidden();
        $as()->postJson(route('sales.checkout'), ['document_type' => 'invoice', 'sales_event_id' => 'x'])->assertJsonValidationErrors(['document_type', 'sales_event_id']);

        // One store only.
        $as()->post(route('company.stores.store'), ['name' => 'Second'])->assertSessionHasErrors('name');
        $this->assertSame(1, $company->stores()->count());
    }

    public function test_business_has_a_store_limit(): void
    {
        PlatformSetting::setMany(['business_store_limit' => 2]);
        [$company, $store, $owner] = $this->signUp();
        $this->actingInStore($owner, $store)->post(route('company.stores.store'), ['name' => 'Second'])->assertSessionHasNoErrors();
        $this->actingInStore($owner, $store)->post(route('company.stores.store'), ['name' => 'Third'])->assertSessionHasErrors('name');
        $this->assertSame(2, $company->activeStoreCount());

        // Two open stores do not fit in Essential.
        $this->actingInStore($owner, $store)->put(route('company.plan.update'), ['plan' => 'essential'])->assertSessionHasErrors('plan');
        $this->assertTrue($company->fresh()->isBusiness());
    }

    public function test_changing_plan_starts_one_trial_then_needs_a_paid_bill(): void
    {
        [$company, $store, $owner] = $this->billing->signUp('Kedai Kecil', 'Kecil', ['name' => 'Siti', 'email' => 'siti@example.com', 'password' => 'secret-pass-1'], 'essential');
        $change = fn (string $plan) => $this->actingInStore($owner, $store)->put(route('company.plan.update'), ['plan' => $plan])->assertSessionHasNoErrors();

        $change('business');
        $this->assertSame('trial', $company->refresh()->billingStatus());
        $this->billing->issueRenewal($company);
        $change('essential');
        $this->assertSame('free', $company->refresh()->billingStatus());
        $this->assertSame(0, $company->invoices()->where('status', 'unpaid')->count());

        // The trial is used up: Business waits for the payment, and asking twice makes one bill.
        Carbon::setTestNow(now()->addDays(30));
        $change('business');
        $change('business');
        $this->assertFalse($company->refresh()->isBusiness());
        $bill = $company->invoices()->where('status', 'unpaid')->sole();
        $this->assertEquals(50, $bill->amount);
        $this->billing->markPaid($bill);
        $this->assertTrue($company->refresh()->isBusiness());
        $this->assertSame('active', $company->billingStatus());
        $this->actingInStore($owner, $store)->get(route('sales.index'))->assertOk();
    }

    public function test_register_with_the_essential_plan(): void
    {
        $this->get(route('register', ['plan' => 'essential']))->assertInertia(fn (Assert $page) => $page->where('plan', 'essential'));
        $this->post(route('register.store'), [
            'plan' => 'essential', 'company_name' => 'Kedai Ali', 'store_name' => 'Kuantan', 'name' => 'Ali', 'email' => 'ali@example.com',
            'password' => 'secret-pass-1', 'password_confirmation' => 'secret-pass-1', 'accept_terms' => '1',
        ])->assertRedirect(route('onboarding.show'));
        $this->assertFalse(Company::where('name', 'Kedai Ali')->firstOrFail()->isBusiness());
    }

    public function test_essential_has_a_product_limit(): void
    {
        $this->assertSame(30.0, PlatformSetting::number('essential_product_limit'));
        PlatformSetting::setMany(['essential_product_limit' => 2]);
        [$company, $store, $owner] = $this->billing->signUp('Kedai Kecil', 'Kecil', ['name' => 'Siti', 'email' => 'siti@example.com', 'password' => 'secret-pass-1'], 'essential');
        $fields = ['product_unit' => 'pcs', 'product_num_of_measure' => 1, 'product_price' => 5, 'sold_by' => 'unit', 'track_stock' => false];
        $add = fn (string $name, string $route = 'product.saveProduct') => $this->actingInStore($owner, $store)->post(route($route), ['product_name' => $name] + $fields);
        $count = fn () => DB::table('products')->where('company_id', $company->id)->count();

        $add('A')->assertSessionHasNoErrors();
        $add('B', 'setup.product')->assertSessionHasNoErrors();
        $add('C')->assertSessionHasErrors('product_name');
        $add('C', 'setup.product')->assertSessionHasErrors('product_name');
        $this->assertSame(2, $count());

        // A deactivated product makes room; Business has no limit.
        $this->actingInStore($owner, $store)->post(route('product.deactivateProduct'), ['id' => DB::table('products')->where('product_name', 'A')->value('id')]);
        $add('C')->assertSessionHasNoErrors();
        $add('D')->assertSessionHasErrors('product_name');
        $company->update(['plan' => 'business', 'trial_ends_at' => now()->addWeek()]);
        $add('D')->assertSessionHasNoErrors();
        $this->assertSame(4, $count());
    }

    public function test_the_homepage_links_to_the_app_stores_once_they_are_set(): void
    {
        $this->get('/')->assertInertia(fn ($page) => $page->where('apps', ['apple' => null, 'google' => null]));

        $admin = User::factory()->create();
        $admin->forceFill(['is_master_admin' => true, 'is_active' => true])->save();
        $save = fn (array $links) => $this->actingAs($admin)->putJson(route('admin.pricing.update'), array_filter(PlatformSetting::settings(), fn ($v) => $v !== null) + $links);
        $save(['app_store_url' => 'https://evil.example/app'])->assertJsonValidationErrors('app_store_url');
        $save(['app_store_url' => 'https://apps.apple.com/my/app/id1', 'google_play_url' => null])->assertRedirect();

        $this->app['auth']->forgetGuards();
        $this->flushSession();
        $this->get('/')->assertInertia(fn ($page) => $page->where('apps', ['apple' => 'https://apps.apple.com/my/app/id1', 'google' => null]));
    }
}
