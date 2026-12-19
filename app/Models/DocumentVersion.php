<?php

namespace App\Models;

use App\Models\Concerns\BelongsToStore;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;

/** A replaced version of a quotation or invoice, as it was. See HasVersions. */
class DocumentVersion extends Model
{
    use BelongsToStore;
    use HasUuids;

    protected $guarded = ['id', 'store_id'];

    protected $hidden = ['snapshot'];

    protected $casts = ['snapshot' => 'array', 'version' => 'integer'];

    /** The quotation or invoice as it was. Only for reading: never save it. */
    public function document(): Quotation|Sale
    {
        [$document, $item] = $this->document_type === 'quotation' ? [new Quotation, new QuotationItem] : [new Sale, new SaleItem];
        $document->setRawAttributes($this->snapshot['document'], true);
        $document->setRelation('items', $item->newCollection(array_map(
            fn ($attributes) => (clone $item)->setRawAttributes($attributes, true),
            $this->snapshot['items'],
        )));

        return $document;
    }
}
