import { Badge } from '@/Components/ui/badge';
import { t } from '@/lib/i18n';

/** Payment state of a sale: Paid / Partial / Unpaid / Overdue / Voided. */
export function PaymentStatusBadge({ sale }) {
    if (sale.status === 'voided') return <Badge variant="outline">{t('Voided')}</Badge>;
    if (sale.payment_status === 'paid') return <Badge variant="secondary">{t('Paid')}</Badge>;
    if (sale.is_overdue) return <Badge variant="destructive">{t('Overdue')}</Badge>;
    if (sale.payment_status === 'partial') return <Badge variant="outline">{t('Partial')}</Badge>;
    return <Badge>{t('Unpaid')}</Badge>;
}

export function DocTypeBadge({ sale }) {
    return (
        <Badge variant="outline" className="font-normal">
            {sale.document_type === 'invoice' ? t('Invoice') : t('Cash sale')}
        </Badge>
    );
}
