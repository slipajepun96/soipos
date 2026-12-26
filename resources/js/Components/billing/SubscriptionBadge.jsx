import { Badge } from '@/Components/ui/badge';
import { cn } from '@/lib/utils';
import { t } from '@/lib/i18n';

export const STATUS = {
    free: { label: t('Free'), className: 'border-transparent bg-sky-100 text-sky-800' },
    trial: { label: t('Trial'), className: 'border-transparent bg-violet-100 text-violet-800' },
    active: { label: t('Active'), className: 'border-transparent bg-emerald-100 text-emerald-800' },
    past_due: { label: t('Payment overdue'), className: 'border-transparent bg-amber-100 text-amber-900' },
    expired: { label: t('Expired'), className: 'border-transparent bg-red-100 text-red-800' },
    suspended: { label: t('Suspended'), className: 'border-transparent bg-red-100 text-red-800' },
};

/** Subscription status of a company, e.g. "Trial", "Payment overdue". */
export function SubscriptionBadge({ status, className }) {
    const s = STATUS[status] ?? { label: status, className: '' };
    return <Badge variant="outline" className={cn(s.className, className)}>{s.label}</Badge>;
}

export const INVOICE_STATUS = {
    unpaid: { label: t('Unpaid'), className: 'border-transparent bg-amber-100 text-amber-900' },
    paid: { label: t('Paid'), className: 'border-transparent bg-emerald-100 text-emerald-800' },
    void: { label: t('Void'), className: 'text-muted-foreground line-through' },
};

export function InvoiceBadge({ invoice }) {
    const overdue = invoice.status === 'unpaid' && invoice.is_overdue;
    const s = overdue ? { label: t('Overdue'), className: 'border-transparent bg-red-100 text-red-800' } : INVOICE_STATUS[invoice.status];
    return <Badge variant="outline" className={s?.className}>{s?.label ?? invoice.status}</Badge>;
}
