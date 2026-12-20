<!doctype html>
<html>
<head>
    <meta charset="utf-8">
    <style>
        /* A5: 148 x 210 mm. Blue teal as in the app. */
        @page { margin: 0; }
        body { margin: 0; font-family: 'DejaVu Sans', sans-serif; color: #0f172a; text-align: center; }
        .page { position: relative; width: 148mm; height: 209mm; overflow: hidden; }
        .page + .page { page-break-before: always; }
        .top { background: #096f86; color: #fff; height: 62mm; }
        .label { padding-top: 9mm; font-size: 15pt; letter-spacing: 1pt; }
        .number { font-weight: bold; line-height: 1; margin-top: 2mm; }
        .qr { margin: 8mm auto 0; width: 74mm; height: 74mm; padding: 9mm; border: 1mm solid #096f86; border-radius: 5mm; }
        .qr img { width: 74mm; height: 74mm; }
        .scan { margin-top: 4mm; font-size: 19pt; font-weight: bold; color: #096f86; }
        .how { margin-top: 1.5mm; font-size: 9.5pt; color: #475569; }
        .foot { position: absolute; left: 0; right: 0; bottom: 0; background: #096f86; color: #fff; height: 16mm; font-size: 11pt; font-weight: bold; }
        .shop { padding-top: 3mm; line-height: 1; }
    </style>
</head>
<body>
@foreach ($pages as $page)
    @php($length = mb_strlen($page['name']))
    <div class="page">
        <div class="top">
            <div class="label">TABLE / MEJA</div>
            <div class="number" style="font-size: {{ $length <= 3 ? 84 : ($length <= 6 ? 56 : ($length <= 12 ? 34 : 22)) }}pt">{{ $page['name'] }}</div>
        </div>
        <div class="qr"><img src="{{ $page['qr'] }}" alt=""></div>
        <div class="scan">Scan to order</div>
        <div class="how">Imbas untuk pesan. Scan again to add more or see your bill.</div>
        <div class="foot"><div class="shop">{{ Str::limit($shop, 45) }}</div></div>
    </div>
@endforeach
</body>
</html>
