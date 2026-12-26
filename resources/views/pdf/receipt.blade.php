<!DOCTYPE html>
<html lang="{{ app()->getLocale() }}">
<head>
    <meta charset="UTF-8">
    <title>{{ $sale->document_type === 'invoice' ? __('Receipt') : __('Cash Sale') }} {{ $sale->receipt_no }}</title>
    @php
        $money = fn ($v) => number_format((float) $v, 2);
        $qty = fn ($v) => rtrim(rtrim(number_format((float) $v, 4, '.', ''), '0'), '.');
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
        @page { margin: {{ match ($paper ?? null) { 80 => '10px 4.2mm', 58 => '10px 5.2mm', default => '10px 12px' } }}; }
        body { color: #000; font-family: "Inter", sans-serif; font-size: 8px; line-height: 1.35; margin: 0; }
        .center { text-align: center; }
        .right { text-align: right; }
        .bold { font-weight: bold; }
        .shop { font-size: 11px; font-weight: bold; }
        .muted { color: #444; }
        .rule { border-top: 1px dashed #000; margin: 6px 0; }
        table { border-collapse: collapse; width: 100%; }
        td { padding: 1px 0; vertical-align: top; }
        .item-name { padding-top: 3px; }
        .total td { font-size: 11px; font-weight: bold; padding-top: 3px; }
        .void { border: 1.5px solid #000; font-size: 12px; font-weight: bold; margin: 6px 0; padding: 3px; text-align: center; }
        @if ($paper ?? null)
            /* Straight on a receipt printer: large enough for thermal paper. */
            body { font-size: 10px; line-height: 1.2; }
            .shop, .total td { font-size: 14px; }
            .muted { color: #000; }
        @endif
    </style>
</head>
<body>
    @include('pdf.partials.logo', ['shop' => $shop, 'width' => \App\Support\Logo::RECEIPT_WIDTH, 'height' => \App\Support\Logo::RECEIPT_HEIGHT, 'align' => 'center'])
    <div class="center">
        <div class="shop">{{ $shop['store_name'] }}</div>
        @if ($shop['company_name'])<div>{{ $shop['company_name'] }}@if ($shop['company_reg_no']) <span class="muted">({{ $shop['company_reg_no'] }})</span>@endif</div>@endif
        @if ($shop['address'])<div class="muted">{!! nl2br(e($shop['address'])) !!}</div>@endif
        @if ($shop['phone'])<div class="muted">{{ __('Tel: :phone', ['phone' => $shop['phone']]) }}</div>@endif
        @if ($shop['email'])<div class="muted">{{ $shop['email'] }}</div>@endif
        @if ($sale->tax_reg_no)<div class="muted">{{ __(':tax_name No: :tax_reg_no', ['tax_name' => $sale->tax_name, 'tax_reg_no' => $sale->tax_reg_no]) }}</div>@endif
    </div>

    @if ($sale->status === 'voided')
        <div class="void">{{ __('VOIDED') }}</div>
    @endif

    <div class="rule"></div>
    <table>
        <tr><td>{{ $sale->document_type === 'invoice' ? __('Invoice') : __('Cash sale') }}{{ $sale->version > 1 ? ' (rev. '.$sale->version.')' : '' }}</td><td class="right bold">{{ $sale->receipt_no }}</td></tr>
        <tr><td>{{ __('Date') }}</td><td class="right">{{ $sale->created_at->format('d/m/Y H:i') }}</td></tr>
        <tr><td>{{ __('Cashier') }}</td><td class="right">{{ $sale->cashier_name ?: '-' }}</td></tr>
        <tr><td>{{ __('Customer') }}</td><td class="right">{{ __($sale->customer_name ?: 'Walk-in customer') }}</td></tr>
    </table>
    <div class="rule"></div>

    <table>
        @foreach ($sale->items as $item)
            <tr><td colspan="2" class="item-name bold">{{ $item->option_label ?: trim($item->product_name.' '.$item->product_size) }}</td></tr>
            @if ($item->option_label && $item->product_id)
                <tr><td colspan="2" class="muted">{{ trim($item->product_name.' '.$item->product_size) }}</td></tr>
            @endif
            <tr>
                <td class="muted">
                    @if ($item->packs)
                        {{ $qty($item->packs) }} x {{ $money($item->unit_price) }}
                    @else
                        @if ($item->isWeighed())
                            {{ $qty($item->quantity) }} kg x {{ $money($item->unit_price) }}/kg
                        @else
                            {{ $qty($item->quantity) }} x {{ $money($item->unit_price) }}
                        @endif
                    @endif
                    @if ($sale->tax_name && $item->tax_rate == 0) &middot; {{ __('No :tax_name', ['tax_name' => $sale->tax_name]) }}@endif
                </td>
                <td class="right">{{ $money($item->line_total) }}</td>
            </tr>
        @endforeach
    </table>
    <div class="rule"></div>

    <table>
        <tr><td>{{ __('Subtotal') }}</td><td class="right">{{ $money($sale->subtotal) }}</td></tr>
        @if ($sale->discount > 0)
            <tr><td>{{ __('Discount') }}</td><td class="right">-{{ $money($sale->discount) }}</td></tr>
        @endif
        @if ($sale->service_charge > 0)
            <tr><td>{{ __('Service charge :service_charge_rate', ['service_charge_rate' => \App\Support\Tax::percent($sale->service_charge_rate)]) }}</td><td class="right">{{ $money($sale->service_charge) }}</td></tr>
        @endif
        @foreach ($sale->tax_inclusive ? [] : $sale->taxRows() as $row)
            <tr><td>{{ $row['label'] }}</td><td class="right">{{ $money($row['amount']) }}</td></tr>
        @endforeach
        @if ($sale->rounding != 0)
            <tr><td>{{ __('Rounding (cash)') }}</td><td class="right">{{ $money($sale->rounding) }}</td></tr>
        @endif
        <tr class="total"><td>{{ __('TOTAL (RM)') }}</td><td class="right">{{ $money($sale->total) }}</td></tr>
        @foreach ($sale->tax_inclusive ? $sale->taxRows() : [] as $row)
            <tr><td class="muted">{{ $row['label'] }}</td><td class="right muted">{{ $money($row['amount']) }}</td></tr>
        @endforeach
    </table>
    <div class="rule"></div>

    <table>
        @if ($sale->payment_method === 'Cash' && $sale->amount_tendered !== null && $sale->payments->count() === 1)
            <tr><td>{{ __('Cash') }}</td><td class="right">{{ $money($sale->amount_tendered) }}</td></tr>
            @if ($sale->change_due > 0)
                <tr><td>{{ __('Change') }}</td><td class="right">{{ $money($sale->change_due) }}</td></tr>
            @endif
        @else
            @foreach ($sale->payments as $payment)
                <tr>
                    <td>{{ __($payment->method) }} <span class="muted">{{ $payment->payment_date->format('d/m') }}</span></td>
                    <td class="right">{{ $money($payment->amount) }}</td>
                </tr>
            @endforeach
            @if ($sale->payments->isEmpty())
                <tr><td>{{ __('Paid') }}</td><td class="right">0.00</td></tr>
            @endif
        @endif
        @if ($sale->payment_reference)
            <tr><td>{{ __('Ref') }}</td><td class="right">{{ $sale->payment_reference }}</td></tr>
        @endif
        @if ($sale->balance_due > 0)
            <tr class="total"><td>{{ __('BALANCE DUE') }}</td><td class="right">{{ $money($sale->balance_due) }}</td></tr>
            @if ($sale->due_date)<tr><td>{{ __('Due by') }}</td><td class="right">{{ $sale->due_date->format('d/m/Y') }}</td></tr>@endif
        @endif
        <tr><td>{{ __('Items') }}</td><td class="right">{{ $qty($sale->items->sum(fn ($i) => $i->isWeighed() ? 1 : $i->quantity)) }}</td></tr>
    </table>

    @if ($sale->status === 'voided')
        <div class="rule"></div>
        <div>{{ __('Voided :voided_at by :voided_by', ['voided_at' => $sale->voided_at?->format('d/m/Y H:i'), 'voided_by' => $sale->voided_by]) }}</div>
        <div>{{ __('Reason: :void_reason', ['void_reason' => $sale->void_reason]) }}</div>
    @endif

    @if ($sale->notes)
        <div class="rule"></div>
        <div>{{ $sale->notes }}</div>
    @endif

    <div class="rule"></div>
    <div class="center">{{ $shop['receipt_footer'] }}</div>
    @include('pdf.partials.barcode', ['number' => $sale->receipt_no, 'max' => ($paper ?? null) === 58 ? 47 : null])
    <div class="center muted" style="margin-top: 4px">soipos 2026</div>
</body>
</html>
