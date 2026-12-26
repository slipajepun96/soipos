<?php

return [
    // How subscription bills are paid: manual (bank transfer + slip), or stripe (that, and online).
    'gateway' => env('BILLING_GATEWAY', 'manual'),

    'gateways' => [
        'manual' => App\Billing\ManualGateway::class,
        'stripe' => App\Billing\StripeGateway::class,
    ],

    'stripe' => [
        'secret' => env('STRIPE_SECRET'),
        'webhook_secret' => env('STRIPE_WEBHOOK_SECRET'),
    ],

    'currency' => 'RM',
];
