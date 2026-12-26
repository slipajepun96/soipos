<!DOCTYPE html>
<html lang="{{ app()->getLocale() }}">
<head>
    <meta charset="UTF-8">
    @php
    $titles = [
        'GRN' => __('Goods Received Note'),
        'Opening Stock' => __('Opening Stock Note'),
        'SOD' => __('Stock Out Document'),
        'Sales Invoice' => __('Sales Invoice'),
        'Stock Adjustment' => __('Stock Adjustment Note'),
        'Item Disposal Note' => __('Item Disposal Note'),
    ];
    $partyLabels = [
        'GRN' => __('Supplier'),
        'Opening Stock' => __('Supplier'),
        'SOD' => __('Recipient'),
        'Sales Invoice' => __('Customer'),
        'Stock Adjustment' => __('Source'),
        'Item Disposal Note' => __('Source'),
    ];
    $docType = $stock_doc->stock_doc_type;
    $docTitle = $titles[$docType] ?? $docType;
    $partyLabel = $partyLabels[$docType] ?? __('Party');
    $isInvoice = $docType === 'Sales Invoice';
    $isAdjustment = $docType === 'Stock Adjustment';
    $hasContact = in_array($docType, ['GRN', 'Opening Stock'], true);
    $columns = 6 + ($isInvoice ? 2 : 0) + ($isAdjustment ? 1 : 0);
@endphp
    <title>{{ $docTitle }} {{ $stock_doc->stock_doc_num }}</title>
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
        @page { margin: 32px; }
        body { color: #0a0a0a; font-family: "Inter", sans-serif; font-size: 11px; }
        h1 { color: #0a0a0a; font-size: 22px; margin: 0; }
        .subtitle { color: #737373; margin-top: 4px; }
        .brand { border-collapse: collapse; margin-bottom: 14px; width: 100%; }
        .brand td { padding: 0; vertical-align: middle; }
        .brand-text { color: #525252; font-size: 8px; text-align: right; }
        .brand-name { color: #0a0a0a; font-size: 12px; font-weight: bold; }
        .header { border-top: 2px solid #0a0a0a; display: table; margin-bottom: 10px; padding-bottom: 2px; width: 100%; }
        .header h1 { display: table-cell; }
        .header h1:last-child { text-align: right; }
        .meta { margin: 2px 0; width: 100%; }
        .meta td { padding: 5px 8px 5px 0; vertical-align: top; width: 50%; }
        .label { color: #737373; font-size: 9px; font-weight: bold; text-transform: uppercase; }
        .value { font-weight: bold; margin-top: 3px; }
        .big-size-value { font-weight: bold; font-size: 15px; margin-top: 3px; }
        table.items { border-collapse: collapse; margin-top: 18px; width: 100%; }
        .items th { background: #f5f5f5; color: #262626; text-align: left; }
        .items th, .items td { border: 1px solid #e5e5e5; padding: 8px; }
        .number { text-align: right !important; }
        .total-row td { background: #fafafa; font-weight: bold; }
        .signatures { margin-top: 48px; width: 100%; }
        .signatures td { padding-right: 28px; vertical-align: bottom; width: 50%; }
        .signature-space { height: 48px; }
        .signature-line { border-top: 1px solid #0a0a0a; padding-top: 6px; }
        .remarks { margin-top: 20px; }
        .footer { color: #647067; font-size: 9px; margin-top: 28px; }
    </style>
</head>
<body>
    <table class="brand">
        <tr>
            <td>@include('pdf.partials.logo', ['shop' => $shop, 'width' => 170, 'height' => 55, 'gap' => 0])</td>
            <td class="brand-text">
                <div class="brand-name">{{ $shop['store_name'] }}</div>
                @if ($shop['company_name'])<div>{{ $shop['company_name'] }}@if ($shop['company_reg_no']) ({{ $shop['company_reg_no'] }})@endif</div>@endif
                @if ($shop['address'])<div>{!! nl2br(e($shop['address'])) !!}</div>@endif
                @if ($shop['phone'] || $shop['email'])<div>{{ collect([$shop['phone'], $shop['email']])->filter()->join(' · ') }}</div>@endif
            </td>
        </tr>
    </table>
    <div class="header">
        <h1>{{ $docTitle }}</h1>
        <h1>{{ $stock_doc->stock_doc_num }}</h1>
    </div>
    <table class="meta">
        <tr>
            <!-- <td>
                <div class="big-size-value">{{ $stock_doc->stock_doc_num }}</div>
            </td> -->
            <td>
                <div class="label">{{ __('Date') }}</div>
                <div class="value">{{ $stock_doc->stock_doc_date ? date('d/m/Y', strtotime($stock_doc->stock_doc_date)) : '-' }}</div>
            </td>
        </tr>
        <tr>
            <td>
                <div class="label">{{ $partyLabel }}</div>
                <div class="value">{{ __($stock_doc->stock_doc_supplier_name) }}</div>
                <div>{{ $stock_doc->stock_doc_supplier_rob_num }}</div>
            </td>
            @if ($hasContact)
            <td>
                <div class="label">{{ __('Contact') }}</div>
                <div>{{ $stock_doc->stock_doc_supplier_phone_num ?: '-' }}</div>
                <div>{{ $stock_doc->stock_doc_supplier_email ?: '' }}</div>
            </td>
            @endif
        </tr>
        <tr>
            @if ($hasContact)
            <td>
                <div class="label">{{ __('Address') }}</div>
                <div>{{ $stock_doc->stock_doc_supplier_address ?: '-' }}</div>
            </td>
            @endif
            @if ($stock_doc->transportation_mode)
            <td>
                <div class="label">{{ __('Transportation') }}</div>
                <div>{{ $stock_doc->transportation_mode }}</div>
            </td>
            @endif
            <!-- <td>
                <div class="label">{{ __('Status') }}</div>
                <div class="value">{{ ucfirst(__($stock_doc->verified_status ?: 'pending')) }}</div>
            </td> -->
        </tr>
    </table>

    <table class="items">
        <thead>
            <tr>
                <th>#</th>
                <th>{{ __('Product') }}</th>
                @if ($isAdjustment)<th>{{ __('Direction') }}</th>@endif
                <th class="number">{{ __('Quantity') }}</th>
                <th class="number">{{ __('Unit Cost (RM)') }}</th>
                <th class="number">{{ __('Cost (RM)') }}</th>
                @if ($isInvoice)
                <th class="number">{{ __('Price (RM)') }}</th>
                <th class="number">{{ __('Amount (RM)') }}</th>
                @endif
                <th>{{ __('Expiry Date') }}</th>
            </tr>
        </thead>
        <tbody>
            @forelse ($stocks as $index => $item)
                <tr>
                    <td>{{ $index + 1 }}</td>
                    <td>{{ $item->stock_product_name }}<br><span class="subtitle">{{ $item->stock_number_of_measure }} {{ $item->stock_product_unit }}</span></td>
                    @if ($isAdjustment)<td>{{ $item->stock_entry_type === 'in' ? __('Increase') : __('Decrease') }}</td>@endif
                    <td class="number">{{ number_format((float) $item->stock_quantity, 2) }}</td>
                    <td class="number">{{ number_format((float) $item->stock_unit_cost, 2) }}</td>
                    <td class="number">{{ number_format((float) $item->stock_total_cost, 2) }}</td>
                    @if ($isInvoice)
                    <td class="number">{{ number_format((float) $item->stock_unit_sales_price, 2) }}</td>
                    <td class="number">{{ number_format((float) $item->stock_total_sales_price, 2) }}</td>
                    @endif
                    <td>{{ $item->stock_expiry_date ? date('d/m/Y', strtotime($item->stock_expiry_date)) : '-' }}</td>
                </tr>
            @empty
                <tr>
                    <td colspan="{{ $columns }}">{{ __('No stock items recorded.') }}</td>
                </tr>
            @endforelse
        </tbody>
        <tfoot>
            <tr class="total-row">
                <td colspan="{{ $isAdjustment ? 5 : 4 }}" class="number">{{ $isAdjustment ? __('Net Cost Change') : __('Total Cost') }}</td>
                <td class="number">{{ number_format((float) $stock_doc->stock_doc_total_cost, 2) }}</td>
                @if ($isInvoice)
                <td class="number">{{ __('Invoice Total') }}</td>
                <td class="number">{{ number_format((float) $stock_doc->stock_doc_total_sales_price, 2) }}</td>
                @endif
                <td></td>
            </tr>
        </tfoot>
    </table>
    <div class="footer">{{ __('Generated on :value', ['value' => now()->format('d/m/Y H:i')]) }}</div>

    <table class="signatures">
        <tr>
            <td>
                <div class="signature-space"></div>
                <div class="signature-line">{{ __('Checked By') }}</div>
            </td>
            <td>
                <div class="signature-space"></div>
                <div class="signature-line">{{ __('Certified By') }}</div>
            </td>
        </tr>
    </table>

    @if ($stock_doc->remarks)
        <div class="remarks"><span class="label">{{ __('Remarks') }}</span><br>{{ __($stock_doc->remarks) }}</div>
    @endif
</body>
</html>
