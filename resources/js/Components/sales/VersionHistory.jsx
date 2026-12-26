import { format } from 'date-fns';
import { FileText } from 'lucide-react';
import { Button } from '@/Components/ui/button';
import { t } from '@/lib/i18n';

const when = (iso) => (iso ? format(new Date(iso), 'dd/MM/yyyy HH:mm') : '');

/**
 * Every version of a quotation or invoice, newest first. `versions` are the replaced ones: each
 * also says who replaced it, when and why, which describes the version after it.
 */
export default function VersionHistory({ document: doc, issuedBy, currentPdf }) {
    const replaced = doc.versions ?? [];
    const rows = [doc.version, ...replaced.map((v) => v.version)].map((number) => {
        const change = replaced.find((v) => v.version === number - 1);
        const old = replaced.find((v) => v.version === number);
        return {
            number,
            current: !old,
            at: when(change?.created_at ?? doc.created_at),
            by: change ? change.created_by : issuedBy,
            note: change ? change.reason : t('First issued'),
            pdf: old ? route('sales.versions.pdf', old.id) : currentPdf,
        };
    });

    return (
        <ul className="divide-y rounded-lg border text-sm">
            {rows.map((r) => (
                <li key={r.number} className="flex items-center justify-between gap-3 px-4 py-2">
                    <div className="min-w-0">
                        <p className="font-medium">
                            {t('Revision {{number}}', { number: r.number })}
                            {r.current && <span className="ml-2 text-xs font-normal text-muted-foreground">{t('Current')}</span>}
                        </p>
                        {r.note && <p className="break-words">{r.note}</p>}
                        <p className="text-xs text-muted-foreground">{[r.at, r.by].filter(Boolean).join(' · ')}</p>
                    </div>
                    <Button variant="ghost" size="sm" asChild>
                        <a href={r.pdf} target="_blank" rel="noopener" aria-label={t('PDF of revision {{number}}', { number: r.number })}><FileText />PDF</a>
                    </Button>
                </li>
            ))}
        </ul>
    );
}
