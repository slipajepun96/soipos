<?php

namespace App\Http\Controllers;

use App\Models\Setting;
use App\Support\Logo;
use Illuminate\Support\Arr;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Inertia\Inertia;

class SettingController extends Controller
{
    public function edit()
    {
        return Inertia::render('Configuration/SystemConfigurationIndex', [
            'settings' => Arr::except($settings = Setting::store(), 'logo'),
            'logo' => Logo::url($settings['logo']),
        ]);
    }

    public function update(Request $request): RedirectResponse
    {
        $validated = $request->validate([
            'store_name' => ['required', 'string', 'max:255'],
            'company_name' => ['required', 'string', 'max:255'],
            'company_reg_no' => ['nullable', 'string', 'max:100'],
            'address' => ['nullable', 'string', 'max:500'],
            'phone' => ['nullable', 'string', 'max:50'],
            'email' => ['nullable', 'email', 'max:255'],
            'receipt_footer' => ['nullable', 'string', 'max:255'],
            'bank_name' => ['nullable', 'string', 'max:100', 'required_with:bank_account_no'],
            'bank_account_no' => ['nullable', 'string', 'max:50', 'regex:/^[0-9][0-9 -]*$/', 'required_with:bank_name'],
            'bank_account_name' => ['nullable', 'string', 'max:255'],
        ], [
            'bank_name.required_with' => __('Enter the bank name for this account number.'),
            'bank_account_no.required_with' => __('Enter the account number for this bank.'),
            'bank_account_no.regex' => __('The account number may only contain digits, spaces and dashes.'),
        ]);

        Setting::setMany($validated);

        return back()->with(['type' => 'success', 'message' => __('Settings saved.')]);
    }

    /** Upload (or replace) this store's DuitNow QR picture. */
    public function uploadDuitNowQr(Request $request): RedirectResponse
    {
        $request->validate(
            ['duitnow_qr' => ['required', 'image', 'mimes:jpg,jpeg,png,webp', 'max:4096']],
            [
                'duitnow_qr.required' => __('Choose the DuitNow QR picture to upload.'),
                'duitnow_qr.image' => __('The DuitNow QR must be a picture (JPG, PNG or WebP).'),
                'duitnow_qr.mimes' => __('The DuitNow QR must be JPG, PNG or WebP.'),
                'duitnow_qr.max' => __('The DuitNow QR picture is too large (maximum 4 MB).'),
                'duitnow_qr.uploaded' => __('The DuitNow QR picture could not be uploaded. It may be too large for the server.'),
            ],
        );

        $old = Setting::store()['duitnow_qr'];
        $file = $request->file('duitnow_qr');
        $path = $file->storeAs('duitnow', Str::uuid().'.'.$file->extension(), 'public');
        Setting::setMany(['duitnow_qr' => '/storage/'.$path]);
        $this->deleteQrFile($old);

        return back()->with(['type' => 'success', 'message' => __('DuitNow QR saved. It shows at the POS when E-Wallet is selected.')]);
    }

    public function deleteDuitNowQr(): RedirectResponse
    {
        $this->deleteQrFile(Setting::store()['duitnow_qr']);
        Setting::setMany(['duitnow_qr' => null]);

        return back()->with(['type' => 'success', 'message' => __('DuitNow QR removed.')]);
    }

    private function deleteQrFile(?string $url): void
    {
        if ($url && str_starts_with($url, '/storage/duitnow/')) {
            Storage::disk('public')->delete(substr($url, strlen('/storage/')));
        }
    }
}
