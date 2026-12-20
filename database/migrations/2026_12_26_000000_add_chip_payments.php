<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/** DuitNow QR payments through CHIP: the merchant's own CHIP account, and each payment asked for at the POS. */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('companies', function (Blueprint $table) {
            $table->boolean('chip_enabled')->default(false);
            $table->text('chip_settings')->nullable(); // encrypted
        });

        Schema::create('chip_payments', function (Blueprint $table) {
            $table->uuid('id')->primary(); // also the sale's client_uuid, so a payment makes one sale at most
            $table->string('store_id', 36)->index();
            $table->string('purchase_id', 64)->nullable()->unique();
            $table->decimal('amount', 12, 2);
            $table->string('status', 20)->default('pending'); // pending, paid, cancelled, expired, failed
            $table->boolean('is_test')->default(false);
            $table->text('checkout_url')->nullable();
            $table->json('payload'); // the sale as the customer was told it
            $table->string('seller_id', 36)->nullable();
            $table->string('sale_id', 36)->nullable()->index();
            $table->text('error')->nullable(); // paid, but the sale could not be saved yet
            $table->timestamp('expires_at')->nullable();
            $table->timestamp('paid_at')->nullable();
            $table->timestamps();
            $table->index(['status', 'created_at']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('chip_payments');
        Schema::table('companies', fn (Blueprint $table) => $table->dropColumn(['chip_enabled', 'chip_settings']));
    }
};
