<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Str;

/**
 * SaaS: companies (tenants) own stores, staff and the subscription.
 *  - Every existing store moves into one company, marked free (it is the platform owner's own business).
 *  - Products, categories, suppliers and Bakul items become shared by all stores of a company
 *    (store_id -> company_id). Stock, sales and everything else stay per store.
 *  - Subscription invoices and platform-wide settings (prices, payment details) for the master admin.
 */
return new class extends Migration
{
    /** Catalog tables: shared across a company's stores. */
    private const CATALOG = ['product_categories', 'products', 'suppliers', 'product_bundle_items'];

    public function up(): void
    {
        $uuidUsers = in_array(Schema::getColumnType('users', 'id'), ['char', 'varchar', 'string', 'uuid'], true);

        Schema::create('companies', function (Blueprint $table) use ($uuidUsers) {
            $table->uuid('id')->primary();
            $table->string('name');
            $uuidUsers ? $table->char('owner_id', 36)->nullable() : $table->unsignedBigInteger('owner_id')->nullable();
            $table->boolean('is_free')->default(false);          // master admin: no charges at all
            $table->boolean('is_suspended')->default(false);     // master admin: locked regardless of payments
            $table->string('suspended_reason')->nullable();
            $table->timestamp('trial_ends_at')->nullable();
            $table->date('paid_until')->nullable();              // subscription covers through the end of this day
            $table->string('stripe_customer_id')->nullable();    // reserved for the Stripe gateway
            $table->text('admin_notes')->nullable();
            $table->timestamps();
        });

        Schema::table('stores', function (Blueprint $table) {
            $table->char('company_id', 36)->nullable()->after('id')->index();
        });

        Schema::table('users', function (Blueprint $table) {
            $table->char('company_id', 36)->nullable()->after('id')->index();
            $table->string('role', 20)->default('staff')->after('is_active'); // owner | staff
            $table->char('last_store_id', 36)->nullable()->after('role');
        });

        // Existing stores -> one company, free of charge.
        $storeIds = DB::table('stores')->orderBy('created_at')->pluck('id');
        if ($storeIds->isNotEmpty()) {
            $first = DB::table('stores')->where('id', $storeIds->first())->first();
            $companyName = DB::table('settings')->where('store_id', $first->id)->where('key', 'company_name')->value('value') ?: $first->name;
            $companyId = (string) Str::uuid();

            // Staff assigned to any store join the company; master admins stay outside companies.
            $staffIds = DB::table('store_user')->join('users', 'users.id', '=', 'store_user.user_id')
                ->where('users.is_master_admin', false)->distinct()->pluck('users.id');
            $ownerId = $staffIds->first();

            DB::table('companies')->insert([
                'id' => $companyId, 'name' => $companyName, 'owner_id' => $ownerId, 'is_free' => true,
                'created_at' => now(), 'updated_at' => now(),
            ]);
            DB::table('stores')->update(['company_id' => $companyId]);
            DB::table('users')->whereIn('id', $staffIds)->update(['company_id' => $companyId]);
            if ($ownerId) {
                DB::table('users')->where('id', $ownerId)->update(['role' => 'owner']);
            }

            foreach (self::CATALOG as $name) {
                Schema::table($name, fn (Blueprint $table) => $table->char('company_id', 36)->nullable()->after('id')->index());
                DB::table($name)->update(['company_id' => $companyId]);
            }
        } else {
            foreach (self::CATALOG as $name) {
                Schema::table($name, fn (Blueprint $table) => $table->char('company_id', 36)->nullable()->after('id')->index());
            }
        }

        foreach (self::CATALOG as $name) {
            Schema::table($name, function (Blueprint $table) use ($name) {
                $table->char('company_id', 36)->nullable(false)->change();
                $table->dropIndex("{$name}_store_id_index");
                $table->dropColumn('store_id');
            });
        }

        Schema::create('subscription_invoices', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->char('company_id', 36)->index();
            $table->string('number')->unique();               // SUB-2026-000001
            $table->string('type', 20);                        // renewal | store_addon | manual
            $table->string('description');
            $table->json('lines')->nullable();                 // [{label, quantity, unit_price, amount}]
            $table->decimal('amount', 12, 2);
            $table->date('period_start')->nullable();
            $table->date('period_end')->nullable();
            $table->date('due_date');
            $table->string('status', 20)->default('unpaid');   // unpaid | paid | void
            $table->timestamp('paid_at')->nullable();
            $table->string('payment_method', 30)->nullable();  // manual | stripe
            $table->string('payment_reference')->nullable();
            $table->string('gateway_reference')->nullable();   // e.g. Stripe invoice / checkout id
            $table->string('proof_path')->nullable();          // customer's transfer slip (manual payments)
            $table->timestamp('proof_uploaded_at')->nullable();
            $table->timestamps();
        });

        Schema::create('platform_settings', function (Blueprint $table) {
            $table->string('key')->primary();
            $table->text('value')->nullable();
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('platform_settings');
        Schema::dropIfExists('subscription_invoices');

        // Catalog back to one store each: the company's first store.
        $firstStore = DB::table('stores')->orderBy('created_at')->get(['id', 'company_id'])
            ->groupBy('company_id')->map(fn ($rows) => $rows->first()->id);
        foreach (self::CATALOG as $name) {
            Schema::table($name, fn (Blueprint $table) => $table->char('store_id', 36)->nullable()->after('id')->index());
            foreach ($firstStore as $companyId => $storeId) {
                DB::table($name)->where('company_id', $companyId)->update(['store_id' => $storeId]);
            }
            Schema::table($name, function (Blueprint $table) use ($name) {
                $table->dropIndex("{$name}_company_id_index");
                $table->dropColumn('company_id');
            });
        }

        Schema::table('users', fn (Blueprint $table) => $table->dropColumn(['company_id', 'role', 'last_store_id']));
        Schema::table('stores', function (Blueprint $table) {
            $table->dropIndex('stores_company_id_index');
            $table->dropColumn('company_id');
        });
        Schema::dropIfExists('companies');
    }
};
