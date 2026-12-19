<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/** Quotations: a priced offer to a customer. They move no stock and take no money until invoiced. */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('quotations', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->uuid('store_id')->index();
            $table->string('quote_no', 50);
            $table->date('quote_date');
            $table->date('valid_until');
            $table->string('status', 20)->default('open'); // open | declined | invoiced
            $table->uuid('sale_id')->nullable()->index(); // the invoice made from it
            $table->string('customer_name');
            $table->string('customer_company')->nullable();
            $table->string('customer_phone', 50)->nullable();
            $table->string('customer_email')->nullable();
            $table->text('customer_address')->nullable();
            $table->text('notes')->nullable();
            $table->decimal('subtotal', 15, 2);
            $table->decimal('discount', 15, 2)->default(0);
            $table->decimal('service_charge', 12, 2)->default(0);
            $table->decimal('service_charge_rate', 5, 2)->default(0);
            $table->decimal('tax_total', 12, 2)->default(0);
            $table->boolean('tax_inclusive')->default(true);
            $table->string('tax_name', 20)->nullable();
            $table->string('tax_reg_no', 50)->nullable();
            $table->json('tax_lines')->nullable();
            $table->decimal('total', 15, 2);
            $table->string('created_by')->nullable();
            $table->timestamps();
            $table->unique(['store_id', 'quote_no']);
        });

        Schema::create('quotation_items', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->foreignUuid('quotation_id')->constrained()->cascadeOnDelete();
            $table->unsignedInteger('position')->default(0);
            $table->uuid('product_id')->nullable();
            $table->string('product_name');
            $table->string('product_sku_code')->nullable();
            $table->string('product_unit')->nullable();
            $table->string('product_size')->nullable();
            $table->string('sold_by', 10)->default('unit');
            $table->decimal('quantity', 15, 4);
            $table->decimal('unit_price', 15, 4);
            $table->decimal('line_total', 15, 2);
            $table->decimal('tax_rate', 5, 2)->nullable();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('quotation_items');
        Schema::dropIfExists('quotations');
    }
};
