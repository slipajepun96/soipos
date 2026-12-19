<?php

namespace App\Models;

use App\Models\Concerns\BelongsToStore;
use App\Models\Concerns\HasTaxRows;
use App\Models\Concerns\HasVersions;
use App\Support\CurrentStore;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Support\Carbon;

/** A priced offer to a customer. Stock and payment only start once an invoice is made from it. */
class Quotation extends Model
{
    use BelongsToStore;
    use HasTaxRows;
    use HasUuids;
    use HasVersions;

    protected $guarded = ['id', 'store_id'];

    protected $casts = [
        'quote_date' => 'date:Y-m-d',
        'valid_until' => 'date:Y-m-d',
        'subtotal' => 'float',
        'discount' => 'float',
        'service_charge' => 'float',
        'service_charge_rate' => 'float',
        'tax_total' => 'float',
        'tax_inclusive' => 'boolean',
        'tax_lines' => 'array',
        'total' => 'float',
        'version' => 'integer',
    ];

    protected $appends = ['is_expired'];

    public function items(): HasMany
    {
        return $this->hasMany(QuotationItem::class)->orderBy('position');
    }

    /** The invoice made from this quotation. */
    public function sale(): BelongsTo
    {
        return $this->belongsTo(Sale::class);
    }

    public function getIsExpiredAttribute(): bool
    {
        return $this->status === 'open' && $this->valid_until !== null && $this->valid_until->lt(now()->startOfDay());
    }

    /** Next number of this store, e.g. KUA-QTN260000001. Call inside a transaction. */
    public static function nextNumber(string $date): string
    {
        $short = Store::currentShortCode();
        $last = (int) static::withoutGlobalScope('store')->lockForUpdate()
            ->where(fn ($q) => $q->where('store_id', CurrentStore::id())
                ->when($short, fn ($q) => $q->orWhere('quote_no', 'like', $short.'-QTN%')))
            ->selectRaw('MAX(CAST(RIGHT(quote_no, 7) AS UNSIGNED)) as n')
            ->value('n');

        return ($short ? $short.'-' : '').'QTN'.Carbon::parse($date)->format('y').str_pad($last + 1, 7, '0', STR_PAD_LEFT);
    }
}
