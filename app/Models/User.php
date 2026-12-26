<?php

namespace App\Models;

// use Illuminate\Contracts\Auth\MustVerifyEmail;
use Illuminate\Contracts\Translation\HasLocalePreference;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Foundation\Auth\User as Authenticatable;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Support\Collection;
use Illuminate\Notifications\Notifiable;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Str;

class User extends Authenticatable implements HasLocalePreference
{
    /** @use HasFactory<\Database\Factories\UserFactory> */
    use HasFactory, Notifiable;

    /**
     * The attributes that are mass assignable.
     *
     * @var list<string>
     */
    protected $fillable = [
        'name',
        'email',
        'password',
        'is_active',
    ];

    /** Same as the database defaults, so new (unsaved/unrefreshed) users behave alike. */
    protected $attributes = [
        'is_master_admin' => false,
        'is_active' => true,
        'role' => 'cashier',
    ];

    /**
     * owner: everything, including stores, members and billing.
     * manager: every page of their stores. cashier: the POS only.
     */
    public const ROLES = ['owner', 'manager', 'cashier'];

    /** Whose code approves voiding a sale. Owners too, so a company without a manager can void. */
    public const VOID_ROLES = ['manager', 'owner'];

    /**
     * The attributes that should be hidden for serialization.
     *
     * @var list<string>
     */
    protected $hidden = [
        'password',
        'remember_token',
        'access_code',
    ];

    /** Emails to this person are in the language they chose. */
    public function preferredLocale(): ?string
    {
        return $this->locale;
    }

    /**
     * Get the attributes that should be cast.
     *
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'email_verified_at' => 'datetime',
            'password' => 'hashed',
            'is_master_admin' => 'boolean',
            'is_active' => 'boolean',
        ];
    }

    /**
     * users.id is a number on fresh installs but a UUID on some databases.
     * Follow the database so new users (created by the master admin) get a valid id.
     */
    private static ?bool $uuidKeys = null;

    public static function usesUuidKeys(): bool
    {
        return self::$uuidKeys ??= in_array(Schema::getColumnType('users', 'id'), ['char', 'varchar', 'string', 'uuid'], true);
    }

    public function getIncrementing()
    {
        return ! static::usesUuidKeys();
    }

    public function getKeyType()
    {
        return static::usesUuidKeys() ? 'string' : 'int';
    }

    protected static function booted(): void
    {
        static::creating(function (User $user) {
            if (static::usesUuidKeys() && ! $user->getKey()) {
                $user->{$user->getKeyName()} = (string) Str::uuid();
            }
            $user->access_code ??= static::newAccessCode();
        });
        // A new password also signs the app out on every phone, except the one it was changed on.
        static::updated(fn (User $user) => $user->wasChanged('password') && PosDevice::where('user_id', $user->getKey())
            ->when(request()->attributes->get('app_device'), fn ($q, $device) => $q->whereKeyNot($device->getKey()))->delete());
    }

    /**
     * Personal code, printed as QR and barcode. Letters and digits only, without look-alikes,
     * so every scanner and keyboard layout types it correctly.
     */
    public static function newAccessCode(): string
    {
        $alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
        do {
            $code = 'SP';
            for ($i = 0; $i < 14; $i++) {
                $code .= $alphabet[random_int(0, strlen($alphabet) - 1)];
            }
        } while (static::where('access_code', $code)->exists());

        return $code;
    }

    public static function normalizeAccessCode(?string $code): string
    {
        return strtoupper(preg_replace('/\s+/', '', (string) $code));
    }

    /** The manager (or owner) of this company and store whose code was scanned, if any. */
    public static function voidApprover(string $code, string $companyId, string $storeId): ?self
    {
        $user = static::where('access_code', static::normalizeAccessCode($code))
            ->where('company_id', $companyId)->whereIn('role', self::VOID_ROLES)->first();

        return $user?->canUseStore($storeId) ? $user : null;
    }

    public function company(): BelongsTo
    {
        return $this->belongsTo(Company::class);
    }

    /** Company owners manage stores, staff and the subscription. */
    public function isOwner(): bool
    {
        return $this->company_id !== null && $this->role === 'owner';
    }

    public function isCashier(): bool
    {
        return $this->company_id !== null && $this->role === 'cashier' && ! $this->is_master_admin;
    }

    /** Stores this user is assigned to (owners use every store of their company). */
    public function stores(): BelongsToMany
    {
        return $this->belongsToMany(Store::class)->withTimestamps();
    }

    /** Open stores this user may work in, by name. */
    public function availableStores(): Collection
    {
        if (! $this->is_active) {
            return collect();
        }
        if ($this->is_master_admin && ! $this->company_id) {
            return collect(); // master admins pick a store from the admin area
        }
        $query = $this->isOwner()
            ? Store::where('company_id', $this->company_id)
            : $this->stores()->where('stores.company_id', $this->company_id);

        return $query->where('stores.is_active', true)->orderBy('stores.name')->get(['stores.id', 'stores.name', 'stores.company_id']);
    }

    /** Staff of the store's company (assigned, or the owner), or any master admin, may work in an open store. */
    public function canUseStore(?string $storeId): bool
    {
        if ($storeId === null || ! $this->is_active) {
            return false;
        }
        if ($this->is_master_admin) {
            return Store::whereKey($storeId)->where('is_active', true)->exists();
        }
        if (! $this->company_id) {
            return false;
        }
        if ($this->isOwner()) {
            return Store::whereKey($storeId)->where('company_id', $this->company_id)->where('is_active', true)->exists();
        }

        return $this->stores()->whereKey($storeId)->where('stores.company_id', $this->company_id)->where('stores.is_active', true)->exists();
    }
}
