<?php

use App\Models\User;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Roles owner | manager | cashier (was owner | staff), and a personal code per user, printed
 * as a QR / barcode: it opens the POS, and a manager's code approves voiding a sale.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('users', function (Blueprint $table) {
            $table->string('access_code', 32)->nullable()->unique()->after('role');
            $table->string('role', 20)->default('cashier')->change();
        });

        // Existing staff could use every store page: managers keep that access.
        DB::table('users')->where('role', 'staff')->update(['role' => 'manager']);

        foreach (DB::table('users')->pluck('id') as $id) {
            DB::table('users')->where('id', $id)->update(['access_code' => User::newAccessCode()]);
        }
    }

    public function down(): void
    {
        DB::table('users')->whereIn('role', ['manager', 'cashier'])->update(['role' => 'staff']);
        Schema::table('users', function (Blueprint $table) {
            $table->dropUnique(['access_code']);
            $table->dropColumn('access_code');
            $table->string('role', 20)->default('staff')->change();
        });
    }
};
