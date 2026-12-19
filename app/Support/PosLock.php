<?php

namespace App\Support;

use App\Models\User;
use Illuminate\Http\Request;

/**
 * The POS opens after a member of this store scans their code. POS sales are then recorded
 * under that person (the seller), who may be someone else than the signed-in user: the login,
 * and what it may access, stays as it was. Scanning another code hands the POS over.
 *
 * It stays open for this login and store until it is locked, the user logs out or switches
 * store, or the seller is blocked, leaves the store or gets a new code.
 */
class PosLock
{
    public const SESSION_KEY = 'pos_seller';

    /** Seller of the current POS request, set by EnsurePosUnlocked; null outside the POS. */
    private static ?User $seller = null;

    public static function isOpen(Request $request): bool
    {
        // Platform support has no printed code.
        return $request->user()->is_master_admin || self::scannedBy($request) !== null;
    }

    /** Who scanned their code on this login, if it still counts. */
    public static function scannedBy(Request $request): ?User
    {
        $saved = $request->session()->get(self::SESSION_KEY);

        return is_array($saved) ? self::verify((string) ($saved['id'] ?? ''), (string) ($saved['key'] ?? '')) : null;
    }

    /** The member of the current store with this code, if any. */
    public static function findByCode(string $code): ?User
    {
        $user = User::where('access_code', User::normalizeAccessCode($code))->first();

        return $user && self::mayOpen($user) ? $user : null;
    }

    public static function open(Request $request, User $seller): void
    {
        $request->session()->put(self::SESSION_KEY, self::sessionValue($seller, CurrentStore::id()));
    }

    public static function close(Request $request): void
    {
        $request->session()->forget(self::SESSION_KEY);
    }

    public static function sessionValue(User $seller, ?string $storeId): array
    {
        return ['id' => $seller->getKey(), 'key' => self::fingerprint($seller, $storeId)];
    }

    /** Run a POS request under the person who scanned. */
    public static function sellingAs(?User $seller, callable $callback): mixed
    {
        $previous = self::$seller;
        self::$seller = $seller;
        try {
            return $callback();
        } finally {
            self::$seller = $previous;
        }
    }

    /** Someone's scanned code counts for this request. */
    public static function hasSeller(): bool
    {
        return self::$seller !== null;
    }

    /** Whose name goes on what is recorded now: the POS seller, otherwise the signed-in user. */
    public static function recordedBy(): ?User
    {
        return self::$seller ?? auth()->user();
    }

    private static function mayOpen(User $user): bool
    {
        return $user->company_id !== null && $user->company_id === CurrentCompany::id() && $user->canUseStore(CurrentStore::id());
    }

    /** The member with this id, if `key` proves their current code was scanned (the phone app works it out). */
    public static function verify(string $id, string $key): ?User
    {
        $user = $id === '' ? null : User::find($id);

        return $user && self::mayOpen($user) && hash_equals(self::fingerprint($user, CurrentStore::id()), $key) ? $user : null;
    }

    /** Same as sellerKey() in resources/js/pos-app/seller.js. */
    public static function fingerprint(User $user, ?string $storeId): string
    {
        return hash('sha256', "{$user->getKey()}|{$storeId}|{$user->access_code}");
    }
}
