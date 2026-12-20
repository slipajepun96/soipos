<?php

use App\Models\PlatformSetting;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/** Two plans: Essential (free) and Business. Companies that already exist stay on everything they have: Business. */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('companies', fn (Blueprint $table) => $table->string('plan', 20)->default('business')->after('name'));

        // Business is one flat price; more stores do not cost more.
        PlatformSetting::setMany(['base_price' => 40, 'extra_store_price' => 0]);
    }

    public function down(): void
    {
        Schema::table('companies', fn (Blueprint $table) => $table->dropColumn('plan'));
    }
};
