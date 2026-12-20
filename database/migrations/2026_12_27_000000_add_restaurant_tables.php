<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/** Restaurants: dining tables, and the order that stays open on a table until it is paid. */
return new class extends Migration
{
    public function up(): void
    {
        // Null = not asked yet (new companies are asked right after sign-up).
        Schema::table('companies', fn (Blueprint $table) => $table->string('business_type', 20)->nullable()->after('name'));
        DB::table('companies')->update(['business_type' => 'retail']);

        Schema::create('dining_tables', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->string('store_id', 36);
            $table->string('name', 20);
            $table->string('token', 40)->unique(); // in the QR code
            $table->timestamps();
            $table->unique(['store_id', 'name']);
        });

        Schema::create('table_orders', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->string('store_id', 36)->index();
            $table->string('dining_table_id', 36)->index();
            $table->string('table_name', 20);
            $table->string('status', 20)->default('open'); // open, closed
            $table->timestamp('closed_at')->nullable();
            $table->timestamps();
            $table->index(['dining_table_id', 'status']);
        });

        Schema::create('table_order_items', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->string('store_id', 36)->index();
            $table->string('table_order_id', 36)->index();
            $table->uuid('batch')->index(); // one press of "send", so sending it again adds nothing
            $table->string('product_id', 36);
            $table->string('name');
            $table->decimal('unit_price', 12, 2);
            $table->decimal('quantity', 12, 3);
            $table->string('note', 200)->nullable();
            $table->string('ordered_by')->nullable(); // staff name; null = the customer, by QR code
            $table->timestamp('served_at')->nullable();
            $table->timestamp('removed_at')->nullable();
            $table->string('removed_by')->nullable();
            $table->string('sale_id', 36)->nullable()->index(); // paid
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('table_order_items');
        Schema::dropIfExists('table_orders');
        Schema::dropIfExists('dining_tables');
        Schema::table('companies', fn (Blueprint $table) => $table->dropColumn('business_type'));
    }
};
