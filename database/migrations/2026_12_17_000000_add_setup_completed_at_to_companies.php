<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/** When a new company finished (or dismissed) the setup guide shown after sign-up. */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('companies', function (Blueprint $table) {
            $table->timestamp('setup_completed_at')->nullable()->after('paid_until');
        });

        // Companies already using the system do not need the guide.
        DB::table('companies')->update(['setup_completed_at' => now()]);
    }

    public function down(): void
    {
        Schema::table('companies', fn (Blueprint $table) => $table->dropColumn('setup_completed_at'));
    }
};
