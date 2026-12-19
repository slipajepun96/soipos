<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/** Keeps what a quotation or invoice said before each change. */
return new class extends Migration
{
    public function up(): void
    {
        foreach (['quotations', 'sales'] as $name) {
            Schema::table($name, fn (Blueprint $table) => $table->unsignedInteger('version')->default(1));
        }

        Schema::create('document_versions', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->uuid('store_id')->index();
            $table->string('document_type', 20); // quotation | sale
            $table->uuid('document_id');
            $table->unsignedInteger('version'); // the version kept here, replaced by version + 1
            $table->json('snapshot'); // { document: columns, items: [columns] }
            $table->string('reason')->nullable(); // why it was replaced
            $table->string('created_by')->nullable(); // who replaced it
            $table->timestamps();
            $table->unique(['document_id', 'version']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('document_versions');
        foreach (['quotations', 'sales'] as $name) {
            Schema::table($name, fn (Blueprint $table) => $table->dropColumn('version'));
        }
    }
};
