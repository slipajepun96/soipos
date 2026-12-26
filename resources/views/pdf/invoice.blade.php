<!DOCTYPE html>
<html lang="{{ app()->getLocale() }}">
<head>
    <meta charset="UTF-8">
    @php
        // Also prints quotations (no payments) and A4 receipts ($isReceipt): same layout.
        $isQuote = $sale instanceof \App\Models\Quotation;
        $isReceipt ??= false;
        $isCashSale = $isReceipt && $sale->document_type !== 'invoice'; // paid on the spot at the POS
        $title = match (true) {
            $isQuote => __('Quotation'),
            $isCashSale => __('Cash Sale'),
            $isReceipt => __('Receipt'),
            default => __('Invoice'),
        };
        $number = $isQuote ? $sale->quote_no : $sale->receipt_no;
    @endphp
    <title>{{ $title }} {{ $number }}</title>
    @php
        $money = fn ($v) => number_format((float) $v, 2);
        $qty = fn ($v) => rtrim(rtrim(number_format((float) $v, 4, '.', ','), '0'), '.');
        $date = fn ($v) => $v ? \Illuminate\Support\Carbon::parse($v)->format('d/m/Y') : '-';
        $voided = $sale->status === 'voided';
        $replaced ??= null; // set when printing an old version
        $statusClass = $replaced ? 'superseded' : ($voided ? 'void' : match ($sale->payment_status) {
            'paid' => 'paid',
            'partial' => $sale->is_overdue ? 'overdue' : 'partial',
            default => $sale->is_overdue ? 'overdue' : 'unpaid',
        });
        $statusLabel = match ($statusClass) {
            'superseded' => __('SUPERSEDED'),
            'void' => __('VOID'),
            'paid' => __('PAID'),
            'partial' => __('PARTIALLY PAID'),
            'overdue' => $sale->payment_status === 'partial' ? __('PARTIALLY PAID · OVERDUE') : __('OVERDUE'),
            default => __('UNPAID'),
        };
    @endphp
    <style>
        @font-face {
            font-family: "Inter";
            src: url("{{ resource_path('font/Inter-VariableFont_opsz,wght.ttf') }}") format("truetype");
            font-weight: 400;
        }
        @font-face {
            font-family: "Inter";
            src: url("{{ resource_path('font/Inter-Bold.ttf') }}") format("truetype");
            font-weight: 700;
        }
        @page { margin: 40px; }
        body { color: #0a0a0a; font-family: "Inter", sans-serif; font-size: 10px; line-height: 1.45; }
        .muted { color: #737373; }
        .bold { font-weight: bold; }
        .right { text-align: right; }
        table { border-collapse: collapse; width: 100%; }
        td, th { vertical-align: top; }
        .top td { padding: 0; }
        .store { font-size: 18px; font-weight: bold; }
        .title { font-size: 26px; font-weight: bold; letter-spacing: 2px; }
        .status { border: 1px solid; border-radius: 12px; display: inline-block; font-size: 9px; font-weight: bold; letter-spacing: 1px; margin-top: 8px; padding: 4px 12px; }
        .status-paid { background: #dcfce7; border-color: #86efac; color: #166534; }
        .status-partial { background: #fef3c7; border-color: #fcd34d; color: #92400e; }
        .status-unpaid { background: #fee2e2; border-color: #fca5a5; color: #991b1b; }
        .status-overdue { background: #dc2626; border-color: #dc2626; color: #ffffff; }
        .status-void, .status-superseded { background: #f5f5f5; border-color: #d4d4d4; color: #525252; }
        .rule { border-top: 2px solid #0a0a0a; margin: 18px 0 14px; }
        .label { color: #737373; font-size: 8px; font-weight: bold; letter-spacing: .5px; text-transform: uppercase; }
        .meta td { padding: 2px 0; }
        .items { margin-top: 22px; }
        .items th { border-bottom: 1.5px solid #0a0a0a; font-size: 8px; padding: 6px 6px; text-align: left; text-transform: uppercase; }
        .items th.right { text-align: right; }
        .items td { border-bottom: 1px solid #e5e5e5; padding: 8px 6px; }
        .totals { margin-top: 10px; }
        .totals td { padding: 4px 6px; }
        .totals .grand td { border-top: 1.5px solid #0a0a0a; font-size: 13px; font-weight: bold; padding-top: 8px; }
        .totals .due td { background: #0a0a0a; color: #fff; font-size: 12px; font-weight: bold; padding: 8px 6px; }
        .section { margin-top: 26px; }
        .payments td, .payments th { border-bottom: 1px solid #e5e5e5; padding: 5px 6px; text-align: left; }
        .payments th { font-size: 8px; text-transform: uppercase; }
        .payments td.right, .payments th.right { text-align: right; }
        .footer { border-top: 1px solid #e5e5e5; color: #737373; font-size: 8px; margin-top: 30px; padding-top: 8px; text-align: center; }
        .void-mark { color: #f0f0f0; font-size: 160px; font-weight: bold; left: 0; letter-spacing: 20px; position: fixed; text-align: center; top: 300px; width: 100%; z-index: -1; }
    </style>
</head>
<body>
    @if ($voided)<div class="void-mark">{{ __('VOID') }}</div>@endif

    <table class="top">
        <tr>
            <td style="width: 60%">
                @include('pdf.partials.logo', ['shop' => $shop, 'width' => 170, 'height' => 60])
                <div class="store">{{ $shop['store_name'] }}</div>
                @if ($shop['company_name'])
                    <div class="bold">{{ $shop['company_name'] }}@if ($shop['company_reg_no']) <span class="muted" style="font-weight: normal">({{ $shop['company_reg_no'] }})</span>@endif</div>
                @endif
                @if ($shop['address'])<div class="muted">{!! nl2br(e($shop['address'])) !!}</div>@endif
                <div class="muted">
                    @if ($shop['phone']){{ __('Tel: :phone', ['phone' => $shop['phone']]) }}@endif
                    @if ($shop['phone'] && $shop['email']) &middot; @endif
                    @if ($shop['email']){{ $shop['email'] }}@endif
                </div>
                @if ($sale->tax_reg_no)<div class="muted">{{ __(':tax_name No: :tax_reg_no', ['tax_name' => $sale->tax_name, 'tax_reg_no' => $sale->tax_reg_no]) }}</div>@endif
            </td>
            <td class="right" style="width: 40%">
                <div class="title">{{ strtoupper($title) }}</div>
                @if ($replaced || ! $isQuote)<div class="status status-{{ $statusClass }}">{{ $statusLabel }}</div>@endif
                @if ($replaced)<div class="muted" style="margin-top: 4px">{{ __('Replaced by revision :version on :created_at', ['version' => $replaced->version + 1, 'created_at' => $replaced->created_at->format('d/m/Y')]) }}</div>@endif
            </td>
        </tr>
    </table>

    <div class="rule"></div>

    <table>
        <tr>
            <td style="width: 55%">
                <div class="label">{{ $isQuote ? __('Quotation for') : ($isCashSale ? __('Sold to') : ($isReceipt ? __('Received from') : __('Bill to'))) }}</div>
                <div class="bold" style="font-size: 12px">{{ $sale->customer_company ?: $sale->customer_name }}</div>
                @if ($sale->customer_company && $sale->customer_name)<div>{{ __('Attn: :customer_name', ['customer_name' => $sale->customer_name]) }}</div>@endif
                @if ($sale->customer_address)<div>{!! nl2br(e($sale->customer_address)) !!}</div>@endif
                @if ($sale->customer_phone)<div class="muted">{{ __('Tel: :customer_phone', ['customer_phone' => $sale->customer_phone]) }}</div>@endif
                @if ($sale->customer_email)<div class="muted">{{ $sale->customer_email }}</div>@endif
            </td>
            <td style="width: 45%">
                <table class="meta">
                    @if ($isQuote)
                        <tr><td class="label">{{ __('Quotation no.') }}</td><td class="right bold">{{ $number }}</td></tr>
                        @if ($replaced || $sale->version > 1)<tr><td class="label">{{ __('Revision') }}</td><td class="right bold">{{ $sale->version }}</td></tr>@endif
                        <tr><td class="label">{{ __('Date') }}</td><td class="right">{{ $date($sale->quote_date) }}</td></tr>
                        <tr><td class="label">{{ __('Valid until') }}</td><td class="right bold">{{ $date($sale->valid_until) }}</td></tr>
                        @if ($sale->created_by)<tr><td class="label">{{ __('Prepared by') }}</td><td class="right">{{ $sale->created_by }}</td></tr>@endif
                    @else
                        <tr><td class="label">{{ $isCashSale ? __('Cash sale no.') : __('Invoice no.') }}</td><td class="right bold">{{ $sale->receipt_no }}</td></tr>
                        @if ($replaced || $sale->version > 1)<tr><td class="label">{{ __('Revision') }}</td><td class="right bold">{{ $sale->version }}</td></tr>@endif
                        @if ($isReceipt)
                            <tr><td class="label">{{ $isCashSale ? __('Date') : ($sale->payments->count() > 1 ? __('Last payment') : __('Payment date')) }}</td><td class="right">{{ $date($sale->payments->last()?->payment_date ?? $sale->sale_date) }}</td></tr>
                        @else
                            <tr><td class="label">{{ __('Invoice date') }}</td><td class="right">{{ $date($sale->sale_date) }}</td></tr>
                            <tr><td class="label">{{ __('Due date') }}</td><td class="right">{{ $date($sale->due_date ?? $sale->sale_date) }}</td></tr>
                        @endif
                        @if ($sale->quotation)<tr><td class="label">{{ __('Quotation') }}</td><td class="right">{{ $sale->quotation->quote_no }}</td></tr>@endif
                        @if ($sale->cashier_name)<tr><td class="label">{{ __('Issued by') }}</td><td class="right">{{ $sale->cashier_name }}</td></tr>@endif
                        @if ($isReceipt)<tr><td class="label">{{ __('Amount received') }}</td><td class="right bold">{{ $voided ? '—' : 'RM ' . $money($sale->amount_paid) }}</td></tr>@endif
                        @unless ($replaced || $isReceipt)<tr><td class="label">{{ __('Balance due') }}</td><td class="right bold">{{ $voided ? '—' : 'RM ' . $money($sale->balance_due) }}</td></tr>@endunless
                    @endif
                </table>
            </td>
        </tr>
    </table>

    <table class="items">
        <thead>
            <tr>
                <th style="width: 5%">#</th>
                <th>{{ __('Description') }}</th>
                <th class="right" style="width: 14%">{{ __('Qty') }}</th>
                <th class="right" style="width: 16%">{{ __('Unit price (RM)') }}</th>
                <th class="right" style="width: 16%">{{ __('Amount (RM)') }}</th>
            </tr>
        </thead>
        <tbody>
            @foreach ($sale->items as $i => $item)
                <tr>
                    <td class="muted">{{ $i + 1 }}</td>
                    <td>
                        <div class="bold">{{ $item->option_label ?: trim($item->product_name.' '.$item->product_size) }}</div>
                        @if ($item->option_label && $item->product_id)<div class="muted">{{ trim($item->product_name.' '.$item->product_size) }}</div>@endif
                        @if ($item->product_sku_code)<div class="muted">SKU {{ $item->product_sku_code }}</div>@endif
                        @if ($sale->tax_name && $item->tax_rate == 0)<div class="muted">{{ __('No :tax_name', ['tax_name' => $sale->tax_name]) }}</div>@endif
                    </td>
                    <td class="right">{{ $qty($item->quantity) }}{{ $item->isWeighed() ? ' kg' : '' }}</td>
                    <td class="right">{{ $money($item->unit_price) }}</td>
                    <td class="right">{{ $money($item->line_total) }}</td>
                </tr>
            @endforeach
        </tbody>
    </table>

    <table class="totals">
        <tr>
            <td style="width: 55%"></td>
            <td>{{ __('Subtotal') }}</td>
            <td class="right">{{ $money($sale->subtotal) }}</td>
        </tr>
        @if ($sale->discount > 0)
            <tr><td></td><td>{{ __('Discount') }}</td><td class="right">-{{ $money($sale->discount) }}</td></tr>
        @endif
        @if ($sale->service_charge > 0)
            <tr><td></td><td>{{ __('Service charge :service_charge_rate', ['service_charge_rate' => \App\Support\Tax::percent($sale->service_charge_rate)]) }}</td><td class="right">{{ $money($sale->service_charge) }}</td></tr>
        @endif
        @foreach ($sale->tax_inclusive ? [] : $sale->taxRows() as $row)
            <tr><td></td><td>{{ $row['label'] }}</td><td class="right">{{ $money($row['amount']) }}</td></tr>
        @endforeach
        @if ($sale->rounding != 0)
            <tr><td></td><td>{{ __('Rounding (cash)') }}</td><td class="right">{{ $money($sale->rounding) }}</td></tr>
        @endif
        <tr class="grand"><td></td><td>{{ __('Total (RM)') }}</td><td class="right">{{ $money($sale->total) }}</td></tr>
        @foreach ($sale->tax_inclusive ? $sale->taxRows() : [] as $row)
            <tr><td></td><td class="muted">{{ $row['label'] }}</td><td class="right muted">{{ $money($row['amount']) }}</td></tr>
        @endforeach
        @unless ($isQuote || $replaced)
            <tr><td></td><td>{{ __('Amount paid') }}</td><td class="right">{{ $money($sale->amount_paid) }}</td></tr>
            <tr class="due"><td style="background: #fff"></td><td>{{ __('Balance due (RM)') }}</td><td class="right">{{ $voided ? __('VOID') : $money($sale->balance_due) }}</td></tr>
        @endunless
    </table>

    @if (! $isQuote && $sale->payments->isNotEmpty())
        <div class="section">
            <div class="label" style="margin-bottom: 4px">{{ __('Payments received') }}</div>
            <table class="payments">
                <tr><th>{{ __('Date') }}</th><th>{{ __('Method') }}</th><th>{{ __('Reference') }}</th><th class="right">{{ __('Amount (RM)') }}</th></tr>
                @foreach ($sale->payments as $payment)
                    <tr>
                        <td>{{ $date($payment->payment_date) }}</td>
                        <td>{{ __($payment->method) }}</td>
                        <td>{{ $payment->reference ?: '-' }}</td>
                        <td class="right">{{ $money($payment->amount) }}</td>
                    </tr>
                @endforeach
            </table>
        </div>
    @endif

    @if (! $isQuote && ! $isReceipt && ! $voided && ! $replaced && $sale->balance_due > 0 && $shop['bank_name'] && $shop['bank_account_no'])
        <div class="section">
            <div class="label" style="margin-bottom: 4px">{{ __('Payment by bank transfer') }}</div>
            <table class="meta" style="width: 55%">
                <tr><td class="muted" style="width: 35%">{{ __('Bank') }}</td><td class="bold">{{ $shop['bank_name'] }}</td></tr>
                <tr><td class="muted">{{ __('Account no.') }}</td><td class="bold">{{ $shop['bank_account_no'] }}</td></tr>
                <tr><td class="muted">{{ __('Account name') }}</td><td class="bold">{{ $shop['bank_account_name'] ?: ($shop['company_name'] ?: $shop['store_name']) }}</td></tr>
                <tr><td class="muted">{{ __('Reference') }}</td><td>{{ $sale->receipt_no }}</td></tr>
            </table>
        </div>
    @endif

    @if ($sale->notes)
        <div class="section">
            <div class="label">{{ __('Notes') }}</div>
            <div>{!! nl2br(e($sale->notes)) !!}</div>
        </div>
    @endif

    @if ($voided)
        <div class="section">
            <div class="label">{{ __('Voided') }}</div>
            <div>{{ __(':voided_at by :voided_by — :void_reason', ['voided_at' => $sale->voided_at?->format('d/m/Y H:i'), 'voided_by' => $sale->voided_by, 'void_reason' => $sale->void_reason]) }}</div>
        </div>
    @endif

    <div class="footer">
        {{ $shop['receipt_footer'] }}<br>
        {{ __('This is a computer-generated :title. Generated on :value.', ['title' => strtolower($title), 'value' => now()->format('d/m/Y H:i')]) }}
    </div>
</body>
</html>
