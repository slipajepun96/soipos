<?php

use Illuminate\Foundation\Inspiring;
use Illuminate\Support\Facades\Artisan;

Artisan::command('inspire', function () {
    $this->comment(Inspiring::quote());
})->purpose('Display an inspiring quote');

// First master admin (or promote an existing user): php artisan soipos:master-admin you@gmail.com
// They then sign in at /admin/login with that Google account.
Artisan::command('soipos:master-admin {email?}', function (?string $email = null) {
    $email = strtolower(trim($email ?: $this->ask('Google account email')));
    if (! filter_var($email, FILTER_VALIDATE_EMAIL)) {
        $this->error('That is not a valid email address.');

        return 1;
    }

    $user = \App\Models\User::whereRaw('LOWER(email) = ?', [$email])->first()
        ?? \App\Models\User::create(['name' => $this->ask('Name', \Illuminate\Support\Str::before($email, '@')), 'email' => $email, 'is_active' => true]);

    $user->forceFill(['is_master_admin' => true, 'is_active' => true])->save();
    $this->info("{$user->email} is a master admin. Sign in with Google at ".route('admin.login'));

    return 0;
})->purpose('Approve a Google account as master admin');

// On the server: php artisan deploy. The script runs on its own, as it replaces the code this command runs from.
// If the app is too broken to start artisan, run .\deploy.ps1 itself.
Artisan::command('deploy', function () {
    if (PHP_OS_FAMILY !== 'Windows') {
        $this->error('This updates the live site, so it only runs on the Windows server. Here: commit and push, then run it there.');

        return 1;
    }
    passthru('powershell -NoProfile -ExecutionPolicy Bypass -File '.escapeshellarg(base_path('deploy.ps1')), $code);
    $code === 0 ? $this->info('Deployed.') : $this->error('Deploy failed. The reason is above.');

    return $code;
})->purpose('Update the live site: pull, install, build, migrate, cache');

// Subscriptions: issue next month's bills a few days before the trial / paid month ends.
Artisan::command('billing:run', function (\App\Services\BillingService $billing, \App\Billing\PaymentGateway $gateway) {
    $this->info($billing->issueDueRenewals().' renewal bill(s) issued.');
    $this->info($billing->chargeSavedCards($gateway).' bill(s) paid with a saved card.');
})->purpose('Issue subscription renewal bills, and pay due bills with saved cards');

\Illuminate\Support\Facades\Schedule::command('billing:run')->dailyAt('01:00');

// DuitNow QR payments whose POS was closed before CHIP confirmed them.
Artisan::command('chip:check', function (\App\Chip\ChipService $chip) {
    $this->info($chip->checkOpen().' payment(s) checked.');
})->purpose('Ask CHIP about payments that are still open');

\Illuminate\Support\Facades\Schedule::command('chip:check')->everyFiveMinutes()->withoutOverlapping();
