<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Str;

/**
 * Sign-in of the phone app: one user working in one store (none when all are closed). Only a hash of the
 * token is kept. It ends at logout, after a password change, or when unused for 90 days.
 */
class PosDevice extends Model
{
    use HasUuids;

    private const UNUSED_DAYS = 90;

    protected $fillable = ['token_hash', 'user_id', 'store_id', 'last_used_at'];

    protected $casts = ['last_used_at' => 'datetime'];

    /** @return string the token; it cannot be read again later */
    public static function issue(User $user, ?string $storeId): string
    {
        self::where('last_used_at', '<', now()->subDays(self::UNUSED_DAYS))->delete();
        $token = Str::random(64);
        self::create(['token_hash' => hash('sha256', $token), 'user_id' => $user->getKey(), 'store_id' => $storeId, 'last_used_at' => now()]);

        return $token;
    }

    public static function findByToken(?string $token): ?self
    {
        $device = $token ? self::where('token_hash', hash('sha256', $token))
            ->where('last_used_at', '>=', now()->subDays(self::UNUSED_DAYS))->first() : null;
        if ($device?->last_used_at->lt(now()->subHour())) {
            $device->update(['last_used_at' => now()]);
        }

        return $device;
    }
}
