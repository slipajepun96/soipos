<?php

namespace App\Http\Controllers;

use App\Models\Sale;
use App\Models\Store;
use App\Support\CurrentCompany;
use App\Support\Tax;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Collection;
use Inertia\Inertia;
use Inertia\Response;
use Symfony\Component\HttpFoundation\StreamedResponse;

/**
 * Tax collected per month and store. Owners see every store of the company, managers the
 * stores they are assigned to. Voided sales are left out.
 */
class TaxReportController extends Controller
{
    public function index(Request $request): Response
    {
        $filters = $this->filters($request);
        $stores = $this->stores($request);
        $rows = $this->rows($filters, $stores);

        return Inertia::render('Sales/TaxReport', [
            'filters' => $filters,
            'stores' => $stores->map->only(['id', 'name'])->values(),
            'rows' => $rows,
            'summary' => $this->add($rows),
            'tax' => Tax::current(),
        ]);
    }

    public function csv(Request $request): StreamedResponse
    {
        $filters = $this->filters($request);
        $rows = $this->rows($filters, $this->stores($request));
        // A store name starting like a formula must stay text in Excel.
        $text = fn (string $v) => preg_match('/^[=+\-@\t\r]/', $v) ? "'".$v : $v;
        $money = fn (float $v) => number_format($v, 2, '.', '');

        return response()->streamDownload(function () use ($rows, $text, $money) {
            $out = fopen('php://output', 'w');
            fwrite($out, "\xEF\xBB\xBF"); // so Excel reads it as UTF-8
            $put = fn (array $cells) => fputcsv($out, $cells, ',', '"', '');
            $put([__('Month'), __('Store'), __('Type'), __('Rate (%)'), __('Amount before tax (RM)'), __('Tax (RM)')]);
            foreach ($rows as $row) {
                $lead = [$row['month'], $text($row['store_name'])];
                foreach ($row['rates'] as $rate) {
                    $put([...$lead, __('Taxed sales'), $rate['rate'], $money($rate['taxable']), $money($rate['tax'])]);
                }
                if ($row['untaxed'] > 0) {
                    $put([...$lead, __('Sales without tax'), 0, $money($row['untaxed']), '0.00']);
                }
                if ($row['service_charge'] > 0) {
                    $put([...$lead, __('Service charge (not taxed)'), 0, $money($row['service_charge']), '0.00']);
                }
                if ($row['rounding'] != 0) {
                    $put([...$lead, __('Cash rounding (5 sen)'), 0, $money($row['rounding']), '0.00']);
                }
            }
            fclose($out);
        }, __('Tax report :from to :to.csv', ['from' => $filters['from'], 'to' => $filters['to']]), ['Content-Type' => 'text/csv; charset=UTF-8']);
    }

    /** @return array{from:string,to:string,store:?string} months as YYYY-MM */
    private function filters(Request $request): array
    {
        $data = $request->validate([
            'from' => ['nullable', 'date_format:Y-m'],
            'to' => ['nullable', 'date_format:Y-m'],
            'store' => ['nullable', 'string'],
        ]);
        $from = $data['from'] ?? now()->format('Y-m');
        $to = $data['to'] ?? $from;

        return ['from' => min($from, $to), 'to' => max($from, $to), 'store' => $data['store'] ?? null];
    }

    private function stores(Request $request): Collection
    {
        $user = $request->user();
        if ($user->isOwner() || $user->is_master_admin) {
            return Store::where('company_id', CurrentCompany::id())->orderBy('name')->get(['id', 'name']); // closed ones too
        }

        return $user->availableStores()->where('company_id', CurrentCompany::id())->values();
    }

    private function rows(array $filters, Collection $stores): Collection
    {
        $names = $stores->pluck('name', 'id');
        $ids = $filters['store'] ? $names->keys()->intersect([$filters['store']]) : $names->keys();
        $rows = [];

        $sales = Sale::withoutGlobalScope('store')->whereIn('store_id', $ids)->where('status', 'completed')
            ->whereBetween('sale_date', [
                Carbon::createFromFormat('!Y-m', $filters['from'])->toDateString(),
                Carbon::createFromFormat('!Y-m', $filters['to'])->endOfMonth()->toDateString(),
            ])
            ->select(['id', 'store_id', 'sale_date', 'total', 'service_charge', 'tax_total', 'tax_lines', 'rounding'])->cursor();

        foreach ($sales as $sale) {
            $month = $sale->sale_date->format('Y-m');
            $row = &$rows["{$month} {$sale->store_id}"];
            $row ??= ['month' => $month, 'store_id' => $sale->store_id, 'store_name' => $names[$sale->store_id],
                'count' => 0, 'rates' => [], 'untaxed' => 0.0, 'service_charge' => 0.0, 'rounding' => 0.0, 'tax' => 0.0, 'total' => 0.0];
            $row['count']++;
            $row['service_charge'] += $sale->service_charge;
            $row['rounding'] += $sale->rounding;
            $row['tax'] += $sale->tax_total;
            $row['total'] += $sale->total;
            // Sales made while tax was off have no tax lines: all of it is without tax.
            foreach ($sale->tax_lines ?? [['rate' => 0, 'taxable' => $sale->total - $sale->service_charge - $sale->rounding, 'tax' => 0]] as $line) {
                if ($line['rate'] > 0) {
                    $rate = &$row['rates'][(string) $line['rate']];
                    $rate ??= ['rate' => $line['rate'], 'taxable' => 0.0, 'tax' => 0.0];
                    $rate['taxable'] += $line['taxable'];
                    $rate['tax'] += $line['tax'];
                    unset($rate);
                } else {
                    $row['untaxed'] += $line['taxable'];
                }
            }
            unset($row);
        }

        return collect($rows)->map(fn ($row) => $this->rounded($row))
            ->sortBy([['month', 'asc'], ['store_name', 'asc']])->values();
    }

    /** All rows together. */
    private function add(Collection $rows): array
    {
        return $this->rounded([
            'count' => $rows->sum('count'),
            'rates' => $rows->pluck('rates')->flatten(1)->groupBy(fn ($r) => (string) $r['rate'])
                ->map(fn ($g) => ['rate' => $g[0]['rate'], 'taxable' => $g->sum('taxable'), 'tax' => $g->sum('tax')])->all(),
            'untaxed' => $rows->sum('untaxed'),
            'service_charge' => $rows->sum('service_charge'),
            'rounding' => $rows->sum('rounding'),
            'tax' => $rows->sum('tax'),
            'total' => $rows->sum('total'),
        ]);
    }

    private function rounded(array $row): array
    {
        foreach (['untaxed', 'service_charge', 'rounding', 'tax', 'total'] as $key) {
            $row[$key] = round($row[$key], 2);
        }
        $row['rates'] = collect($row['rates'])->sortByDesc('rate')
            ->map(fn ($r) => ['rate' => $r['rate'], 'taxable' => round($r['taxable'], 2), 'tax' => round($r['tax'], 2)])->values()->all();
        $row['taxable'] = round(collect($row['rates'])->sum('taxable'), 2);

        return $row;
    }
}
