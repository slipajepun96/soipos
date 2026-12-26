<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/** Paying subscription bills with Stripe, and QR ordering as a paid add-on per store. */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('companies', function (Blueprint $table) {
            $table->string('stripe_payment_method_id')->nullable(); // set = bills are paid automatically
            $table->string('stripe_card')->nullable();              // "Visa 4242"
        });
        Schema::table('subscription_invoices', function (Blueprint $table) {
            $table->string('checkout_id')->nullable();              // last payment page opened for the bill
            $table->unsignedTinyInteger('auto_pay_attempts')->default(0);
            $table->string('auto_pay_error')->nullable();
        });
        Schema::table('stores', function (Blueprint $table) {
            $table->boolean('qr_ordering')->default(false);
            $table->boolean('qr_ordering_free')->default(false);    // had it before it was sold
            $table->date('qr_ordering_paid_until')->nullable();     // switched off, but charged up to here
        });

        // Restaurants that already have tables keep their printed QR codes working, without a charge.
        DB::table('stores')->whereIn('id', DB::table('dining_tables')->distinct()->pluck('store_id'))
            ->update(['qr_ordering' => true, 'qr_ordering_free' => true]);
    }

    public function down(): void
    {
        Schema::table('stores', fn (Blueprint $table) => $table->dropColumn(['qr_ordering', 'qr_ordering_free', 'qr_ordering_paid_until']));
        Schema::table('subscription_invoices', fn (Blueprint $table) => $table->dropColumn(['checkout_id', 'auto_pay_attempts', 'auto_pay_error']));
        Schema::table('companies', fn (Blueprint $table) => $table->dropColumn(['stripe_payment_method_id', 'stripe_card']));
    }
};
