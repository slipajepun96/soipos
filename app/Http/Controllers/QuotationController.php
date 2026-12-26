<?php

namespace App\Http\Controllers;

use App\Models\Product;
use App\Models\Quotation;
use App\Models\Setting;
use App\Services\SaleService;
use App\Support\Tax;
use Barryvdh\DomPDF\Facade\Pdf;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Arr;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;
use Inertia\Response;

/** Quotations, shown together with invoices. InvoiceController turns one into an invoice. */
class QuotationController extends Controller
{
    public function __construct(private SaleService $sales)
    {
    }

    public function index(): Response
    {
        return Inertia::render('Sales/QuotationsIndex', [
            'quotations' => Quotation::with('sale:id,receipt_no', 'versions')->orderByDesc('quote_date')->orderByDesc('created_at')->get(),
        ]);
    }

    public function create(): Response
    {
        return $this->form(null);
    }

    public function edit(Quotation $quotation): Response|RedirectResponse
    {
        if ($quotation->status === 'invoiced') {
            return redirect()->route('sales.quotations.index')->with(['type' => 'error', 'message' => __(':quote_no is already invoiced, so it cannot be changed.', ['quote_no' => $quotation->quote_no])]);
        }

        return $this->form($quotation);
    }

    public function store(Request $request): RedirectResponse
    {
        $quotation = $this->save(new Quotation, $this->validated($request));

        return redirect()->route('sales.quotations.index')->with(['type' => 'success', 'message' => __('Quotation :quote_no created.', ['quote_no' => $quotation->quote_no])]);
    }

    public function update(Request $request, Quotation $quotation): RedirectResponse
    {
        $quotation = $this->save($quotation, $this->validated($request) + $request->validate([
            'version' => ['required', 'integer'],
            'reason' => ['nullable', 'string', 'max:255'],
        ]));

        return redirect()->route('sales.quotations.index')->with(['type' => 'success', 'message' => __('Quotation :quote_no saved as revision :version.', ['quote_no' => $quotation->quote_no, 'version' => $quotation->version])]);
    }

    /** The customer said no, or changed their mind again. */
    public function toggleDeclined(Quotation $quotation): RedirectResponse
    {
        return DB::transaction(function () use ($quotation) {
            $quotation = $this->changeable($quotation);
            $quotation->update(['status' => $quotation->status === 'open' ? 'declined' : 'open']);

            return back()->with(['type' => 'success', 'message' => $quotation->quote_no.($quotation->status === 'open' ? ' is open again.' : ' marked as declined.')]);
        });
    }

    /** A4 quotation for the customer. */
    public function pdf(Quotation $quotation)
    {
        return Pdf::loadView('pdf.invoice', ['sale' => $quotation->load('items'), 'shop' => Setting::store()])
            ->setPaper('a4')
            ->stream("Quotation {$quotation->quote_no}.pdf");
    }

    private function form(?Quotation $quotation): Response
    {
        return Inertia::render('Sales/InvoiceForm', [
            'type' => 'quotation',
            'quotation' => $quotation?->load('items'),
            'products' => Tax::withRates(Product::where('is_active', '1')->orderBy('product_name')->get()),
            'tax' => Tax::current(),
        ]);
    }

    /** Uses the invoice form's field names: sale_date = quotation date, due_date = valid until. */
    private function validated(Request $request): array
    {
        $rules = Arr::only(SaleService::rules(), [
            'sale_date', 'customer_name', 'customer_company', 'customer_phone', 'customer_email', 'customer_address', 'notes',
            'items', 'items.*.product_id', 'items.*.quantity', 'items.*.unit_price', 'discount', 'service_charge', 'expected_total',
        ]);

        return $request->validate(array_merge($rules, [
            'customer_name' => ['required', 'string', 'max:255'],
            'sale_date' => ['required', 'date', 'before_or_equal:today'],
            'due_date' => ['required', 'date', 'after_or_equal:sale_date'],
        ]), [], ['sale_date' => __('quotation date'), 'due_date' => __('valid until date')] + SaleService::attributes());
    }

    private function save(Quotation $quotation, array $data): Quotation
    {
        return DB::transaction(function () use ($quotation, $data) {
            if ($quotation->exists) {
                $quotation = $this->changeable($quotation);
                $quotation->startNewVersion((int) $data['version'], $data['reason'] ?? null);
            } else {
                $quotation->quote_no = Quotation::nextNumber($data['sale_date']);
                $quotation->created_by = request()->user()->name;
            }
            $priced = $this->sales->price($this->sales->resolveItems($data['items']), $data);
            SaleService::assertExpectedTotal($data, $priced['total']);

            $quotation->fill(Arr::only($data, ['customer_name', 'customer_company', 'customer_phone', 'customer_email', 'customer_address', 'notes'])
                + $priced['fields'] + [
                    'quote_date' => $data['sale_date'],
                    'valid_until' => $data['due_date'],
                    'total' => $priced['total'],
                    'status' => 'open', // changing a declined one offers it again
                ])->save();
            $quotation->items()->delete();
            foreach ($priced['lines'] as $position => $line) {
                $quotation->items()->create($line + ['position' => $position]);
            }

            return $quotation;
        });
    }

    private function changeable(Quotation $quotation): Quotation
    {
        $quotation = Quotation::lockForUpdate()->findOrFail($quotation->id);
        if ($quotation->status === 'invoiced') {
            throw ValidationException::withMessages(['quotation' => __(':quote_no is already invoiced, so it cannot be changed.', ['quote_no' => $quotation->quote_no])]);
        }

        return $quotation;
    }
}
