<?php

namespace App\Http\Controllers;

use App\Models\DocumentVersion;
use App\Models\Quotation;
use App\Models\Setting;
use Barryvdh\DomPDF\Facade\Pdf;

class DocumentVersionController extends Controller
{
    /** A replaced quotation or invoice, as it was but marked as superseded. */
    public function pdf(DocumentVersion $version)
    {
        $document = $version->document();
        if (! $document instanceof Quotation) {
            $document->setRelation('payments', collect())->setRelation('quotation', Quotation::where('sale_id', $document->id)->first());
        }
        $number = $document->quote_no ?? $document->receipt_no;

        return Pdf::loadView('pdf.invoice', ['sale' => $document, 'shop' => Setting::store(), 'replaced' => $version])
            ->setPaper('a4')
            ->stream(__(':number revision :version.pdf', ['number' => $number, 'version' => $version->version]));
    }
}
