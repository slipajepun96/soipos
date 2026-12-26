<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\Company;
use App\Models\SubscriptionInvoice;
use App\Services\BillingService;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;

/** Master admin: issue bills, record manual payments, void mistakes. */
class AdminInvoiceController extends Controller
{
    public function __construct(private BillingService $billing) {}

    /** A one-off bill (setup fee, custom charge...). */
    public function store(Request $request, Company $company): RedirectResponse
    {
        $data = $request->validate([
            'description' => ['required', 'string', 'max:255'],
            'amount' => ['required', 'numeric', 'min:0.01'],
            'due_date' => ['required', 'date'],
        ]);

        $invoice = $this->billing->issue($company, [
            'type' => 'manual',
            'description' => $data['description'],
            'lines' => [['label' => $data['description'], 'quantity' => 1, 'unit_price' => round((float) $data['amount'], 2), 'amount' => round((float) $data['amount'], 2)]],
            'amount' => round((float) $data['amount'], 2),
            'due_date' => $data['due_date'],
        ]);

        return back()->with(['type' => 'success', 'message' => __('Bill :number issued.', ['number' => $invoice->number])]);
    }

    /** Next month's bill now, instead of waiting for the daily run. */
    public function renew(Company $company): RedirectResponse
    {
        if ($company->invoices()->where('type', 'renewal')->where('status', 'unpaid')->exists()) {
            return back()->with(['type' => 'error', 'message' => __('There is already an unpaid renewal bill.')]);
        }
        $invoice = $this->billing->issueRenewal($company);

        return back()->with(['type' => 'success', 'message' => __('Bill :number issued for :description.', ['number' => $invoice->number, 'description' => $invoice->description])]);
    }

    public function markPaid(Request $request, SubscriptionInvoice $invoice): RedirectResponse
    {
        $data = $request->validate([
            'payment_reference' => ['nullable', 'string', 'max:255'],
            'paid_at' => ['nullable', 'date'],
        ]);
        $this->billing->markPaid($invoice, 'manual', $data['payment_reference'] ?? null, ($data['paid_at'] ?? null) ? Carbon::parse($data['paid_at']) : null);

        $company = $invoice->company->fresh();

        return back()->with(['type' => 'success', 'message' => __(':number marked paid.', ['number' => $invoice->number]).($company->paid_until ? ' '.__('Paid until :date.', ['date' => $company->paid_until->translatedFormat('j M Y')]) : '')]);
    }

    public function void(SubscriptionInvoice $invoice): RedirectResponse
    {
        $this->billing->void($invoice);

        return back()->with(['type' => 'success', 'message' => __(':number voided.', ['number' => $invoice->number])]);
    }
}
