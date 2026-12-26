<?php

namespace App\Models\Concerns;

use App\Support\Tax;

/** For documents that keep their own copy of the tax charged (sales, quotations). */
trait HasTaxRows
{
    /** Tax rows for receipts and invoices, e.g. "SST 6% on 94.34" => 5.66. */
    public function taxRows(): array
    {
        return collect($this->tax_lines)->filter(fn ($l) => $l['rate'] > 0 && $l['taxable'] > 0)->map(fn ($l) => [
            'label' => ($this->tax_inclusive ? __('Includes').' ' : '').__(':tax :rate on :amount', ['tax' => $this->tax_name, 'rate' => Tax::percent($l['rate']), 'amount' => number_format($l['taxable'], 2)]),
            'amount' => $l['tax'],
        ])->values()->all();
    }
}
