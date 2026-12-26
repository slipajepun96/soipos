<!doctype html>
<html lang="{{ app()->getLocale() }}">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <meta name="robots" content="noindex">
    <title>{{ $failed ? __('Payment not completed') : __('Payment received') }}</title>
    <style>
        body { margin: 0; min-height: 100vh; display: grid; place-items: center; font-family: Inter, system-ui, sans-serif; color: #0f172a; text-align: center; padding: 24px; box-sizing: border-box; }
        h1 { font-size: 24px; margin: 0 0 8px; }
        p { margin: 0; color: #64748b; }
    </style>
</head>
<body>
    <div>
        <h1>{{ $failed ? __('Payment not completed') : __('Payment received') }}</h1>
        <p>{{ $failed ? __('No sale was made. Go back to the POS to try again.') : __('You can close this page and go back to the POS.') }}</p>
    </div>
    {{-- Opened by the POS in its own window. --}}
    <script>setTimeout(function () { window.close(); }, {{ $failed ? 4000 : 1500 }});</script>
</body>
</html>
