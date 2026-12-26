import { useState } from 'react';
import { format } from 'date-fns';
import { CalendarDays, Download, MapPin } from 'lucide-react';
import { Badge } from '@/Components/ui/badge';
import { Button } from '@/Components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/Components/ui/card';
import {
    Table,
    TableBody,
    TableCell,
    TableFooter,
    TableHead,
    TableHeader,
    TableRow,
} from '@/Components/ui/table';
import InventoryPage from '@/Components/inventory/InventoryPage';
import SaleDetailDialog from '@/Components/sales/SaleDetailDialog';
import JointEventPanel from '@/Components/sales/JointEventPanel';
import { DocTypeBadge, PaymentStatusBadge } from '@/Components/sales/SaleBadges';
import { formatDate, formatMoney, formatQty } from '@/lib/format';
import { cn } from '@/lib/utils';
import { eventDates } from './EventsIndex';
import { formatDay, t } from '@/lib/i18n';

const PAYMENT_METHODS = ['Cash', 'Card', 'E-Wallet', 'Bank Transfer'];

export default function EventReport({ event, summary, by_method = [], by_day = [], products = [], sales = [], joint = null, eventProducts = [], productOptions = [] }) {
    const [viewing, setViewing] = useState(null);
    const maxDay = Math.max(1, ...by_day.map((d) => d.net));
    const revenueTotal = products.reduce((s, p) => s + p.revenue, 0);

    return (
        <InventoryPage
            title={event.name}
            description={(
                <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
                    <span className="flex items-center gap-1.5"><CalendarDays className="h-3.5 w-3.5" />{eventDates(event)}</span>
                    {event.location && <span className="flex items-center gap-1.5"><MapPin className="h-3.5 w-3.5" />{event.location}</span>}
                    <Badge variant={event.status === 'closed' ? 'outline' : 'default'}>{event.status === 'closed' ? t('Closed') : t('Open')}</Badge>
                </span>
            )}
            backHref={route('sales.events.index')}
            actions={(
                <Button variant="outline" asChild>
                    <a href={route('sales.events.pdf', event.id)}>
                        <Download />
                        {t('Download PDF')}
                    </a>
                </Button>
            )}
        >
            <JointEventPanel
                event={event}
                joint={joint}
                eventProducts={eventProducts}
                productOptions={productOptions}
            />

            <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
                <Stat label={t('Net sales')} value={`RM ${formatMoney(summary.net)}`} hint={[summary.discount > 0 && t('After RM {{discount}} discount', { discount: formatMoney(summary.discount) }), summary.tax > 0 && t('incl. RM {{amount}} tax', { amount: formatMoney(summary.tax) })].filter(Boolean).join(' · ') || undefined} strong />
                <Stat label={t('Transactions')} value={summary.count} hint={t('Avg RM {{average}} per sale', { average: formatMoney(summary.average) })} />
                <Stat label={t('Items sold')} value={formatQty(summary.items_sold)} hint={t('{{count}} products', { count: products.length })} />
                <Stat label={t('Gross profit')} value={`RM ${formatMoney(summary.profit)}`} hint={t('{{margin}}% margin · cost RM {{cost}}', { margin: summary.margin, cost: formatMoney(summary.cost) })} />
                <Stat label={t('Collected', { context: 'money' })} value={`RM ${formatMoney(summary.collected)}`} />
                <Stat label={t('Outstanding')} value={`RM ${formatMoney(summary.outstanding)}`} alert={summary.outstanding > 0} />
                <Stat label={t('Voided')} value={summary.voided} hint={summary.voided ? `RM ${formatMoney(summary.voided_total)}` : undefined} />
                <Stat label={t('Days with sales')} value={by_day.length} />
            </div>

            <div className="grid gap-4 lg:grid-cols-2">
                <Card>
                    <CardHeader><CardTitle className="text-base">{t('By payment method')}</CardTitle></CardHeader>
                    <CardContent className="space-y-3">
                        {by_method.map((m) => {
                            const pct = summary.collected > 0 ? (m.total / summary.collected) * 100 : 0;
                            return (
                                <div key={m.method} className="space-y-1">
                                    <div className="flex justify-between text-sm">
                                        <span>{t(m.method)} <span className="text-muted-foreground">· {m.count}</span></span>
                                        <span className="font-medium tabular-nums">RM {formatMoney(m.total)}</span>
                                    </div>
                                    <div className="h-2 rounded-full bg-muted">
                                        <div className="h-2 rounded-full bg-primary" style={{ width: `${pct}%` }} />
                                    </div>
                                </div>
                            );
                        })}
                    </CardContent>
                </Card>

                <Card>
                    <CardHeader><CardTitle className="text-base">{t('By day')}</CardTitle></CardHeader>
                    <CardContent className="space-y-3">
                        {by_day.length === 0 && <p className="text-sm text-muted-foreground">{t('No sales yet.')}</p>}
                        {by_day.map((d) => (
                            <div key={d.date} className="space-y-1">
                                <div className="flex justify-between text-sm">
                                    <span>{formatDay(new Date(`${d.date}T00:00:00`), 'EEE, dd/MM')} <span className="text-muted-foreground">{'· '}{t('{{count}} sales', { count: d.count })}</span></span>
                                    <span className="font-medium tabular-nums">RM {formatMoney(d.net)}</span>
                                </div>
                                <div className="h-2 rounded-full bg-muted">
                                    <div className="h-2 rounded-full bg-primary" style={{ width: `${(d.net / maxDay) * 100}%` }} />
                                </div>
                            </div>
                        ))}
                    </CardContent>
                </Card>
            </div>

            <Card>
                <CardHeader><CardTitle className="text-base">{t('Products sold')}</CardTitle></CardHeader>
                <Table>
                    <TableHeader>
                        <TableRow>
                            <TableHead className="pl-6">{t('Product')}</TableHead>
                            <TableHead className="text-right">{t('Qty')}</TableHead>
                            <TableHead className="text-right">{t('Revenue (RM)')}</TableHead>
                            <TableHead className="hidden text-right sm:table-cell">{t('Share')}</TableHead>
                            <TableHead className="text-right">{t('Cost (RM)')}</TableHead>
                            <TableHead className="pr-6 text-right">{t('Profit (RM)')}</TableHead>
                        </TableRow>
                    </TableHeader>
                    <TableBody>
                        {products.map((p) => (
                            <TableRow key={p.product_id ?? `custom-${p.product_name}`}>
                                <TableCell className="pl-6 font-medium">{p.product_name}</TableCell>
                                <TableCell className="text-right tabular-nums">{formatQty(p.quantity)}</TableCell>
                                <TableCell className="text-right tabular-nums">{formatMoney(p.revenue)}</TableCell>
                                <TableCell className="hidden text-right tabular-nums text-muted-foreground sm:table-cell">
                                    {revenueTotal > 0 ? `${((p.revenue / revenueTotal) * 100).toFixed(1)}%` : '—'}
                                </TableCell>
                                <TableCell className="text-right tabular-nums text-muted-foreground">{formatMoney(p.cost)}</TableCell>
                                <TableCell className={cn('pr-6 text-right font-medium tabular-nums', p.profit < 0 && 'text-destructive')}>{formatMoney(p.profit)}</TableCell>
                            </TableRow>
                        ))}
                        {products.length === 0 && (
                            <TableRow><TableCell colSpan={6} className="py-10 text-center text-muted-foreground">{t('No products sold yet.')}</TableCell></TableRow>
                        )}
                    </TableBody>
                    {products.length > 0 && (
                        <TableFooter>
                            <TableRow>
                                <TableCell className="pl-6">{t('Total')} <span className="font-normal text-muted-foreground">({t('before order discounts')})</span></TableCell>
                                <TableCell className="text-right tabular-nums">{formatQty(summary.items_sold)}</TableCell>
                                <TableCell className="text-right tabular-nums">{formatMoney(revenueTotal)}</TableCell>
                                <TableCell className="hidden sm:table-cell" />
                                <TableCell className="text-right tabular-nums">{formatMoney(summary.cost)}</TableCell>
                                <TableCell className="pr-6 text-right tabular-nums">{formatMoney(revenueTotal - summary.cost)}</TableCell>
                            </TableRow>
                        </TableFooter>
                    )}
                </Table>
            </Card>

            <Card>
                <CardHeader><CardTitle className="text-base">{t('Transactions')}</CardTitle></CardHeader>
                <Table>
                    <TableHeader>
                        <TableRow>
                            <TableHead className="pl-6">{t('Number')}</TableHead>
                            <TableHead>{t('Customer')}</TableHead>
                            <TableHead>{t('Payment')}</TableHead>
                            <TableHead>{t('Status')}</TableHead>
                            <TableHead className="pr-6 text-right">{t('Total (RM)')}</TableHead>
                        </TableRow>
                    </TableHeader>
                    <TableBody>
                        {sales.map((s) => {
                            const voided = s.status === 'voided';
                            return (
                                <TableRow key={s.id} className={cn('cursor-pointer', voided && 'text-muted-foreground')} onClick={() => setViewing(s)}>
                                    <TableCell className="pl-6">
                                        <div className="flex items-center gap-2">
                                            <span className={cn('font-medium', voided && 'line-through')}>{s.receipt_no}</span>
                                            <DocTypeBadge sale={s} />
                                        </div>
                                        <div className="text-xs text-muted-foreground">{formatDate(s.sale_date)} {format(new Date(s.created_at), 'HH:mm')} · {s.cashier_name}</div>
                                    </TableCell>
                                    <TableCell>{s.customer_company || t(s.customer_name)}</TableCell>
                                    <TableCell>{t(s.payment_method || 'Pay later')}</TableCell>
                                    <TableCell><PaymentStatusBadge sale={s} /></TableCell>
                                    <TableCell className={cn('pr-6 text-right font-medium tabular-nums', voided && 'line-through')}>{formatMoney(s.total)}</TableCell>
                                </TableRow>
                            );
                        })}
                        {sales.length === 0 && (
                            <TableRow><TableCell colSpan={5} className="py-10 text-center text-muted-foreground">{t('No transactions yet. Select this event on the POS to start.')}</TableCell></TableRow>
                        )}
                    </TableBody>
                </Table>
            </Card>

            {event.notes && (
                <Card>
                    <CardHeader><CardTitle className="text-base">{t('Notes')}</CardTitle></CardHeader>
                    <CardContent className="whitespace-pre-line text-sm">{event.notes}</CardContent>
                </Card>
            )}

            <SaleDetailDialog sale={viewing} paymentMethods={PAYMENT_METHODS} onClose={() => setViewing(null)} />
        </InventoryPage>
    );
}

function Stat({ label, value, hint, strong = false, alert = false }) {
    return (
        <Card>
            <CardContent className="p-4">
                <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{label}</p>
                <p className={cn('mt-1 text-2xl tabular-nums', strong ? 'font-bold' : 'font-semibold', alert && 'text-destructive')}>{value}</p>
                {hint && <p className="mt-1 text-xs text-muted-foreground">{hint}</p>}
            </CardContent>
        </Card>
    );
}
