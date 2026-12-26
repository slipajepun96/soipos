<?php

namespace App\Http\Controllers;

use App\Support\CompanyRule;
use App\Support\Tax;
use App\Models\Product;
use App\Models\Quotation;
use App\Models\Sale;
use App\Models\SalePayment;
use App\Models\SalesEvent;
use App\Models\Setting;
use App\Services\SaleService;
use App\Services\StockLedger;
use Barryvdh\DomPDF\Facade\Pdf;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Arr;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;

class InvoiceController extends Controller
{
    public function __construct(private StockLedger $ledger, private SaleService $sales)
    {
    }

    public function index()
    {
        $invoices = Sale::where('document_type', 'invoice')
            ->withCount('items')
            ->orderByDesc('sale_date')
            ->orderByDesc('created_at')
            ->get();

        $open = $invoices->where('status', 'completed')->where('balance_due', '>', 0);
        $overdue = $open->where('is_overdue', true);

        return Inertia::render('Sales/InvoicesIndex', [
            'invoices' => $invoices,
            'paymentMethods' => Sale::PAYMENT_METHODS,
            'summary' => [
                'outstanding' => round($open->sum('balance_due'), 2),
                'outstanding_count' => $open->count(),
                'overdue' => round($overdue->sum('balance_due'), 2),
                'overdue_count' => $overdue->count(),
                'this_month' => round($invoices->where('status', 'completed')
                    ->filter(fn ($i) => $i->sale_date->isSameMonth(now()))
                    ->sum('total'), 2),
            ],
        ]);
    }

    /** New invoice; ?quotation=<id> starts from that quotation. */
    public function create(Request $request)
    {
        $quotation = $request->query('quotation') ? Quotation::with('items')->findOrFail($request->query('quotation')) : null;
        if ($quotation && $quotation->status !== 'open') {
            return redirect()->route('sales.quotations.index')->with(['type' => 'error', 'message' => __(':quote_no is :status, so it cannot be invoiced.', ['quote_no' => $quotation->quote_no, 'status' => __($quotation->status)])]);
        }

        return Inertia::render('Sales/InvoiceForm', [
            'type' => 'invoice',
            'quotation' => $quotation,
            'products' => Tax::withRates(Product::where('is_active', '1')->orderBy('product_name')->get()),
            'tax' => Tax::current(),
            'availableStock' => $this->ledger->saleableMap(),
            'paymentMethods' => Sale::PAYMENT_METHODS,
            'events' => SalesEvent::where('status', 'open')->orderBy('start_date')->get(['id', 'name']),
        ]);
    }

    public function store(Request $request): RedirectResponse
    {
        $request->merge(['document_type' => 'invoice']);
        $validated = $request->validate(
            array_merge(SaleService::rules(), [
                'due_date' => ['nullable', 'date', 'after_or_equal:sale_date'],
                'quotation_id' => ['nullable', 'string'],
            ]),
            [],
            SaleService::attributes(),
        );
        $sale = DB::transaction(function () use ($validated) {
            $quotation = isset($validated['quotation_id']) ? Quotation::lockForUpdate()->findOrFail($validated['quotation_id']) : null;
            if ($quotation && $quotation->status !== 'open') {
                throw ValidationException::withMessages(['quotation_id' => __(':quote_no is already :status.', ['quote_no' => $quotation->quote_no, 'status' => __($quotation->status)])]);
            }
            $sale = $this->sales->create($validated);
            $quotation?->update(['status' => 'invoiced', 'sale_id' => $sale->id]);

            return $sale;
        });

        return redirect()->route('sales.invoices.index')->with([
            'type' => 'success',
            'message' => $sale->balance_due > 0
                ? __('Invoice :number created — RM :amount outstanding.', ['number' => $sale->receipt_no, 'amount' => number_format($sale->balance_due, 2)])
                : __('Invoice :number created and paid in full.', ['number' => $sale->receipt_no]),
        ]);
    }

    /** Form to correct an issued invoice. */
    public function edit(Sale $sale)
    {
        if ($blocked = SaleService::amendBlocker($sale->load('items'))) {
            return redirect()->route('sales.invoices.index')->with(['type' => 'error', 'message' => $blocked]);
        }
        $tax = Tax::settingsOf($sale);
        // Including products on it that are no longer sold.
        $products = Product::where(fn ($q) => $q->where('is_active', '1')->orWhereIn('id', $sale->items->pluck('product_id')))
            ->orderBy('product_name')->get();

        return Inertia::render('Sales/InvoiceForm', [
            'type' => 'invoice',
            'invoice' => $sale,
            'products' => Tax::withRates($products, Tax::ratesOf($sale, $products, $tax)),
            'tax' => $tax,
        ]);
    }

    public function update(Request $request, Sale $sale): RedirectResponse
    {
        $rules = Arr::only(SaleService::rules(), [
            'customer_company', 'customer_phone', 'customer_email', 'customer_address', 'notes',
            'items', 'items.*.quantity', 'items.*.unit_price', 'discount', 'service_charge', 'expected_total',
        ]);
        $validated = $request->validate($rules + [
            'customer_name' => ['required', 'string', 'max:255'],
            'due_date' => ['required', 'date', 'after_or_equal:'.$sale->sale_date->toDateString()],
            'items.*.product_id' => ['required', 'string', CompanyRule::exists('products')->where(fn ($q) => $q
                ->where(fn ($q) => $q->where('is_active', '1')->orWhereIn('id', $sale->items->pluck('product_id')->filter()->all())))],
            'version' => ['required', 'integer'],
            'reason' => ['required', 'string', 'max:255'],
        ], ['reason.required' => __('Say why the invoice is changed.')], SaleService::attributes());

        $sale = $this->sales->amendInvoice($sale, $validated);

        return redirect()->route('sales.invoices.index')->with([
            'type' => 'success',
            'message' => __('Invoice :receipt_no amended (revision :version).', ['receipt_no' => $sale->receipt_no, 'version' => $sale->version]),
        ]);
    }

    /** A4 customer invoice. */
    public function pdf(Sale $sale)
    {
        $sale->load('items', 'payments', 'quotation');

        return Pdf::loadView('pdf.invoice', ['sale' => $sale, 'shop' => Setting::store()])
            ->setPaper('a4')
            ->stream("Invoice {$sale->receipt_no}.pdf");
    }

    /** A4 receipt of an invoice, or cash sale from the POS, in the layout of the invoice. */
    public function receiptPdf(Sale $sale)
    {
        abort_if($sale->payment_status === 'unpaid', 404, __('Nothing has been paid yet.'));
        $sale->load('items', 'payments', 'quotation');

        return Pdf::loadView('pdf.invoice', ['sale' => $sale, 'shop' => Setting::store(), 'isReceipt' => true])
            ->setPaper('a4')
            ->stream(($sale->document_type === 'invoice' ? 'Receipt' : 'Cash Sale')." {$sale->receipt_no}.pdf");
    }

    public function addPayment(Request $request, Sale $sale): RedirectResponse
    {
        $validated = $request->validate([
            'payment_date' => ['required', 'date', 'before_or_equal:today'],
            'method' => ['required', Rule::in(Sale::PAYMENT_METHODS)],
            'amount' => ['required', 'numeric', 'gt:0'],
            'reference' => ['nullable', 'string', 'max:255'],
        ]);

        $this->sales->addPayment($sale, $validated);
        $sale->refresh();

        return back()->with([
            'type' => 'success',
            'message' => $sale->balance_due > 0
                ? __('Payment of RM :amount recorded for :number — RM :due still due.', ['amount' => number_format((float) $validated['amount'], 2), 'number' => $sale->receipt_no, 'due' => number_format($sale->balance_due, 2)])
                : __('Payment of RM :amount recorded for :number — fully paid.', ['amount' => number_format((float) $validated['amount'], 2), 'number' => $sale->receipt_no]),
        ]);
    }

    public function deletePayment(Sale $sale, SalePayment $payment): RedirectResponse
    {
        abort_unless($payment->sale_id === $sale->id, 404);

        DB::transaction(function () use ($sale, $payment) {
            $sale = Sale::lockForUpdate()->findOrFail($sale->id);
            if ($sale->status === 'voided') {
                throw ValidationException::withMessages(['payment' => __('This sale has been voided.')]);
            }
            $payment->delete();
            $sale->refreshBalance();
        });

        return back()->with(['type' => 'success', 'message' => __('Payment removed.')]);
    }
}
