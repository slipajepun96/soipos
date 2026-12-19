<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/** How each line was sold: a 1 KG pack sold by unit is not a weight, whatever its size unit says. */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('sale_items', fn (Blueprint $table) => $table->string('sold_by', 10)->default('unit'));

        // Products sold by weight are saved with the unit "kg" and no size; packs always have a size ("1 KG").
        DB::table('sale_items')->where('product_unit', 'kg')
            ->where(fn ($q) => $q->whereNull('product_size')->orWhere('product_size', ''))
            ->update(['sold_by' => 'weight']);
    }

    public function down(): void
    {
        Schema::table('sale_items', fn (Blueprint $table) => $table->dropColumn('sold_by'));
    }
};
