<?php

namespace App\Models;

use App\Models\Concerns\BelongsToStore;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** One DuitNow QR shown to a customer. The sale is recorded only after CHIP says it is paid. */
class ChipPayment extends Model
{
    use BelongsToStore, HasUuids;

    protected $fillable = ['store_id', 'purchase_id', 'amount', 'status', 'is_test', 'checkout_url', 'payload', 'seller_id', 'sale_id', 'error', 'expires_at', 'paid_at'];

    protected $attributes = ['status' => 'pending'];

    protected $casts = [
        'amount' => 'float',
        'is_test' => 'boolean',
        'payload' => 'array',
        'expires_at' => 'datetime',
        'paid_at' => 'datetime',
    ];

    public function sale(): BelongsTo
    {
        return $this->belongsTo(Sale::class);
    }

    /** Still needs something from CHIP, or still has to become a sale. */
    public function isOpen(): bool
    {
        return $this->status === 'pending' || ($this->status === 'paid' && $this->sale_id === null);
    }

    /** For the POS screen. */
    public function toPosArray(): array
    {
        return [
            ...$this->only(['id', 'amount', 'status', 'is_test', 'checkout_url', 'error']),
            'expires_at' => $this->expires_at?->toIso8601String(),
            'sale' => $this->sale_id ? Sale::with('items', 'payments')->find($this->sale_id) : null,
        ];
    }
}
