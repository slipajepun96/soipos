<?php

namespace App\Services;

use App\Support\CompanyRule;
use App\Support\StoreRule;
use App\Models\Company;
use App\Models\Preorder;
use App\Models\Product;
use App\Models\Quotation;
use App\Models\Sale;
use App\Models\SalesEvent;
use App\Models\Stock;
use App\Models\StockDoc;
use App\Models\User;
use App\Support\CurrentCompany;
use App\Support\CurrentStore;
use App\Support\PosLock;
use App\Support\Tax;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Validator;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

/**
 * Creates POS receipts and invoices.
 *
 * Both post a Sales Invoice stock document straight away.
 */
class SaleService
{
    public function __construct(private StockLedger $ledger)
    {
    }

    /**
     * Validation rules shared by the POS checkout and the invoice form. `$alreadySold`: the phone
     * app sends a sale made offline, so a product or event closed since does not refuse it. `$fromTable`:
     * a restaurant bill, which can still be paid after a product on it was deactivated.
     */
    public static function rules(bool $alreadySold = false, bool $fromTable = false): array
    {
        $business = $alreadySold || (Company::find(CurrentCompany::id())?->isBusiness() ?? true); // Essential: cash sales only

        return [
            'document_type' => ['required', Rule::in($business ? ['receipt', 'invoice'] : ['receipt'])],
            'sales_event_id' => [...($business ? [] : ['prohibited']), 'nullable', 'string',
                StoreRule::exists('sales_events')->where(fn ($q) => $alreadySold ? $q : $q->where('status', 'open'))],
            'sale_date' => ['nullable', 'date', 'before_or_equal:today'],
            'due_date' => ['nullable', 'date'],
            'customer_name' => ['nullable', 'string', 'max:255', 'required_if:document_type,invoice'],
            'customer_company' => ['nullable', 'string', 'max:255'],
            'customer_phone' => ['nullable', 'string', 'max:50'],
            'customer_email' => ['nullable', 'email', 'max:255'],
            'customer_address' => ['nullable', 'string', 'max:1000'],
            'notes' => ['nullable', 'string', 'max:2000'],
            'items' => ['required', 'array', 'min:1'],
            'items.*.product_id' => ['required', 'string',
                ...($alreadySold ? [] : [CompanyRule::exists('products')->where(fn ($q) => $fromTable ? $q : $q->where('is_active', '1'))])],
            'items.*.quantity' => ['required', 'numeric', 'min:0.001'],
            'items.*.unit_price' => ['required', 'numeric', 'min:0'],
            'table_item_ids' => ['nullable', 'array', 'max:500'], // what a restaurant table ordered and now pays
            'table_item_ids.*' => ['string', 'max:36'],
            'discount' => ['nullable', 'numeric', 'min:0'],
            'service_charge' => ['boolean'],
            'expected_total' => ['nullable', 'numeric'], // what the screen showed
            'pay_later' => ['boolean'],
            'payment_method' => ['nullable', Rule::in(Sale::PAYMENT_METHODS), 'required_unless:pay_later,true'],
            'payment_amount' => ['nullable', 'numeric', 'min:0'],
            'amount_tendered' => ['nullable', 'numeric', 'min:0'],
            'payment_reference' => ['nullable', 'string', 'max:255'],
        ];
    }

    public static function attributes(): array
    {
        return [
            'items' => __('items'),
            'customer_name' => __('customer name'),
            'customer_phone' => __('phone number'),
            'payment_amount' => __('amount paid'),
            'sales_event_id' => __('event'),
        ];
    }

    /**
     * @param  array  $data  validated against rules(). From the phone app also client_uuid and, for a sale
     *                       made offline, sold_at, tax (the settings it was priced with) and items.*.tax_rate
     * @param  array|null  $resolved  priced lines built by the caller instead of from $data['items']
     */
    public function create(array $data, ?array $resolved = null): Sale
    {
        $type = $data['document_type'];
        $allowsCredit = $type === 'invoice';
        $payLater = (bool) ($data['pay_later'] ?? false);

        if ($payLater && !$allowsCredit) {
            throw ValidationException::withMessages(['pay_later' => __('Pay later is only available for invoices.')]);
        }

        return DB::transaction(function () use ($data, $type, $allowsCredit, $payLater, $resolved) {
            $soldOffline = isset($data['sold_at']);
            $resolved ??= $this->resolveItems($data['items'], keepMissing: $soldOffline);

            $lines = $this->stockLines($resolved, allowShort: $soldOffline || ! empty($data['table_item_ids'])); // a table has already eaten it

            $priced = $this->price($resolved, $data, $data['tax'] ?? null,
                isset($data['tax']) ? collect($data['items'])->pluck('tax_rate', 'product_id')->map(fn ($r) => (float) $r)->all() : null);

            // Paid in full with cash: round to 5 sen. A joint sale rounds its grand total, so it sets `rounding` itself.
            $cashInFull = ! $payLater && $data['payment_method'] === 'Cash' && ! ($allowsCredit && isset($data['payment_amount']));
            $rounding = $data['rounding'] ?? ($cashInFull ? Tax::cashRounding($priced['total']) : 0.0);
            $total = round($priced['total'] + $rounding, 2);
            self::assertExpectedTotal($data, $total);

            // How much is paid now.
            $method = $payLater ? null : $data['payment_method'];
            if ($payLater) {
                $paidNow = 0.0;
            } elseif ($allowsCredit && isset($data['payment_amount'])) {
                $paidNow = round((float) $data['payment_amount'], 2); // deposit / partial
                if ($paidNow > $total) {
                    throw ValidationException::withMessages(['payment_amount' => __('Amount paid cannot be more than the total.')]);
                }
            } else {
                $paidNow = $total;
            }

            $tendered = $paidNow;
            if ($method === 'Cash' && isset($data['amount_tendered'])) {
                $tendered = round((float) $data['amount_tendered'], 2);
                if ($tendered < $paidNow) {
                    throw ValidationException::withMessages(['amount_tendered' => __('Cash received is less than the amount due.')]);
                }
            }

            if ($type === 'invoice' && $paidNow < $total && empty($data['due_date'])) {
                $data['due_date'] = now()->addDays(30)->toDateString();
            }

            $date = $data['sale_date'] ?? now()->toDateString();
            $customer = trim($data['customer_name'] ?? '') ?: 'Walk-in customer';

            if ($lines) {
                $number = $docNum = $this->ledger->createDocument('Sales Invoice', $date, $this->stockParty($data, $customer), $lines, $type === 'invoice' ? 'Invoice' : 'POS sale');
            } else {
                $number = StockDoc::generateCustomId('Sales Invoice', $date);
                $docNum = null;
            }

            $sale = Sale::create([
                'receipt_no' => $number,
                'client_uuid' => $data['client_uuid'] ?? null,
                'document_type' => $type,
                'sales_event_id' => $data['sales_event_id'] ?? null,
                'stock_doc_num' => $docNum,
                'sale_date' => $date,
                'due_date' => $type === 'invoice' ? ($data['due_date'] ?? $date) : null,
                'customer_name' => $customer,
                'customer_company' => $data['customer_company'] ?? null,
                'customer_phone' => $data['customer_phone'] ?? null,
                'customer_email' => $data['customer_email'] ?? null,
                'customer_address' => $data['customer_address'] ?? null,
                'notes' => $data['notes'] ?? null,
                ...$priced['fields'],
                'rounding' => $rounding,
                'total' => $total,
                'payment_method' => $method,
                'payment_reference' => $data['payment_reference'] ?? null,
                'amount_paid' => 0,
                'amount_tendered' => $method ? $tendered : null,
                'change_due' => $method ? round($tendered - $paidNow, 2) : 0,
                'balance_due' => $total,
                'payment_status' => 'unpaid',
                'cashier_id' => PosLock::recordedBy()?->getKey(),
                'cashier_name' => PosLock::recordedBy()?->name ?? ($data['cashier_name'] ?? null),
            ]);

            foreach ($resolved as $i => $line) {
                $sale->items()->create($priced['lines'][$i] + [
                    'option_label' => $line['option_label'] ?? null,
                    'option_quantity' => $line['option_quantity'] ?? null,
                    'packs' => $line['packs'] ?? null,
                ]);
            }

            if ($paidNow > 0) {
                $sale->payments()->create([
                    'payment_date' => $date,
                    'method' => $method,
                    'amount' => $paidNow,
                    'reference' => $data['payment_reference'] ?? null,
                    'received_by' => PosLock::recordedBy()?->name,
                ]);
            }
            $sale->refreshBalance();
            if (! empty($data['table_item_ids'])) {
                app(TableOrderService::class)->settle($data['table_item_ids'], $sale, $soldOffline);
            }
            if ($soldOffline) {
                $sale->forceFill(['created_at' => $data['sold_at']])->save();
            }

            return $sale->fresh(['items', 'payments']);
        });
    }

    /**
     * Anyone selling may ask to void; a manager of this store approves it by scanning their code.
     *
     * @param  array  $input  reason, manager_code
     */
    public function voidWithApproval(Sale $sale, array $input, User $requester): void
    {
        $validated = Validator::validate($input, [
            'reason' => ['required', 'string', 'max:255'],
            'manager_code' => ['required', 'string', 'max:100'],
        ], ['manager_code.required' => __('A store manager must scan their code.')]);
        $approver = User::voidApprover($validated['manager_code'], CurrentCompany::id(), CurrentStore::id())
            ?? throw ValidationException::withMessages(['manager_code' => __('This is not the code of a manager of this store.')]);
        $voidedBy = $approver->name.($approver->is($requester) ? '' : " (asked by {$requester->name})");

        DB::transaction(function () use ($sale, $validated, $voidedBy) {
            $sale = Sale::lockForUpdate()->findOrFail($sale->id);
            if ($sale->status === 'voided') {
                throw ValidationException::withMessages(['reason' => __('This sale is already voided.')]);
            }

            $doc = $sale->stock_doc_num
                ? StockDoc::where('stock_doc_num', $sale->stock_doc_num)->lockForUpdate()->first()
                : null;
            if ($doc) {
                $this->ledger->deleteDocument($doc); // returns the items to stock
            }

            // A voided pre-order collection goes back to the pending list.
            Preorder::where('sale_id', $sale->id)->update([
                'status' => 'pending', 'sale_id' => null, 'collected_at' => null, 'collected_by' => null,
            ]);

            // A quotation whose invoice is voided can be invoiced again.
            Quotation::where('sale_id', $sale->id)->update(['status' => 'open', 'sale_id' => null]);

            $sale->update([
                'status' => 'voided',
                'void_reason' => $validated['reason'],
                'voided_by' => Str::limit($voidedBy, 250),
                'voided_at' => now(),
            ]);
        });
    }

    /** Why this sale cannot be amended, or null when it can. */
    public static function amendBlocker(Sale $sale): ?string
    {
        return match (true) {
            $sale->document_type !== 'invoice' => __(':receipt_no is a cash sale. Void it and sell again instead.', ['receipt_no' => $sale->receipt_no]),
            $sale->status === 'voided' => __(':receipt_no has been voided.', ['receipt_no' => $sale->receipt_no]),
            $sale->joint_checkout_id !== null => __(':receipt_no is part of a joint sale.', ['receipt_no' => $sale->receipt_no]),
            Product::whereIn('id', $sale->items->pluck('product_id')->unique())->count() < $sale->items->pluck('product_id')->unique()->count()
                => __('A product on :receipt_no no longer exists. Void the invoice and issue a new one instead.', ['receipt_no' => $sale->receipt_no]),
            default => null,
        };
    }

    /**
     * Correct an issued invoice. It keeps its number, date, payments and tax settings; what it
     * said before is kept as a version, and stock is corrected to the new items.
     *
     * @param  array  $data  customer, due_date, notes, items, discount, service_charge, expected_total, version, reason
     */
    public function amendInvoice(Sale $sale, array $data): Sale
    {
        return DB::transaction(function () use ($sale, $data) {
            $sale = Sale::with('items')->lockForUpdate()->findOrFail($sale->id);
            if ($blocked = self::amendBlocker($sale)) {
                throw ValidationException::withMessages(['version' => $blocked]);
            }

            $resolved = $this->resolveItems($data['items']);
            $tax = Tax::settingsOf($sale);
            $priced = $this->price($resolved, $data, $tax, Tax::ratesOf($sale, collect($resolved)->pluck('product')->unique('id'), $tax));
            // Cash already taken was rounded for the old total only.
            $rounding = abs($priced['total'] - ($sale->total - $sale->rounding)) < 0.005 ? $sale->rounding : 0.0;
            $total = round($priced['total'] + $rounding, 2);
            self::assertExpectedTotal($data, $total);
            if ($sale->amount_paid - $total > 0.004) {
                throw ValidationException::withMessages(['expected_total' => __('RM :amount is already paid, which is more than the new total. Refund the customer and remove the payment first.', ['amount' => number_format($sale->amount_paid, 2)])]);
            }

            $sale->startNewVersion((int) $data['version'], $data['reason']);

            $customer = trim($data['customer_name']);
            $party = $this->stockParty($data, $customer);
            $key = fn ($lines) => collect($lines)->map(fn ($l) => [$l['product_id'], round($l['quantity'], 4), round($l['unit_price'], 2)])->sort()->values()->all();
            if ($key($sale->items) !== $key($resolved)) {
                $sale->stock_doc_num = $this->repostStock($sale, $resolved, $party);
            } elseif ($sale->stock_doc_num) {
                StockDoc::where('stock_doc_num', $sale->stock_doc_num)->first()?->forceFill([
                    'stock_doc_supplier_name' => $party['name'],
                    'stock_doc_supplier_rob_num' => $party['reference'],
                    'stock_doc_supplier_address' => $party['address'],
                    'stock_doc_supplier_phone_num' => $party['phone'],
                    'stock_doc_supplier_email' => $party['email'],
                ])->save();
            }

            $sale->fill([
                'customer_name' => $customer,
                'customer_company' => $data['customer_company'] ?? null,
                'customer_phone' => $data['customer_phone'] ?? null,
                'customer_email' => $data['customer_email'] ?? null,
                'customer_address' => $data['customer_address'] ?? null,
                'notes' => $data['notes'] ?? null,
                'due_date' => $data['due_date'],
                ...$priced['fields'],
                'rounding' => $rounding,
                'total' => $total,
            ])->save();
            $sale->items()->delete();
            $sale->items()->createMany($priced['lines']);
            $sale->refreshBalance();

            return $sale->fresh(['items', 'payments']);
        });
    }

    /** Return the stock of an invoice and take out the new items, under the same number, date and costs. */
    private function repostStock(Sale $sale, array $resolved, array $party): ?string
    {
        $doc = $sale->stock_doc_num ? StockDoc::where('stock_doc_num', $sale->stock_doc_num)->lockForUpdate()->first() : null;
        $costs = [];
        if ($doc) {
            $costs = Stock::where('stock_doc_num', $doc->stock_doc_num)->pluck('stock_unit_cost', 'stock_product_id');
            $this->ledger->deleteDocument($doc);
        }
        $lines = array_map(function ($line) use ($costs) {
            $cost = (float) ($costs[$line['product']->id] ?? $line['unit_cost']);

            return ['unit_cost' => $cost, 'total_cost' => round($line['quantity'] * $cost, 2)] + $line;
        }, $this->stockLines($resolved));

        return $lines
            ? $this->ledger->createDocument('Sales Invoice', $sale->sale_date->toDateString(), $party, $lines, 'Invoice', number: $sale->receipt_no)
            : null;
    }

    /**
     * Stock lines of a sale. Bundles ("Bakul") take stock out of each of their components. Lines
     * without a product (untracked items) or for no-stock products are sold but move no stock.
     */
    private function stockLines(array $resolved, bool $allowShort = false): array
    {
        $tracked = array_values(array_filter(
            $this->ledger->expandBundles($resolved),
            fn ($line) => $line['product'] !== null && $line['product']->track_stock && ! $line['product']->is_bundle,
        ));

        return $this->ledger->outboundLines($tracked, fn ($item) => [
            'sales_unit_price' => $item['stock_unit_price'] ?? $item['unit_price'],
            'total_sales_price' => $item['line_total'],
        ], $allowShort);
    }

    private function stockParty(array $data, string $customer): array
    {
        return [
            'name' => ($data['customer_company'] ?? null) ?: $customer,
            'reference' => $data['customer_phone'] ?? '',
            'address' => $data['customer_address'] ?? '',
            'phone' => $data['customer_phone'] ?? null,
            'email' => $data['customer_email'] ?? null,
        ];
    }

    /**
     * Hand over a pre-order at the POS: take payment, deduct stock and record it as a receipt.
     *
     * @param  array  $payment  payment_method, amount_tendered, payment_reference
     */
    public function collectPreorder(Preorder $order, array $payment): Sale
    {
        return DB::transaction(function () use ($order, $payment) {
            $order = Preorder::with('lines', 'session')->lockForUpdate()->findOrFail($order->id);
            if ($order->status !== 'pending') {
                throw ValidationException::withMessages([
                    'preorder' => __('Order :order_no is already :status.', ['order_no' => $order->order_no, 'status' => __($order->status)]),
                ]);
            }

            $products = Product::whereIn('id', $order->lines->pluck('product_id'))->get()->keyBy('id');
            $resolved = $order->lines->map(function ($line) use ($products, $order) {
                $product = $line->product_id ? $products->get($line->product_id) : null; // null = untracked item
                if ($line->product_id && !$product) {
                    throw ValidationException::withMessages([
                        'preorder' => __('A product on order :order_no no longer exists.', ['order_no' => $order->order_no]),
                    ]);
                }
                $stockQty = round($line->quantity * $line->unit_quantity, 4);

                return [
                    'product' => $product,
                    'product_id' => $product?->id,
                    'quantity' => $stockQty,
                    'unit_price' => $line->unit_price,
                    'stock_unit_price' => $stockQty > 0 ? round($line->line_total / $stockQty, 4) : 0,
                    'line_total' => $line->line_total,
                    'option_label' => $line->label,
                    'option_quantity' => $line->unit_quantity,
                    'packs' => $line->quantity,
                ];
            })->all();

            $eventId = $order->session?->sales_event_id;
            if ($eventId && !SalesEvent::where('id', $eventId)->where('status', 'open')->exists()) {
                $eventId = null; // the event is closed; keep the sale out of its report
            }

            $sale = $this->create([
                'document_type' => 'receipt',
                'sales_event_id' => $eventId,
                'customer_name' => $order->customer_name,
                'customer_phone' => $order->customer_phone,
                'customer_address' => $order->customer_address,
                'notes' => "Pre-order {$order->order_no}" . ($order->session ? " ({$order->session->name})" : ''),
                'discount' => 0,
                'tax_inclusive' => true, // the price the customer ordered at is what they pay
                'pay_later' => false,
                'payment_method' => $payment['payment_method'],
                'amount_tendered' => $payment['amount_tendered'] ?? null,
                'payment_reference' => $payment['payment_reference'] ?? null,
            ], $resolved);

            $order->update([
                'status' => 'collected',
                'sale_id' => $sale->id,
                'collected_at' => now(),
                'collected_by' => PosLock::recordedBy()?->name,
            ]);

            return $sale;
        });
    }

    /**
     * Totals, tax and line details of a sale or quotation, as database fields.
     *
     * @param  array  $data  discount, service_charge, and tax_inclusive to override the company's setting
     * @param  array|null  $tax  settings to use instead of the company's
     * @param  array<string,float>|null  $rates  rate per product id, instead of today's
     * @return array{total:float,fields:array,lines:array}
     */
    public function price(array $resolved, array $data, ?array $tax = null, ?array $rates = null): array
    {
        $subtotal = round(collect($resolved)->sum('line_total'), 2);
        $discount = round((float) ($data['discount'] ?? 0), 2);
        if ($discount > $subtotal) {
            throw ValidationException::withMessages(['discount' => __('Discount cannot be more than the subtotal.')]);
        }
        $tax ??= Tax::current();
        $tax['inclusive'] = $data['tax_inclusive'] ?? $tax['inclusive'];
        $rates ??= Tax::rates(collect($resolved)->pluck('product')->filter()->unique('id'), $tax);
        $rateOf = fn ($line) => $line['product'] ? $rates[$line['product']->id] : (float) $tax['rate'];
        $quote = Tax::quote(
            array_map(fn ($line) => ['amount' => $line['line_total'], 'rate' => $rateOf($line)], $resolved),
            $discount, (bool) ($data['service_charge'] ?? false), $tax,
        );

        return [
            'total' => $quote['total'],
            'fields' => [
                'subtotal' => $subtotal,
                'discount' => $discount,
                'service_charge' => $quote['service_charge'],
                'service_charge_rate' => $quote['service_charge'] > 0 ? $tax['service_charge_rate'] : 0,
                'tax_total' => $quote['tax'],
                'tax_inclusive' => $tax['inclusive'],
                'tax_name' => $tax['enabled'] ? $tax['name'] : null,
                'tax_reg_no' => $tax['enabled'] ? $tax['reg_no'] : null,
                'tax_lines' => $quote['tax_lines'],
            ],
            'lines' => array_map(fn ($line) => [
                'product_id' => $line['product']?->id,
                'product_name' => $line['product']?->product_name ?? $line['option_label'],
                'product_sku_code' => $line['product']?->product_sku_code,
                'product_unit' => $line['product']?->product_unit,
                'product_size' => $line['product']?->sizeLabel(),
                'sold_by' => $line['product']?->isWeighed() ? 'weight' : 'unit',
                'quantity' => $line['quantity'],
                'unit_price' => $line['unit_price'],
                'line_total' => $line['line_total'],
                'tax_rate' => $tax['enabled'] ? $rateOf($line) : null,
            ], $resolved),
        ];
    }

    /** The customer was told a total: never save another one because the tax settings changed meanwhile. */
    public static function assertExpectedTotal(array $data, float $total): void
    {
        if (isset($data['expected_total']) && abs((float) $data['expected_total'] - $total) > 0.004) {
            throw ValidationException::withMessages(['expected_total' => __('The total is now RM :total because the tax or service charge settings changed. Refresh the page and try again.', ['total' => number_format($total, 2)])]);
        }
    }

    /** Turn submitted items into priced lines. `$keepMissing`: a product deleted since stays as a line with its name. */
    public function resolveItems(array $items, bool $keepMissing = false): array
    {
        Product::assertQuantities($items);
        $products = Product::whereIn('id', collect($items)->pluck('product_id'))->get()->keyBy('id');

        return collect($items)->map(function ($item) use ($products, $keepMissing) {
            $product = $products->get($item['product_id']);
            $quantity = (float) $item['quantity'];
            $price = round((float) $item['unit_price'], 2);

            return [
                'product' => $product,
                'product_id' => $product?->id,
                'quantity' => $quantity,
                'unit_price' => $price,
                'line_total' => round($quantity * $price, 2),
            ] + ($product || ! $keepMissing ? [] : ['option_label' => $item['name']]);
        })->values()->all();
    }

    /** Record a payment against a balance. */
    public function addPayment(Sale $sale, array $data): void
    {
        DB::transaction(function () use ($sale, $data) {
            $sale = Sale::lockForUpdate()->findOrFail($sale->id);
            $this->recordPayment($sale, $data);
        });
    }

    private function recordPayment(Sale $sale, array $data): void
    {
        if ($sale->status === 'voided') {
            throw ValidationException::withMessages(['amount' => __('This sale has been voided.')]);
        }
        if ((float) $data['amount'] - $sale->balance_due > 0.004) {
            throw ValidationException::withMessages([
                'amount' => __('Amount is more than the balance due (RM :amount).', ['amount' => number_format($sale->balance_due, 2)]),
            ]);
        }

        $sale->payments()->create([
            'payment_date' => $data['payment_date'],
            'method' => $data['method'],
            'amount' => round((float) $data['amount'], 2),
            'reference' => $data['reference'] ?? null,
            'received_by' => PosLock::recordedBy()?->name,
        ]);
        $sale->refreshBalance();
    }
}
