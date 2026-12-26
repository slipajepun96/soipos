<?php

namespace App\Http\Controllers;

use App\Models\Company;
use App\Models\Product;
use App\Models\ProductCategory;
use App\Models\Sale;
use App\Services\StockLedger;
use App\Support\CompanyRule;
use App\Support\CurrentCompany;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Inertia\Inertia;
use Inertia\Response;

/**
 * Setup guide after sign-up: add a category, add a product (with its opening stock), then
 * practise a sale. Categories and products are real; the practice sale is never saved.
 */
class SetupController extends Controller
{
    public function __construct(private StockLedger $ledger) {}

    public function show(): Response
    {
        return Inertia::render('Setup', [
            'categories' => ProductCategory::orderBy('product_categories_name')->get(['id', 'product_categories_name']),
            // The newest few are enough to practise with.
            'products' => Product::where('is_active', '1')->where('is_bundle', false)->latest()->limit(6)
                ->get(['id', 'product_name', 'product_unit', 'product_num_of_measure', 'product_price',
                    'product_img_address', 'product_category_id', 'track_stock', 'is_bundle', 'sold_by']),
            'availableStock' => $this->ledger->availableMap(),
            'paymentMethods' => Sale::PAYMENT_METHODS,
        ]);
    }

    public function storeCategory(Request $request): RedirectResponse
    {
        $data = $request->validate([
            'name' => ['required', 'string', 'max:255', CompanyRule::unique('product_categories', 'product_categories_name')],
        ], [
            'name.required' => __('Enter a category name.'),
            'name.unique' => __('You already have this category.'),
        ]);

        ProductCategory::create(['product_categories_name' => $data['name'], 'product_categories_sub_level' => '1']);

        return back()->with(['type' => 'success', 'message' => __('Category :name added.', ['name' => $data['name']])]);
    }

    public function storeProduct(Request $request): RedirectResponse
    {
        $weighed = $request->input('sold_by') === 'weight';
        $tracked = $request->boolean('track_stock');
        $data = $request->validate([
            'product_name' => ['required', 'string', 'max:255'],
            'product_category_id' => ['nullable', 'string', CompanyRule::exists('product_categories')],
            'sold_by' => ['required', 'in:unit,weight'],
            'product_num_of_measure' => [$weighed ? 'nullable' : 'required', 'numeric', 'gt:0'],
            'product_unit' => [$weighed ? 'nullable' : 'required', 'string', 'max:50'],
            'product_price' => ['required', 'numeric', 'min:0'],
            'track_stock' => ['required', 'boolean'],
            'opening_stock' => ['nullable', 'numeric', 'min:0', $weighed ? 'decimal:0,3' : 'integer'],
            'unit_cost' => ['nullable', 'numeric', 'min:0'],
            'product_low_stock_limit' => [$tracked ? 'required' : 'nullable', 'numeric', 'min:0'],
        ], [
            'opening_stock.integer' => __('Sold by unit: enter a whole number.'),
            'opening_stock.decimal' => __('Weight can have at most 3 decimals (grams).'),
        ], [
            'product_name' => __('product name'),
            'product_category_id' => __('category'),
            'product_num_of_measure' => __('size'),
            'product_unit' => __('size unit'),
            'product_price' => __('selling price'),
            'opening_stock' => __('stock on hand'),
            'unit_cost' => __('cost'),
            'product_low_stock_limit' => __('low stock limit'),
        ]);

        Product::assertPlanHasRoom();

        DB::transaction(function () use ($data, $weighed, $tracked) {
            $product = Product::create([
                'product_name' => $data['product_name'],
                'product_category_id' => $data['product_category_id'] ?? null,
                'sold_by' => $data['sold_by'],
                'product_unit' => $weighed ? 'kg' : $data['product_unit'],
                'product_num_of_measure' => $weighed ? 1 : $data['product_num_of_measure'],
                'product_price' => $data['product_price'],
                'track_stock' => $tracked,
                'product_low_stock_limit' => $tracked ? $data['product_low_stock_limit'] : null,
            ]);

            $quantity = (float) ($data['opening_stock'] ?? 0);
            if ($tracked && $quantity > 0) {
                $cost = (float) ($data['unit_cost'] ?? 0);
                $this->ledger->createDocument('Opening Stock', today()->toDateString(), ['name' => 'Opening balance'], [[
                    'product' => $product,
                    'entry_type' => 'in',
                    'quantity' => $quantity,
                    'unit_cost' => $cost,
                    'total_cost' => round($quantity * $cost, 2),
                ]]);
            }
        });

        return back()->with(['type' => 'success', 'message' => __(':product added.', ['product' => $data['product_name']])]);
    }

    /** Finished or dismissed: the reminder on the home screen goes away for the owner's company. */
    public function complete(Request $request): RedirectResponse
    {
        $data = $request->validate(['next' => ['nullable', 'in:home,pos']]);
        $user = $request->user();
        if ($user->isOwner() && $user->company_id === CurrentCompany::id()) {
            Company::whereKey($user->company_id)->whereNull('setup_completed_at')->update(['setup_completed_at' => now()]);
        }

        return redirect()->route(($data['next'] ?? 'home') === 'pos' ? 'sales.pos' : 'dashboard');
    }
}
