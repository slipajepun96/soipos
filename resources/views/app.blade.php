<!DOCTYPE html>
<html lang="{{ str_replace('_', '-', app()->getLocale()) }}">
    <head>
        <meta charset="utf-8">
        <meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover, interactive-widget=resizes-content">

        <!-- Installable app -->
        <link rel="manifest" href="/site.webmanifest">
        <link rel="apple-touch-icon" href="/apple-touch-icon.png">
        <link rel="icon" type="image/png" sizes="32x32" href="/favicon-32x32.png">
        <meta name="theme-color" content="#ffffff">
        <meta name="mobile-web-app-capable" content="yes">
        <meta name="apple-mobile-web-app-status-bar-style" content="default">
        <meta name="apple-mobile-web-app-title" content="{{ config('app.name') }}">

        @if (in_array($page['component'], ['Public/Landing', 'Public/Privacy']))
            @php($name = $page['component'] === 'Public/Landing' ? 'landing' : 'privacy')
            <link rel="alternate" hreflang="en" href="{{ route($name) }}">
            <link rel="alternate" hreflang="ms" href="{{ route("{$name}.ms") }}">
            <link rel="alternate" hreflang="x-default" href="{{ route($name) }}">
        @endif

        <title inertia>{{ config('app.name', 'Laravel') }}</title>

        <!-- Scripts -->
        @routes
        @viteReactRefresh
        @vite(['resources/js/app.jsx', "resources/js/Pages/{$page['component']}.jsx"])
        @inertiaHead
    </head>
    <body class="font-sans antialiased">
        @inertia
        {!! file_get_contents(resource_path('loading.html')) !!}
    </body>
</html>
