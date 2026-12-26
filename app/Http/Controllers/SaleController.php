<?php

namespace App\Http\Controllers;

use App\Models\Sale;
use App\Models\SalePayment;
use App\Models\Setting;
use App\Services\SaleService;
use App\Support\Barcode;
use App\Support\Logo;
use App\Support\PosData;
use App\Support\PosLock;
use App\Support\Tax;
use Barryvdh\DomPDF\Facade\Pdf;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Inertia\Inertia;

class SaleController extends Controller
{
    public function __construct(private SaleService $sales)
    {
    }

    /** The POS register screen. */
    public function pos()
    {
        return Inertia::render('Sales/Pos', PosData::get());
    }

    public function checkout(Request $request): JsonResponse
    {
        $validated = $request->validate(SaleService::rules(fromTable: $request->filled('table_item_ids')), [], SaleService::attributes());
        unset($validated['sale_date']); // POS sales are always dated today

        return response()->json(['sale' => $this->sales->create($validated)], 201);
    }

    /** Today's sales, to reprint or void from the POS (cashiers have no Sales page). */
    public function posSales(): JsonResponse
    {
        return response()->json(['sales' => Sale::whereDate('sale_date', today())->latest()
            ->get(['id', 'receipt_no', 'document_type', 'status', 'total', 'amount_paid', 'payment_method', 'cashier_name', 'created_at'])]);
    }

    /** Sales history with daily totals. */
    public function index(Request $request)
    {
        $filters = $request->validate([
            'from' => ['nullable', 'date'],
            'to' => ['nullable', 'date'],
        ]);
        $from = $filters['from'] ?? now()->toDateString();
        $to = $filters['to'] ?? $from;

        $sales = Sale::withCount('items')
            ->with('event:id,name')
            ->whereBetween('sale_date', [$from, $to])
            ->orderByDesc('created_at')
            ->get();

        $completed = $sales->where('status', 'completed');

        // Money actually received in the period, whichever day the sale was made.
        $collected = SalePayment::query()
            ->join('sales', 'sales.id', '=', 'sale_payments.sale_id')
            ->where('sales.status', 'completed')
            ->whereBetween('sale_payments.payment_date', [$from, $to])
            ->selectRaw('sale_payments.method, COUNT(*) as count, SUM(sale_payments.amount) as total')
            ->groupBy('sale_payments.method')
            ->get()
            ->keyBy('method');

        return Inertia::render('Sales/SalesIndex', [
            'filters' => ['from' => $from, 'to' => $to],
            'sales' => $sales,
            'showTaxReport' => Tax::current()['enabled'] || Sale::whereNotNull('tax_lines')->exists(),
            'summary' => [
                'count' => $completed->count(),
                'gross' => round($completed->sum('subtotal'), 2),
                'discount' => round($completed->sum('discount'), 2),
                'net' => round($completed->sum('total'), 2),
                'tax' => round($completed->sum('tax_total'), 2),
                'service_charge' => round($completed->sum('service_charge'), 2),
                'on_credit' => round($completed->sum('balance_due'), 2),
                'collected' => round($collected->sum('total'), 2),
                'voided' => $sales->where('status', 'voided')->count(),
                'by_method' => collect(Sale::PAYMENT_METHODS)->map(fn ($method) => [
                    'method' => $method,
                    'count' => (int) ($collected->get($method)->count ?? 0),
                    'total' => round((float) ($collected->get($method)->total ?? 0), 2),
                ])->values(),
            ],
        ]);
    }

    public function show(Sale $sale): JsonResponse
    {
        return response()->json(['sale' => $sale->load('items', 'payments', 'versions')]);
    }

    /**
     * 80mm thermal receipt, shown inline so the browser can print it. The phone app asks for
     * ?paper=80 or 58 (mm), which keeps to the part of the paper a receipt printer can reach.
     */
    public function receipt(Request $request, Sale $sale)
    {
        $paper = in_array($request->query('paper'), ['58', '80'], true) ? (int) $request->query('paper') : null;
        $narrow = $paper === 58;
        $sale->load('items', 'payments');
        $shop = Setting::store();
        $height = 300 + Barcode::PRINT_HEIGHT + Logo::receiptSpace($shop['logo'])
            + $sale->items->count() * 30
            + $sale->payments->count() * 14
            + ($sale->discount > 0 ? 14 : 0)
            + ($sale->service_charge > 0 ? 14 : 0)
            + ($sale->rounding != 0 ? 14 : 0)
            + count($sale->taxRows()) * 14
            + ($sale->tax_reg_no ? 12 : 0)
            + ($sale->balance_due > 0 ? 28 : 0)
            + ($shop['email'] ? 12 : 0)
            + substr_count((string) $shop['address'], "\n") * 12
            + ($sale->status === 'voided' ? 70 : 0)
            + ($sale->notes ? 30 : 0)
            + ($narrow ? 80 + $sale->items->count() * 14 : 0); // more lines wrap
        $height *= $paper ? 1.25 : 1; // larger letters

        return Pdf::loadView('pdf.receipt', ['sale' => $sale, 'shop' => $shop, 'paper' => $paper])
            ->setPaper([0, 0, $narrow ? 164.41 : 226.77, $height]) // 58 or 80 mm wide, in points
            ->stream("{$sale->receipt_no}.pdf");
    }

    /** Anyone selling may ask to void; a manager of this store approves it by scanning their code. */
    public function void(Request $request, Sale $sale): RedirectResponse
    {
        $this->sales->voidWithApproval($sale, $request->all(), PosLock::scannedBy($request) ?? $request->user()); // whoever is at the counter

        return back()->with([
            'type' => 'success',
            'message' => $sale->document_type === 'invoice'
                ? __('Invoice :number voided and stock returned.', ['number' => $sale->receipt_no])
                : __('Cash sale :number voided and stock returned.', ['number' => $sale->receipt_no]),
        ]);
    }
}
