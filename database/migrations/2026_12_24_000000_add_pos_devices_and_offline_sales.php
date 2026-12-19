<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/** The POS inside the phone app: its own sign-in per device, and sales sent after working offline. */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('pos_devices', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->char('token_hash', 64)->unique();
            $table->string('user_id', 36)->index(); // users.id is a number or a UUID, depending on the database
            $table->string('store_id', 36)->index();
            $table->timestamp('last_used_at')->nullable();
            $table->timestamps();
        });

        // Made by the phone for each sale, so sending it twice saves it once.
        Schema::table('sales', fn (Blueprint $table) => $table->uuid('client_uuid')->nullable()->unique());
    }

    public function down(): void
    {
        Schema::table('sales', fn (Blueprint $table) => $table->dropColumn('client_uuid'));
        Schema::dropIfExists('pos_devices');
    }
};
