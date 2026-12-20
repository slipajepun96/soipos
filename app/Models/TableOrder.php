<?php

namespace App\Models;

use App\Models\Concerns\BelongsToStore;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

/** What a table ordered, by QR code and through staff. Open until everything on it is paid. */
class TableOrder extends Model
{
    use BelongsToStore, HasUuids;

    protected $fillable = ['store_id', 'dining_table_id', 'table_name', 'status', 'closed_at'];

    protected $casts = ['closed_at' => 'datetime'];

    public function table(): BelongsTo
    {
        return $this->belongsTo(DiningTable::class, 'dining_table_id');
    }

    /** On the bill now: not taken off, not paid. */
    public function items(): HasMany
    {
        return $this->hasMany(TableOrderItem::class)->whereNull('removed_at')->whereNull('sale_id')->orderBy('created_at')->orderBy('id');
    }
}
