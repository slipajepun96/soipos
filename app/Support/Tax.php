<?php

namespace App\Support;

use App\Models\Company;
use App\Models\ProductCategory;
use App\Models\Sale;
use Illuminate\Support\Collection;

/**
 * Sales tax (SST) and the optional service charge of a company.
 *
 * quote() must give the same figures as resources/js/lib/tax.js: both work in whole sen.
 * Following the Customs food & beverage guide, the service charge is a percentage of the
 * price before tax, and is itself not taxed.
 */
class Tax
{
    public const DEFAULTS = [
        'enabled' => false,
        'name' => 'SST',
        'reg_no' => null,
        'rate' => 0.0,
        'inclusive' => true,
        'service_charge_enabled' => false,
        'service_charge_rate' => 10.0,
    ];

    public static function settings(?Company $company): array
    {
        return array_merge(self::DEFAULTS, $company?->tax_settings ?? []);
    }

    /** Settings of the company the request works in. */
    public static function current(): array
    {
        return self::settings(($id = CurrentCompany::id()) ? Company::find($id) : null);
    }

    /**
     * Settings to amend a sale with: the tax it was issued under, not today's.
     */
    public static function settingsOf(Sale $sale): array
    {
        $now = self::current();

        return array_merge($now, [
            'enabled' => $sale->tax_name !== null,
            'name' => $sale->tax_name ?? $now['name'],
            'reg_no' => $sale->tax_reg_no,
            'inclusive' => $sale->tax_inclusive,
        ], $sale->service_charge_rate > 0 ? ['service_charge_enabled' => true, 'service_charge_rate' => $sale->service_charge_rate] : []);
    }

    /** Rates to amend a sale with: those on the sale, and today's for products added to it. */
    public static function ratesOf(Sale $sale, Collection $products, array $settings): array
    {
        $rates = self::rates($products, $settings);
        foreach ($settings['enabled'] ? $sale->items->whereNotNull('tax_rate') : [] as $item) {
            $rates[$item->product_id] = $item->tax_rate;
        }

        return $rates;
    }

    /**
     * Tax rate of each product: its own, else its category's (or a parent category's), else the company's.
     *
     * @return array<string,float> product id => percent
     */
    public static function rates(Collection $products, ?array $settings = null): array
    {
        $settings ??= self::current();
        if (! $settings['enabled']) {
            return $products->mapWithKeys(fn ($p) => [$p->id => 0.0])->all();
        }
        $categories = ProductCategory::get(['id', 'tax_rate', 'product_categories_parent_uuid'])->keyBy('id');

        return $products->mapWithKeys(function ($product) use ($categories, $settings) {
            $rate = $product->tax_rate;
            $category = $categories->get($product->product_category_id);
            for ($level = 0; $rate === null && $category && $level < 3; $level++) {
                $rate = $category->tax_rate;
                $category = $categories->get($category->product_categories_parent_uuid);
            }

            return [$product->id => (float) ($rate ?? $settings['rate'])];
        })->all();
    }

    /** Adds `tax_percent` (the rate that applies) to products sent to the POS and invoice form. */
    public static function withRates(Collection $products, ?array $rates = null): Collection
    {
        $rates ??= self::rates($products);

        return $products->each(fn ($p) => $p->setAttribute('tax_percent', $rates[$p->id]));
    }

    /**
     * Totals of a sale.
     *
     * @param  iterable  $lines  each with `amount` (RM) and `rate` (percent)
     * @return array{subtotal:float,discount:float,service_charge:float,tax:float,total:float,tax_lines:?array}
     */
    public static function quote(iterable $lines, float $discount, bool $serviceCharge, array $settings): array
    {
        $groups = []; // rate in basis points => sen
        foreach ($lines as $line) {
            $bp = $settings['enabled'] ? (int) round($line['rate'] * 100) : 0;
            $groups[$bp] = ($groups[$bp] ?? 0) + (int) round($line['amount'] * 100);
        }
        krsort($groups);

        $subtotal = array_sum($groups);
        $discount = (int) round($discount * 100);
        $net = $subtotal - $discount;
        $inclusive = (bool) $settings['inclusive'];

        $taxLines = [];
        $tax = $before = $given = 0;
        foreach ($groups as $bp => $amount) {
            // Share the discount over the rates by amount, without losing a sen.
            $share = self::divide($discount * $before + $discount * $amount, $subtotal) - $given;
            $before += $amount;
            $given += $share;
            $amount -= $share;

            $groupTax = self::divide($amount * $bp, $inclusive ? 10000 + $bp : 10000);
            $tax += $groupTax;
            $taxLines[] = ['rate' => $bp / 100, 'taxable' => ($inclusive ? $amount - $groupTax : $amount) / 100, 'tax' => $groupTax / 100];
        }

        $beforeTax = $inclusive ? $net - $tax : $net;
        $charge = $serviceCharge && $settings['service_charge_enabled']
            ? self::divide($beforeTax * (int) round($settings['service_charge_rate'] * 100), 10000) : 0;

        return [
            'subtotal' => $subtotal / 100,
            'discount' => $discount / 100,
            'service_charge' => $charge / 100,
            'tax' => $tax / 100,
            'total' => ($beforeTax + $tax + $charge) / 100,
            'tax_lines' => $settings['enabled'] ? $taxLines : null,
        ];
    }

    /** What to add to a total paid in cash so it ends in 0 or 5 sen: -0.02 to 0.02. */
    public static function cashRounding(float $total): float
    {
        $sen = (int) round($total * 100);

        return (self::divide($sen, 5) * 5 - $sen) / 100;
    }

    /** Whole-number division, rounding halves up. */
    private static function divide(int $number, int $by): int
    {
        return $by === 0 ? 0 : intdiv(2 * $number + $by, 2 * $by);
    }

    /** "6%" or "6.5%" */
    public static function percent(float $rate): string
    {
        return rtrim(rtrim(number_format($rate, 2, '.', ''), '0'), '.').'%';
    }
}
