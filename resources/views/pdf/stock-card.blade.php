<!DOCTYPE html>
<html lang="{{ app()->getLocale() }}">
<head>
    <meta charset="UTF-8">
    <title>{{ __('Stock Card :product_name', ['product_name' => $product->product_name]) }}</title>
    @php
        $qty = fn ($v) => rtrim(rtrim(number_format((float) $v, 4, '.', ','), '0'), '.');
        $date = fn ($v) => $v ? date('d/m/Y', strtotime($v)) : '-';
        $unit = $product->product_unit;
        $types = [
            'GRN' => 'GRN',
            'Opening Stock' => __('Opening'),
            'SOD' => 'SOD',
            'Sales Invoice' => __('Invoice'),
            'Stock Adjustment' => __('Adjustment'),
            'Item Disposal Note' => __('Disposal'),
        ];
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
        @page { margin: 32px; }
        body { color: #0a0a0a; font-family: "Inter", sans-serif; font-size: 10px; }
        h1 { color: #0a0a0a; font-size: 20px; margin: 0; }
        .muted { color: #737373; }
        .brand { border-collapse: collapse; margin-bottom: 14px; width: 100%; }
        .brand td { padding: 0; vertical-align: middle; }
        .brand-text { color: #525252; font-size: 8px; text-align: right; }
        .brand-name { color: #0a0a0a; font-size: 12px; font-weight: bold; }
        .header { border-top: 2px solid #0a0a0a; display: table; margin-bottom: 10px; padding-top: 6px; width: 100%; }
        .header h1 { display: table-cell; }
        .header .period { display: table-cell; text-align: right; vertical-align: bottom; }
        .meta { margin: 4px 0 8px; width: 100%; }
        .meta td { padding: 4px 8px 4px 0; vertical-align: top; }
        .label { color: #737373; font-size: 8px; font-weight: bold; text-transform: uppercase; }
        .value { font-weight: bold; margin-top: 2px; }
        .summary { border-collapse: collapse; margin: 6px 0 14px; width: 100%; }
        .summary td { border: 1px solid #e5e5e5; padding: 8px; width: 25%; }
        .summary .value { font-size: 14px; }
        table.items { border-collapse: collapse; width: 100%; }
        .items th { background: #f5f5f5; color: #262626; text-align: left; }
        .items th, .items td { border: 1px solid #e5e5e5; padding: 6px; }
        .items tbody tr { page-break-inside: avoid; }
        .number { text-align: right !important; }
        .bold { font-weight: bold; }
        .shade td { background: #fafafa; }
        .footer { color: #737373; font-size: 8px; margin-top: 16px; }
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
        <h1>{{ __('Stock Card') }}</h1>
        <div class="period muted">{{ $date($from) }} – {{ $date($to) }}</div>
    </div>

    <table class="meta">
        <tr>
            <td style="width: 50%">
                <div class="label">{{ __('Product') }}</div>
                <div class="value">{{ $product->product_name }}</div>
            </td>
            <td style="width: 25%">
                <div class="label">SKU</div>
                <div class="value">{{ $product->product_sku_code ?: '-' }}</div>
            </td>
            <td style="width: 25%">
                <div class="label">{{ __('Size') }}</div>
                <div class="value">{{ $product->product_num_of_measure }} {{ $unit }}</div>
            </td>
        </tr>
    </table>

    <table class="summary">
        <tr>
            <td>
                <div class="label">{{ __('Opening balance') }}</div>
                <div class="value">{{ $qty($card['opening']) }} {{ $unit }}</div>
            </td>
            <td>
                <div class="label">{{ __('Total in') }}</div>
                <div class="value">{{ $qty($card['total_in']) }} {{ $unit }}</div>
            </td>
            <td>
                <div class="label">{{ __('Total out') }}</div>
                <div class="value">{{ $qty($card['total_out']) }} {{ $unit }}</div>
            </td>
            <td>
                <div class="label">{{ __('Closing balance') }}</div>
                <div class="value">{{ $qty($card['closing']) }} {{ $unit }}</div>
            </td>
        </tr>
    </table>

    <table class="items">
        <thead>
            <tr>
                <th>{{ __('Date') }}</th>
                <th>{{ __('Document') }}</th>
                <th>{{ __('Type') }}</th>
                <th>{{ __('Party / Remarks') }}</th>
                <th class="number">{{ __('In') }}</th>
                <th class="number">{{ __('Out') }}</th>
                <th class="number">{{ __('Unit Cost (RM)') }}</th>
                <th class="number">{{ __('Balance') }}</th>
            </tr>
        </thead>
        <tbody>
            <tr class="shade">
                <td>{{ $date($from) }}</td>
                <td colspan="6" class="muted">{{ __('Opening balance') }}</td>
                <td class="number bold">{{ $qty($card['opening']) }}</td>
            </tr>
            @forelse ($card['movements'] as $m)
                <tr>
                    <td>{{ $date($m['date']) }}</td>
                    <td>{{ $m['doc_num'] }}</td>
                    <td>{{ $types[$m['doc_type']] ?? $m['doc_type'] }}</td>
                    <td>
                        {{ __($m['party'] ?: '-') }}
                        @if ($m['remarks'])
                            <br><span class="muted">{{ __($m['remarks']) }}</span>
                        @endif
                    </td>
                    <td class="number">{{ $m['in'] ? $qty($m['in']) : '' }}</td>
                    <td class="number">{{ $m['out'] ? $qty($m['out']) : '' }}</td>
                    <td class="number">{{ number_format($m['unit_cost'], 2) }}</td>
                    <td class="number bold">{{ $qty($m['balance']) }}</td>
                </tr>
            @empty
                <tr>
                    <td colspan="8" class="muted" style="text-align: center; padding: 16px;">{{ __('No movements in this period.') }}</td>
                </tr>
            @endforelse
        </tbody>
        <tfoot>
            <tr class="shade">
                <td colspan="4" class="bold">{{ __('Closing balance') }}</td>
                <td class="number bold">{{ $qty($card['total_in']) }}</td>
                <td class="number bold">{{ $qty($card['total_out']) }}</td>
                <td></td>
                <td class="number bold">{{ $qty($card['closing']) }}</td>
            </tr>
        </tfoot>
    </table>

    <div class="footer">{{ __('Generated on :value', ['value' => now()->format('d/m/Y H:i')]) }}</div>
</body>
</html>
