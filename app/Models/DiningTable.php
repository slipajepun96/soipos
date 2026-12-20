<?php

namespace App\Models;

use App\Models\Concerns\BelongsToStore;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasOne;
use Illuminate\Support\Str;

/** A table in a restaurant. Its QR code opens the order page for customers sitting there. */
class DiningTable extends Model
{
    use BelongsToStore, HasUuids;

    protected $fillable = ['store_id', 'name', 'token'];

    protected static function booted(): void
    {
        static::creating(fn (self $table) => $table->token ??= self::newToken());
    }

    public static function newToken(): string
    {
        return Str::random(24);
    }

    public function openOrder(): HasOne
    {
        return $this->hasOne(TableOrder::class)->where('status', 'open');
    }

    public function orderUrl(): string
    {
        return route('table.show', $this->token);
    }

    /** "2" before "10", letters after. */
    public static function inOrder()
    {
        return static::query()->get()->sortBy('name', SORT_NATURAL | SORT_FLAG_CASE)->values();
    }
}
