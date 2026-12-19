<?php

namespace App\Models;

use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;

/**
 * Platform-wide settings the master admin sets: subscription prices, trial length,
 * and the payment details shown to companies paying manually.
 */
class PlatformSetting
{
    public const DEFAULTS = [
        'base_price' => '0',            // per month, includes the first store
        'extra_store_price' => '0',     // per month, for each open store after the first
        'trial_days' => '7',
        'grace_days' => '7',            // unpaid this long after the due date -> blocked
        'renewal_notice_days' => '7',   // the next month's bill is issued this many days early
        'bank_name' => null,
        'bank_account_no' => null,
        'bank_account_name' => null,
        'payment_note' => null,
        // The business running SoiPOS: shown on the homepage and in the privacy (PDPA) notice.
        'operator_name' => null,
        'operator_reg_no' => null,
        'operator_address' => null,
        'contact_email' => null,
        'contact_phone' => null,
    ];

    /** Business details for public pages. */
    public static function operator(): array
    {
        $s = self::settings();

        return [
            'name' => $s['operator_name'] ?: config('app.name', 'SoiPOS'),
            'reg_no' => $s['operator_reg_no'],
            'address' => $s['operator_address'],
            'email' => $s['contact_email'],
            'phone' => $s['contact_phone'],
        ];
    }

    private const CACHE_KEY = 'platform_settings';

    public static function settings(): array
    {
        $saved = Cache::rememberForever(self::CACHE_KEY, fn () => DB::table('platform_settings')->pluck('value', 'key')->all());

        return array_merge(self::DEFAULTS, array_intersect_key($saved, self::DEFAULTS));
    }

    public static function get(string $key): ?string
    {
        return self::settings()[$key] ?? null;
    }

    public static function number(string $key): float
    {
        return (float) (self::get($key) ?? 0);
    }

    public static function setMany(array $values): void
    {
        foreach (array_intersect_key($values, self::DEFAULTS) as $key => $value) {
            DB::table('platform_settings')->updateOrInsert(
                ['key' => $key],
                ['value' => $value === null ? null : (string) $value, 'updated_at' => now(), 'created_at' => now()],
            );
        }
        Cache::forget(self::CACHE_KEY);
    }
}
