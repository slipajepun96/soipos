<?php

namespace App\Http\Controllers;

use App\Models\Company;
use App\Models\DiningTable;
use App\Models\Preorder;
use App\Models\PreorderSession;
use App\Models\Product;
use App\Models\Sale;
use App\Models\SalesEvent;
use App\Models\Supplier;
use App\Models\TableOrder;
use App\Services\StockLedger;
use App\Support\CurrentCompany;
use Illuminate\Http\Request;
use Inertia\Inertia;

/** Home screen: one card per section, each with a quick number for the current store. */
class HomeController extends Controller
{
    public function __invoke(Request $request, StockLedger $ledger)
    {
        $company = Company::find(CurrentCompany::id());
        if ($company && ! $company->business_type && $request->user()->isOwner() && $request->user()->company_id === $company->id) {
            return redirect()->route('onboarding.show'); // left the question after sign-up unanswered
        }

        $live = Sale::where('status', '!=', 'voided');
        $today = (clone $live)->whereDate('sale_date', today());
        $unpaid = (clone $live)->where('document_type', 'invoice')->where('balance_due', '>', 0);

        $stock = $ledger->availableMap();
        $products = Product::where('is_active', '1')->stocked()->get(['id', 'product_low_stock_limit']);
        $lowStock = $products->filter(function ($p) use ($stock) {
            $limit = (float) $p->product_low_stock_limit;

            return $limit > 0 && ($stock[$p->id] ?? 0) <= $limit;
        })->count();

        $business = $company?->isBusiness() ?? true;

        return Inertia::render('Home', [
            'stats' => [
                ...($business ? [
                    'today_total' => round((float) (clone $today)->sum('total'), 2),
                    'today_count' => (clone $today)->count(),
                    'sales_count' => (clone $live)->count(),
                    'pending_preorders' => Preorder::where('status', 'pending')->count(),
                    'open_preorder_forms' => PreorderSession::where('status', 'open')->count(),
                    'unpaid_invoices' => (clone $unpaid)->count(),
                    'unpaid_total' => round((float) (clone $unpaid)->sum('balance_due'), 2),
                    'open_events' => SalesEvent::where('status', 'open')->count(),
                ] : []), // Essential has no sales figures
                ...($company?->isRestaurant() ? ['tables' => DiningTable::count(), 'open_tables' => TableOrder::where('status', 'open')->count()] : []),
                'products' => $products->count(),
                'low_stock' => $lowStock,
                'suppliers' => Supplier::where('is_active', '1')->count(),
            ],
        ]);
    }
}
