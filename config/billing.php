<?php

return [
    // Which payment gateway collects subscription bills: manual (bank transfer + proof) for now.
    'gateway' => env('BILLING_GATEWAY', 'manual'),

    'gateways' => [
        'manual' => App\Billing\ManualGateway::class,
        // 'stripe' => App\Billing\StripeGateway::class,   // see App\Billing\PaymentGateway
    ],

    'currency' => 'RM',
];
