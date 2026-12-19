<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/** Sales tax (SST) and service charge: company settings, product rates, and what each sale charged. */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('companies', fn (Blueprint $table) => $table->json('tax_settings')->nullable());

        // null = follow the category, then the company rate; 0 = not taxed.
        Schema::table('product_categories', fn (Blueprint $table) => $table->decimal('tax_rate', 5, 2)->nullable());
        Schema::table('products', fn (Blueprint $table) => $table->decimal('tax_rate', 5, 2)->nullable());

        // Copied onto the sale, so changing the settings never changes past receipts.
        Schema::table('sales', function (Blueprint $table) {
            $table->decimal('service_charge', 12, 2)->default(0);
            $table->decimal('service_charge_rate', 5, 2)->default(0);
            $table->decimal('tax_total', 12, 2)->default(0);
            $table->boolean('tax_inclusive')->default(true);
            $table->string('tax_name', 20)->nullable(); // null = tax was off
            $table->string('tax_reg_no', 50)->nullable();
            $table->json('tax_lines')->nullable(); // [{rate, taxable, tax}], taxable = before tax
        });
        Schema::table('sale_items', fn (Blueprint $table) => $table->decimal('tax_rate', 5, 2)->nullable());
    }

    public function down(): void
    {
        Schema::table('sale_items', fn (Blueprint $table) => $table->dropColumn('tax_rate'));
        Schema::table('sales', fn (Blueprint $table) => $table->dropColumn([
            'service_charge', 'service_charge_rate', 'tax_total', 'tax_inclusive', 'tax_name', 'tax_reg_no', 'tax_lines',
        ]));
        Schema::table('products', fn (Blueprint $table) => $table->dropColumn('tax_rate'));
        Schema::table('product_categories', fn (Blueprint $table) => $table->dropColumn('tax_rate'));
        Schema::table('companies', fn (Blueprint $table) => $table->dropColumn('tax_settings'));
    }
};
