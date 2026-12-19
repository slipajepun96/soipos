<?php

namespace App\Support;

use Illuminate\Support\Facades\DB;

/**
 * The company the current request works in: the company of the current store.
 * Shared catalog data (products, categories, suppliers, Bakul items) is filtered by it,
 * so CurrentStore::using() on another store automatically switches company as well.
 */
class CurrentCompany
{
    /** store id => company id (stores never move between companies). */
    private static array $companyOfStore = [];

    public static function id(): ?string
    {
        $storeId = CurrentStore::id();
        if ($storeId === null) {
            return null;
        }

        return self::$companyOfStore[$storeId] ??= DB::table('stores')->where('id', $storeId)->value('company_id');
    }
}
