<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\Store;
use App\Services\BillingService;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class AdminStoreController extends Controller
{
    public function update(Request $request, Store $store): RedirectResponse
    {
        $data = $this->validated($request, $store);
        $wasOpen = $store->is_active;
        $store->update([
            'name' => $data['name'],
            'code' => ($data['code'] ?? null) ?: Store::makeCode($data['name'], $store->id),
            'short_code' => $data['short_code'],
            'is_active' => $request->boolean('is_active', $store->is_active),
        ]);

        if ($wasOpen !== $store->is_active && $store->company) {
            app(BillingService::class)->refreshUpcomingRenewal($store->company); // no prorated charge when the admin reopens it
        }

        return back()->with(['type' => 'success', 'message' => $store->is_active
            ? __('Store ":name" saved.', ['name' => $store->name])
            : __('Store ":name" is closed. Its users can no longer log in to it.', ['name' => $store->name])]);
    }

    /** Master admin jumps into a store (POS, products, sales...) without logging out. */
    public function enter(Request $request, Store $store): RedirectResponse
    {
        if (! $store->is_active) {
            return back()->with(['type' => 'error', 'message' => __('":name" is closed. Open it first.', ['name' => $store->name])]);
        }
        $request->session()->put('store_id', $store->id);

        return redirect()->route('dashboard')->with(['type' => 'success', 'message' => __('You are now working in :name.', ['name' => $store->name])]);
    }

    private function validated(Request $request, ?Store $store = null): array
    {
        $request->merge(['short_code' => strtoupper(trim((string) $request->input('short_code')))]);

        return $request->validate([
            'name' => ['required', 'string', 'max:255'],
            'short_code' => ['required', 'string', 'regex:'.Store::SHORT_CODE_PATTERN, Rule::unique('stores', 'short_code')->ignore($store?->id)],
            'code' => ['nullable', 'string', 'max:60', 'regex:/^[a-z0-9]+(?:-[a-z0-9]+)*$/', Rule::unique('stores', 'code')->ignore($store?->id)],
            'is_active' => ['sometimes', 'boolean'],
        ], [
            'code.regex' => __('Store code may only use small letters, numbers and dashes (e.g. kedai-kuantan).'),
            'code.unique' => __('Another store already uses this code.'),
            'short_code.required' => __('Enter a short code for document numbers (e.g. KTN).'),
            'short_code.regex' => __('Short code must be 2–6 capital letters or numbers, starting with a letter (e.g. KTN).'),
            'short_code.unique' => __('Another store already uses this short code.'),
        ]);
    }
}
