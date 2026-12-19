{{-- Receipt number as a scannable barcode. Takes \App\Support\Barcode::PRINT_HEIGHT points of paper. --}}
@php $barcode = \App\Support\Barcode::code128($number); @endphp
<div style="margin-top: 8px; text-align: center">
    <img src="{{ $barcode['src'] }}" alt="{{ $number }}" style="width: {{ $barcode['width'] }}mm; height: {{ $barcode['height'] }}mm">
    <div>{{ $number }}</div>
</div>
