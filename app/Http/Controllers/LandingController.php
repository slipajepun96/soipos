<?php

namespace App\Http\Controllers;

use App\Billing\PaymentGateway;
use App\Models\PlatformSetting;
use App\Support\NativeApp;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;

/** Public pages: the SoiPOS homepage (features, pricing) and the privacy (PDPA) notice. */
class LandingController extends Controller
{
    public function home(Request $request, PaymentGateway $gateway): Response|RedirectResponse
    {
        if ($request->user()) {
            return redirect()->route($request->user()->is_master_admin && ! $request->user()->company_id ? 'admin.dashboard' : 'dashboard');
        }

        if (NativeApp::is($request)) {
            return redirect()->route('login');
        }

        return Inertia::render('Public/Landing', [
            'pricing' => $this->pricing(),
            'payOnline' => $gateway->isOnline(),
            'apps' => ['apple' => PlatformSetting::get('app_store_url'), 'google' => PlatformSetting::get('google_play_url')],
            'operator' => PlatformSetting::operator(),
        ]);
    }

    public function privacy(): Response
    {
        return Inertia::render('Public/Privacy', [
            'operator' => PlatformSetting::operator(),
        ]);
    }

    private function pricing(): array
    {
        return [
            'base_price' => PlatformSetting::number('base_price'),
            'extra_store_price' => PlatformSetting::number('extra_store_price'),
            'qr_ordering_price' => PlatformSetting::number('qr_ordering_price'),
            'essential_product_limit' => (int) PlatformSetting::number('essential_product_limit'),
            'business_store_limit' => (int) PlatformSetting::number('business_store_limit'),
            'trial_days' => (int) PlatformSetting::number('trial_days'),
            'currency' => config('billing.currency'),
        ];
    }
}
