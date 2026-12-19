<?php

namespace App\Support;

use App\Models\Product;
use App\Models\ProductCategory;
use App\Models\Sale;
use App\Models\SalesEvent;
use App\Models\Setting;
use App\Services\StockLedger;

/** What the POS screen works with, on the website and in the phone app. */
class PosData
{
    public static function get(): array
    {
        return [
            'products' => Tax::withRates(Product::where('is_active', '1')
                ->orderBy('product_name')
                ->get(['id', 'product_name', 'product_sku_code', 'product_code', 'product_unit',
                    'product_num_of_measure', 'product_price', 'product_img_address', 'product_category_id', 'track_stock', 'is_bundle', 'sold_by', 'tax_rate'])),
            'tax' => Tax::current(),
            'categories' => ProductCategory::orderBy('product_categories_name')
                ->get(['id', 'product_categories_name']),
            'availableStock' => app(StockLedger::class)->saleableMap(),
            'paymentMethods' => Sale::PAYMENT_METHODS,
            'duitnowQr' => Setting::store()['duitnow_qr'],
            'bankAccount' => Setting::bankAccount(),
            'events' => SalesEvent::where('status', 'open')->withExists('partners')->orderBy('start_date')->get(['id', 'name', 'location', 'start_date', 'end_date']),
        ];
    }
}
