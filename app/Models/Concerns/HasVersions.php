<?php

namespace App\Models\Concerns;

use App\Models\DocumentVersion;
use App\Models\Quotation;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Validation\ValidationException;

/** Documents (with `items` and a `version` column) that keep what they said before each change. */
trait HasVersions
{
    /** Replaced versions, newest first. */
    public function versions(): HasMany
    {
        return $this->hasMany(DocumentVersion::class, 'document_id')
            ->select('id', 'document_id', 'store_id', 'document_type', 'version', 'reason', 'created_by', 'created_at')
            ->orderByDesc('version');
    }

    /**
     * Keep the saved state as a version and move on to the next number. Call inside a
     * transaction with the row locked, before changing anything, and save afterwards.
     *
     * @param  int  $seen  the version the user was looking at
     */
    public function startNewVersion(int $seen, ?string $reason): void
    {
        if ($seen !== $this->version) {
            throw ValidationException::withMessages(['version' => __('Someone else changed this document meanwhile. Reload the page to see the latest version.')]);
        }
        $this->versions()->create([
            'document_type' => $this instanceof Quotation ? 'quotation' : 'sale',
            'version' => $this->version,
            'snapshot' => [
                'document' => $this->getRawOriginal(),
                'items' => $this->items()->get()->map->getRawOriginal()->all(),
            ],
            'reason' => $reason,
            'created_by' => request()->user()?->name,
        ]);
        $this->version++;
    }
}
