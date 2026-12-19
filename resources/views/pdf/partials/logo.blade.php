{{-- The company logo, if it has one. Pass $shop, $width / $height of its box in points, and optionally $align (left, center, right). --}}
@php $logo = \App\Support\Logo::fit($shop['logo'] ?? null, $width, $height); @endphp
@if ($logo)
    <div style="text-align: {{ $align ?? 'left' }}; margin-bottom: {{ $gap ?? 6 }}pt; line-height: 0"><img src="{{ $logo['src'] }}" alt="" style="width: {{ $logo['width'] }}pt; height: {{ $logo['height'] }}pt"></div>
@endif
