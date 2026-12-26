import { useMemo, useState } from 'react';
import { Link, router } from '@inertiajs/react';
import { Ban, FileText, Pencil, Plus, RotateCcw, Search } from 'lucide-react';
import { Badge } from '@/Components/ui/badge';
import { Button } from '@/Components/ui/button';
import { Card } from '@/Components/ui/card';
import { Input } from '@/Components/ui/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/Components/ui/table';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/Components/ui/dialog';
import VersionHistory from '@/Components/sales/VersionHistory';
import InventoryPage from '@/Components/inventory/InventoryPage';
import { QuoteInvoiceTabs } from '@/Components/LinkTabs';
import { formatDate, formatMoney } from '@/lib/format';
import { cn } from '@/lib/utils';
import { t } from '@/lib/i18n';

const FILTERS = [
    { key: 'open', label: t('Open'), test: (q) => q.status === 'open' && !q.is_expired },
    { key: 'expired', label: t('Expired'), test: (q) => q.is_expired },
    { key: 'invoiced', label: t('Invoiced'), test: (q) => q.status === 'invoiced' },
    { key: 'declined', label: t('Declined'), test: (q) => q.status === 'declined' },
    { key: 'all', label: t('All'), test: () => true },
];

export default function QuotationsIndex({ quotations = [] }) {
    const [filter, setFilter] = useState('open');
    const [query, setQuery] = useState('');
    const [history, setHistory] = useState(null); // quotation whose versions are shown

    const rows = useMemo(() => {
        const { test } = FILTERS.find((f) => f.key === filter);
        const q = query.trim().toLowerCase();
        return quotations.filter((i) => test(i) && (!q || [i.quote_no, i.customer_name, i.customer_company, i.customer_phone, i.customer_email]
            .some((v) => v && String(v).toLowerCase().includes(q))));
    }, [quotations, filter, query]);

    return (
        <InventoryPage
            title={t('Quotes & Invoices')}
            description={t('Prices offered to customers. Stock is only taken once you create the invoice.')}
            actions={<Button asChild><Link href={route('sales.quotations.create')}><Plus />{t('New quotation')}</Link></Button>}
        >
            <QuoteInvoiceTabs current="quotations" />
            <Card>
                <div className="flex flex-col gap-3 border-b p-4 sm:flex-row sm:items-center sm:justify-between">
                    <div className="relative w-full sm:max-w-xs">
                        <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                        <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t('Search quotation, customer…')} className="pl-8" />
                    </div>
                    <div className="inline-flex flex-wrap rounded-md border p-0.5">
                        {FILTERS.map((f) => (
                            <button
                                key={f.key}
                                type="button"
                                onClick={() => setFilter(f.key)}
                                className={cn('rounded px-3 py-1 text-sm transition-colors', filter === f.key ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:text-foreground')}
                            >
                                {f.label}
                                <span className="ml-1.5 text-xs tabular-nums opacity-70">{quotations.filter(f.test).length}</span>
                            </button>
                        ))}
                    </div>
                </div>

                <Table>
                    <TableHeader>
                        <TableRow>
                            <TableHead className="pl-4">{t('Quotation')}</TableHead>
                            <TableHead>{t('Customer')}</TableHead>
                            <TableHead>{t('Valid until')}</TableHead>
                            <TableHead className="text-right">{t('Total (RM)')}</TableHead>
                            <TableHead>{t('Status')}</TableHead>
                            <TableHead className="pr-4 text-right">{t('Actions')}</TableHead>
                        </TableRow>
                    </TableHeader>
                    <TableBody>
                        {rows.map((q) => (
                            <TableRow key={q.id}>
                                <TableCell className="pl-4">
                                    <a href={route('sales.quotations.pdf', q.id)} target="_blank" rel="noopener" className="whitespace-nowrap font-medium underline-offset-4 hover:underline">{q.quote_no}</a>
                                    <div className="text-xs text-muted-foreground">
                                        {formatDate(q.quote_date)}
                                        {q.version > 1 && <> · <button type="button" onClick={() => setHistory(q)} className="underline underline-offset-4 hover:text-foreground">{t('Rev. {{version}}', { version: q.version })}</button></>}
                                    </div>
                                </TableCell>
                                <TableCell>
                                    <div>{q.customer_company || q.customer_name}</div>
                                    {q.customer_company && <div className="text-xs text-muted-foreground">{q.customer_name}</div>}
                                </TableCell>
                                <TableCell className="whitespace-nowrap">{formatDate(q.valid_until)}</TableCell>
                                <TableCell className="text-right font-medium tabular-nums">{formatMoney(q.total)}</TableCell>
                                <TableCell>
                                    <StatusBadge quotation={q} />
                                    {q.sale && (
                                        <a href={route('sales.invoice', q.sale.id)} target="_blank" rel="noopener" className="mt-1 block whitespace-nowrap text-xs underline-offset-4 hover:underline">{q.sale.receipt_no}</a>
                                    )}
                                </TableCell>
                                <TableCell className="pr-4">
                                    <div className="flex items-center justify-end gap-1">
                                        {q.status === 'open' && (
                                            <Button size="sm" variant="outline" asChild>
                                                <Link href={route('sales.invoices.create', { quotation: q.id })}>{t('Create invoice')}</Link>
                                            </Button>
                                        )}
                                        <Button variant="ghost" size="icon" className="h-8 w-8" asChild>
                                            <a href={route('sales.quotations.pdf', q.id)} target="_blank" rel="noopener" aria-label={t('PDF of {{quote_no}}', { quote_no: q.quote_no })} title="PDF"><FileText /></a>
                                        </Button>
                                        {q.status !== 'invoiced' && (
                                            <>
                                                <Button variant="ghost" size="icon" className="h-8 w-8" asChild>
                                                    <Link href={route('sales.quotations.edit', q.id)} aria-label={t('Edit {{quote_no}}', { quote_no: q.quote_no })} title={t('Edit')}><Pencil /></Link>
                                                </Button>
                                                <Button
                                                    variant="ghost" size="icon" className="h-8 w-8"
                                                    onClick={() => router.post(route('sales.quotations.decline', q.id), {}, { preserveScroll: true })}
                                                    aria-label={q.status === 'declined' ? t('Reopen {{quote_no}}', { quote_no: q.quote_no }) : t('Mark {{quote_no}} as declined', { quote_no: q.quote_no })}
                                                    title={q.status === 'declined' ? t('Reopen') : t('Mark as declined')}
                                                >
                                                    {q.status === 'declined' ? <RotateCcw /> : <Ban />}
                                                </Button>
                                            </>
                                        )}
                                    </div>
                                </TableCell>
                            </TableRow>
                        ))}
                        {rows.length === 0 && (
                            <TableRow>
                                <TableCell colSpan={6} className="py-12 text-center text-muted-foreground">
                                    {quotations.length === 0 ? t('No quotations yet.') : t('No quotations here.')}
                                </TableCell>
                            </TableRow>
                        )}
                    </TableBody>
                </Table>
                <div className="border-t px-4 py-3 text-sm text-muted-foreground">{t('{{shown}} of {{total}} quotations', { shown: rows.length, total: quotations.length })}</div>
            </Card>

            <Dialog open={!!history} onOpenChange={(open) => !open && setHistory(null)}>
                <DialogContent className="max-h-[90vh] overflow-y-auto">
                    <DialogHeader>
                        <DialogTitle>{history?.quote_no}</DialogTitle>
                        <DialogDescription>{t('Every version of this quotation.')}</DialogDescription>
                    </DialogHeader>
                    {history && <VersionHistory document={history} issuedBy={history.created_by} currentPdf={route('sales.quotations.pdf', history.id)} />}
                </DialogContent>
            </Dialog>
        </InventoryPage>
    );
}

function StatusBadge({ quotation: q }) {
    if (q.status === 'invoiced') return <Badge variant="secondary">{t('Invoiced')}</Badge>;
    if (q.status === 'declined') return <Badge variant="outline">{t('Declined')}</Badge>;
    if (q.is_expired) return <Badge variant="destructive">{t('Expired')}</Badge>;
    return <Badge>{t('Open')}</Badge>;
}
