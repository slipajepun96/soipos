<?php

/**
 * The phone app's own pages have another address than the website, and read their data from it.
 * Never allow credentials here: the app sends its sign-in in a header (App\Support\AppPages), not in a cookie.
 */
return [
    'paths' => ['*'],
    'allowed_methods' => ['*'],
    'allowed_origins' => ['capacitor://localhost'], // iPhone and iPad
    'allowed_origins_patterns' => ['#^https?://localhost(:\d+)?$#'], // Android, and testing in a browser
    'allowed_headers' => ['*'],
    'exposed_headers' => ['X-Inertia', 'X-Inertia-Location', 'Content-Disposition'],
    'max_age' => 7200,
    'supports_credentials' => false,
];
