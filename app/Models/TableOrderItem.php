<?php

namespace App\Models;

use App\Models\Concerns\BelongsToStore;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class TableOrderItem extends Model
{
    use BelongsToStore, HasUuids;

    protected $fillable = ['store_id', 'table_order_id', 'batch', 'product_id', 'name', 'unit_price', 'quantity', 'note', 'ordered_by', 'served_at', 'removed_at', 'removed_by', 'sale_id'];

    protected $casts = ['unit_price' => 'float', 'quantity' => 'float', 'served_at' => 'datetime', 'removed_at' => 'datetime'];

    public function order(): BelongsTo
    {
        return $this->belongsTo(TableOrder::class, 'table_order_id');
    }
}
