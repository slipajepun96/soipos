<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;

/** Reached only through its quotation, which is limited to the current store. */
class QuotationItem extends Model
{
    use HasUuids;

    public $timestamps = false;

    protected $guarded = ['id', 'quotation_id'];

    protected $casts = [
        'quantity' => 'float',
        'unit_price' => 'float',
        'line_total' => 'float',
        'tax_rate' => 'float',
    ];

    public function isWeighed(): bool
    {
        return $this->sold_by === 'weight';
    }
}
