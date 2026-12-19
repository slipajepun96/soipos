<?php

namespace App\Models\Concerns;

use App\Models\Company;
use App\Support\CurrentCompany;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use LogicException;

/**
 * Data shared by every store of one company (the catalog): queries only see the current
 * company's rows, and new rows are stamped with it. Like BelongsToStore, use
 * withoutGlobalScope('company') only where a lookup must cross companies on purpose.
 */
trait BelongsToCompany
{
    public static function bootBelongsToCompany(): void
    {
        static::addGlobalScope('company', function (Builder $query) {
            $column = $query->getModel()->qualifyColumn('company_id');
            ($id = CurrentCompany::id()) !== null
                ? $query->where($column, $id)
                : $query->whereRaw('1 = 0'); // no store selected: show nothing
        });

        static::creating(function ($model) {
            if (empty($model->company_id)) {
                $model->company_id = CurrentCompany::id()
                    ?? throw new LogicException('No store selected for new '.class_basename($model).'.');
            }
        });
    }

    public function company(): BelongsTo
    {
        return $this->belongsTo(Company::class);
    }
}
