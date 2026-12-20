<?php

namespace App\Providers;

use Illuminate\Cache\RateLimiting\Limit;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\RateLimiter;

use Illuminate\Support\Facades\Vite;
use Illuminate\Support\ServiceProvider;
use Illuminate\Support\Facades\URL;

class AppServiceProvider extends ServiceProvider
{
    /**
     * Register any application services.
     */
    public function register(): void
    {
        // Subscription payments: the gateway chosen in config/billing.php.
        $this->app->singleton(\App\Billing\PaymentGateway::class, function () {
            $gateway = config('billing.gateway');
            $class = config("billing.gateways.{$gateway}")
                ?? throw new \InvalidArgumentException("Unknown BILLING_GATEWAY \"{$gateway}\".");

            return $this->app->make($class);
        });
    }

    /**
     * Bootstrap any application services.
     */
    public function boot(): void
    {
        if (config('app.env') === 'production') {
            URL::forceScheme('https');
        }
        Vite::prefetch(concurrency: 3);

        // Separate counters, so staff signing in never use up a customer's form submissions.
        RateLimiter::for('google-login', fn (Request $request) => Limit::perMinute(20)->by('google|'.$request->ip()));
        RateLimiter::for('login', fn (Request $request) => Limit::perMinute(10)->by('login|'.$request->ip()));
        RateLimiter::for('sign-up', fn (Request $request) => Limit::perHour(10)->by('signup|'.$request->ip()));
        // Guessing a personal code (POS lock, manager approval).
        RateLimiter::for('scan-code', fn (Request $request) => Limit::perMinute(15)->by('scan|'.($request->user()?->getKey() ?? $request->ip())));
        // Everyone in a restaurant shares its Wi-Fi address, so mostly count per table.
        RateLimiter::for('table-order', fn (Request $request) => [
            Limit::perMinute(15)->by('table|'.$request->route('token')),
            Limit::perMinute(120)->by('table-ip|'.$request->ip()),
        ]);
        RateLimiter::for('public-form',fn (Request $request) => Limit::perMinute(10)->by('form|'.$request->route()?->getName().'|'.$request->ip()));
    }
}
