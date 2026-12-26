{{--
    Shown while the website is down for an update (php artisan down, see deploy.ps1).
    Everything is in this one file on purpose: the scripts, styles and database may be unavailable then.
--}}
@php
    $title = 'We\'ll be right back';
    $message = 'SoiPOS is being updated. This usually takes a few minutes.';
    $note = 'This page opens again by itself when the update is done.';
    $button = 'Try again';
@endphp
<!DOCTYPE html>
<html lang="en">
    <head>
        <meta charset="utf-8">
        <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
        <meta name="robots" content="noindex">
        <meta name="theme-color" content="#ffffff">
        <title>{{ $title }} - SoiPOS</title>
        <style>
            * { box-sizing: border-box; margin: 0; }
            body { display: flex; min-height: 100vh; min-height: 100dvh; flex-direction: column; align-items: center; justify-content: center; padding: 24px; background: #fff; color: #0a0a0a; font: 16px/1.5 "Inter Variable", Inter, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; text-align: center; }
            svg { width: 148px; height: auto; fill: #096f86; }
            .bar { position: relative; overflow: hidden; width: 96px; height: 3px; margin: 20px 0 40px; border-radius: 3px; background: #e3eff2; }
            .bar::after { content: ""; position: absolute; inset: 0; width: 40%; border-radius: 3px; background: #096f86; animation: bar 1.1s ease-in-out infinite; }
            h1 { font-size: 24px; font-weight: 600; line-height: 1.25; letter-spacing: -.02em; }
            p { max-width: 380px; margin-top: 8px; color: #5f6b6e; }
            .note { font-size: 14px; }
            button { height: 44px; margin-top: 28px; padding: 0 24px; border: 0; border-radius: 8px; background: #096f86; color: #fff; font: inherit; font-size: 15px; font-weight: 500; cursor: pointer; }
            button:hover { background: #085f73; }
            button:focus-visible { outline: 2px solid #096f86; outline-offset: 2px; }
            @keyframes bar { from { transform: translateX(-100%); } to { transform: translateX(250%); } }
            @media (prefers-reduced-motion: reduce) { .bar::after { width: 100%; animation: none; } }
        </style>
    </head>
    <body>
        <svg viewBox="3.5 -77.4 345.2 78.4" role="img" aria-label="SoiPOS"><path d="M33.7 1Q24.7 1 17.9 -1.8Q11.2 -4.5 7.4 -10.1Q3.7 -15.6 3.5 -24L20.1 -24Q20.3 -20.5 22 -18.1Q23.7 -15.7 26.6 -14.5Q29.6 -13.3 33.5 -13.3Q37.1 -13.3 39.7 -14.3Q42.3 -15.3 43.7 -17Q45.1 -18.8 45.1 -21.1Q45.1 -23.2 43.8 -24.7Q42.5 -26.2 39.9 -27.3Q37.3 -28.4 33.3 -29.3L25.6 -31.1Q16.2 -33.3 10.8 -38.1Q5.4 -43 5.4 -51.2Q5.4 -58 9.1 -63Q12.7 -68.1 19.1 -70.9Q25.5 -73.7 33.7 -73.7Q42.2 -73.7 48.4 -70.9Q54.6 -68 58 -62.9Q61.4 -57.8 61.5 -51.1L45 -51.1Q44.6 -55 41.7 -57.2Q38.9 -59.4 33.7 -59.4Q30.3 -59.4 27.9 -58.5Q25.6 -57.6 24.4 -56Q23.2 -54.4 23.2 -52.4Q23.2 -50.1 24.6 -48.6Q25.9 -47.1 28.3 -46Q30.8 -45 34 -44.3L40.3 -42.8Q45.6 -41.7 49.7 -39.8Q53.8 -37.8 56.7 -35.2Q59.5 -32.5 61 -29Q62.5 -25.4 62.5 -21.1Q62.5 -14.2 59.1 -9.3Q55.6 -4.3 49.2 -1.7Q42.8 1 33.7 1ZM94.5 1Q85.9 1 79.8 -2.5Q73.6 -6.1 70.3 -12.4Q67 -18.7 67 -27.1Q67 -35.5 70.3 -41.9Q73.6 -48.2 79.8 -51.7Q85.9 -55.3 94.5 -55.3Q103 -55.3 109.2 -51.7Q115.3 -48.2 118.6 -41.9Q121.9 -35.5 121.9 -27.1Q121.9 -18.7 118.6 -12.4Q115.3 -6.1 109.2 -2.5Q103 1 94.5 1ZM94.5 -12Q97.7 -12 100 -13.9Q102.2 -15.8 103.4 -19.2Q104.5 -22.7 104.5 -27.2Q104.5 -31.7 103.4 -35.1Q102.2 -38.5 100 -40.4Q97.7 -42.2 94.5 -42.2Q91.2 -42.2 89 -40.4Q86.7 -38.5 85.6 -35.1Q84.4 -31.7 84.4 -27.2Q84.4 -22.7 85.6 -19.2Q86.7 -15.8 89 -13.9Q91.2 -12 94.5 -12ZM128.5 0L128.5 -54.6L145.6 -54.6L145.6 0ZM137 -61Q133.4 -61 130.8 -63.4Q128.3 -65.8 128.3 -69.2Q128.3 -72.6 130.8 -75Q133.4 -77.4 137 -77.4Q140.7 -77.4 143.3 -75Q145.9 -72.7 145.9 -69.2Q145.9 -65.8 143.3 -63.4Q140.7 -61 137 -61ZM154.4 0L154.4 -72.8L184.2 -72.8Q192.4 -72.8 198.4 -69.6Q204.3 -66.4 207.5 -60.7Q210.7 -55.1 210.7 -47.6Q210.7 -40.1 207.4 -34.5Q204.2 -29 198.1 -25.8Q192.1 -22.7 183.7 -22.7L165.3 -22.7L165.3 -36.3L180.6 -36.3Q184.6 -36.3 187.4 -37.7Q190.1 -39.2 191.5 -41.7Q192.8 -44.2 192.8 -47.6Q192.8 -51 191.5 -53.5Q190.1 -56.1 187.3 -57.4Q184.6 -58.8 180.5 -58.8L171.7 -58.8L171.7 0ZM250.1 1Q240.3 1 232.5 -3.4Q224.6 -7.7 220 -16.1Q215.4 -24.4 215.4 -36.3Q215.4 -48.3 220 -56.7Q224.6 -65 232.5 -69.4Q240.3 -73.7 250.1 -73.7Q259.9 -73.7 267.7 -69.4Q275.5 -65 280.1 -56.7Q284.7 -48.3 284.7 -36.3Q284.7 -24.4 280.1 -16Q275.5 -7.7 267.7 -3.3Q259.9 1 250.1 1ZM250.1 -14.2Q255.4 -14.2 259.2 -16.7Q263 -19.2 265 -24.2Q267.1 -29.2 267.1 -36.3Q267.1 -43.6 265 -48.5Q263 -53.5 259.2 -56.1Q255.4 -58.6 250.1 -58.6Q244.8 -58.6 241 -56Q237.2 -53.5 235.1 -48.5Q233.1 -43.6 233.1 -36.3Q233.1 -29.2 235.1 -24.2Q237.2 -19.3 241 -16.7Q244.8 -14.2 250.1 -14.2ZM320 1Q310.9 1 304.2 -1.8Q297.4 -4.5 293.7 -10.1Q289.9 -15.6 289.7 -24L306.3 -24Q306.5 -20.5 308.2 -18.1Q309.9 -15.7 312.9 -14.5Q315.8 -13.3 319.8 -13.3Q323.3 -13.3 325.9 -14.3Q328.5 -15.3 329.9 -17Q331.3 -18.8 331.3 -21.1Q331.3 -23.2 330 -24.7Q328.7 -26.2 326.1 -27.3Q323.5 -28.4 319.5 -29.3L311.8 -31.1Q302.4 -33.3 297 -38.1Q291.7 -43 291.7 -51.2Q291.7 -58 295.3 -63Q299 -68.1 305.3 -70.9Q311.7 -73.7 320 -73.7Q328.4 -73.7 334.6 -70.9Q340.8 -68 344.2 -62.9Q347.7 -57.8 347.8 -51.1L331.2 -51.1Q330.9 -55 328 -57.2Q325.1 -59.4 319.9 -59.4Q316.5 -59.4 314.2 -58.5Q311.8 -57.6 310.6 -56Q309.5 -54.4 309.5 -52.4Q309.5 -50.1 310.8 -48.6Q312.1 -47.1 314.6 -46Q317 -45 320.2 -44.3L326.5 -42.8Q331.8 -41.7 335.9 -39.8Q340 -37.8 342.9 -35.2Q345.8 -32.5 347.2 -29Q348.7 -25.4 348.7 -21.1Q348.7 -14.2 345.3 -9.3Q341.8 -4.3 335.4 -1.7Q329 1 320 1Z"/></svg>
        <div class="bar" aria-hidden="true"></div>
        <main>
            <h1>{{ $title }}</h1>
            <p>{{ $message }}</p>
            <p class="note">{{ $note }}</p>
            <button type="button" onclick="openAgain()">{{ $button }}</button>
        </main>
        <script>
            // Written once when the update starts, so the browser picks the language.
            if ((navigator.languages || [navigator.language]).find(function (l) { return /^(ms|en)/i.test(l); })?.toLowerCase().startsWith('ms')) {
                document.documentElement.lang = 'ms';
                document.title = 'Kami akan kembali sebentar lagi - SoiPOS';
                document.querySelector('h1').textContent = 'Kami akan kembali sebentar lagi';
                document.querySelector('main p').textContent = 'SoiPOS sedang dikemas kini. Biasanya mengambil masa beberapa minit.';
                document.querySelector('.note').textContent = 'Halaman ini dibuka semula sendiri apabila kemas kini selesai.';
                document.querySelector('button').textContent = 'Cuba lagi';
            }

            // Opens the same address again, without sending a form a second time.
            function openAgain() { window.location.replace(window.location.href.split('#')[0]); }
            setInterval(function () {
                fetch(window.location.href, { method: 'HEAD', cache: 'no-store' })
                    .then(function (response) { if (response.status < 500) openAgain(); })
                    .catch(function () { /* still offline */ });
            }, 15000);
        </script>
    </body>
</html>
