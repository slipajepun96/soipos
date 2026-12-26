import { useCallback, useEffect, useState } from 'react';
import axios from 'axios';
import { format } from 'date-fns';
import { Ban, Loader2, Printer } from 'lucide-react';
import { toast } from 'sonner';
import VoidSaleDialog from '@/Components/sales/VoidSaleDialog';
import { Badge } from '@/Components/ui/badge';
import { Button } from '@/Components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/Components/ui/dialog';
import { formatMoney } from '@/lib/format';
import { withLoading } from '@/lib/loading';
import { errorMessage } from '@/lib/notifications';
import { PrinterChoice, printReceipt } from '@/lib/posBackend';
import { cn } from '@/lib/utils';
import { t } from '@/lib/i18n';

/** Cashier's view of today's sales on the POS: reprint a receipt, or ask to void. */
export default function TodaySalesDialog({ open, onOpenChange }) {
    const [sales, setSales] = useState(null);
    const [error, setError] = useState('');
    const [voiding, setVoiding] = useState(null);

    const load = useCallback(() => {
        setError('');
        axios.get(route('pos.sales')).then(({ data }) => setSales(data.sales)).catch((e) => setError(errorMessage(e)));
    }, []);
    useEffect(() => { if (open) { setSales(null); load(); } }, [open, load]);

    const print = (sale) => withLoading(printReceipt(sale))
        .catch((e) => toast.error(t('Not printed'), { description: e.response ? t('The document could not be loaded.') : errorMessage(e) }));

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="flex max-h-[90dvh] flex-col sm:max-w-lg">
                <DialogHeader>
                    <DialogTitle>{t("Today's sales")}</DialogTitle>
                    <DialogDescription>{t("Print a cash sale again, or void a sale with a store manager's code.")}</DialogDescription>
                </DialogHeader>
                {error ? (
                    <div className="space-y-3 py-6 text-center text-sm">
                        <p className="text-destructive">{error}</p>
                        <Button variant="outline" size="sm" onClick={load}>{t('Try again')}</Button>
                    </div>
                ) : sales === null ? (
                    <Loader2 className="mx-auto my-10 h-5 w-5 animate-spin text-muted-foreground" aria-label={t('Loading')} />
                ) : sales.length === 0 ? (
                    <p className="py-10 text-center text-sm text-muted-foreground">{t('No sales yet today.')}</p>
                ) : (
                    <ul className="-mx-2 min-h-0 divide-y overflow-y-auto px-2">
                        {sales.map((s) => {
                            const voided = s.status === 'voided';
                            return (
                                <li key={s.id} className="flex items-center gap-2 py-3 text-sm">
                                    <div className="min-w-0 flex-1">
                                        <p className={cn('truncate font-medium', voided && 'text-muted-foreground line-through')}>{s.receipt_no}</p>
                                        <p className="truncate text-xs text-muted-foreground">{[format(new Date(s.created_at), 'HH:mm'), t(s.payment_method ?? 'Unpaid'), s.cashier_name].filter(Boolean).join(' · ')}</p>
                                    </div>
                                    {voided ? <Badge variant="outline">{t('Voided')}</Badge> : <span className="font-semibold tabular-nums">RM {formatMoney(s.total)}</span>}
                                    <Button variant="ghost" size="icon" onClick={() => print(s)} aria-label={t('Print {{receipt_no}}', { receipt_no: s.receipt_no })}><Printer /></Button>
                                    <Button variant="ghost" size="icon" disabled={voided} onClick={() => setVoiding(s)} aria-label={t('Void {{receipt_no}}', { receipt_no: s.receipt_no })} className="hover:text-destructive"><Ban /></Button>
                                </li>
                            );
                        })}
                    </ul>
                )}
                <PrinterChoice className="shrink-0" />
                <VoidSaleDialog sale={voiding} onClose={() => setVoiding(null)} onVoided={load} />
            </DialogContent>
        </Dialog>
    );
}
