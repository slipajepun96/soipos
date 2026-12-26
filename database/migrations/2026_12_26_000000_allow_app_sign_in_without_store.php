<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/** An owner whose stores are all closed can still open the company page in the phone app. */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('pos_devices', fn (Blueprint $table) => $table->string('store_id', 36)->nullable()->change());
    }

    public function down(): void
    {
        DB::table('pos_devices')->whereNull('store_id')->delete();
        Schema::table('pos_devices', fn (Blueprint $table) => $table->string('store_id', 36)->nullable(false)->change());
    }
};
