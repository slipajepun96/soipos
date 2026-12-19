import { router } from '@inertiajs/react';
import { format, subMonths } from 'date-fns';
import { Download } from 'lucide-react';
import { Button } from '@/Components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/Components/ui/card';
import { Input } from '@/Components/ui/input';
import { Label } from '@/Components/ui/label';
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from '@/Components/ui/table';
import InventoryPage from '@/Components/inventory/InventoryPage';
import { formatMoney } from '@/lib/format';
import { percent } from '@/lib/tax';

const ym = (d) => format(d, 'yyyy-MM');
const monthName = (value) => format(new Date(`${value}-01T00:00:00`), 'MMM yyyy');

export default function TaxReport({ filters, stores, rows, summary, tax }) {
    const now = new Date();
    const apply = (patch) => router.get(route('sales.tax'), { ...filters, ...patch }, { preserveState: true, replace: true });
    const presets = [
        ['This month', ym(now), ym(now)],
        ['Last month', ym(subMonths(now, 1)), ym(subMonths(now, 1))],
        ['Last 2 full months', ym(subMonths(now, 2)), ym(subMonths(now, 1))],
        ['This year', `${now.getFullYear()}-01`, ym(now)],
    ];
    const figures = (r) => [r.taxable, r.untaxed, r.service_charge, r.tax, r.rounding, r.total];

    return (
        <InventoryPage
            title="Tax report"
            description={`${tax.name} on completed sales, by sale date. Invoices count in the month they are issued, paid or not. Voided sales are left out.`}
            backHref={route('sales.index')}
            actions={(
                <Button variant="outline" asChild>
                    <a href={route('sales.tax.csv', filters)}><Download />Download CSV (Excel)</a>
                </Button>
            )}
        >
            <Card>
                <CardContent className="flex flex-col gap-4 pt-6 lg:flex-row lg:items-end">
                    <div className="grid grid-cols-2 gap-4 sm:max-w-2xl sm:grid-cols-3">
                        <div className="space-y-2">
                            <Label htmlFor="from">From month</Label>
                            <Input id="from" type="month" value={filters.from} onChange={(e) => e.target.value && apply({ from: e.target.value, to: e.target.value > filters.to ? e.target.value : filters.to })} />
                        </div>
                        <div className="space-y-2">
                            <Label htmlFor="to">To month</Label>
                            <Input id="to" type="month" value={filters.to} onChange={(e) => e.target.value && apply({ to: e.target.value, from: e.target.value < filters.from ? e.target.value : filters.from })} />
                        </div>
                        {stores.length > 1 && (
                            <div className="col-span-2 space-y-2 sm:col-span-1">
                                <Label htmlFor="store">Store</Label>
                                <select id="store" value={filters.store ?? ''} onChange={(e) => apply({ store: e.target.value || null })} className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm shadow-sm focus:border-input focus:ring-1 focus:ring-ring">
                                    <option value="">All stores</option>
                                    {stores.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                                </select>
                            </div>
                        )}
                    </div>
                    <div className="flex flex-wrap gap-2">
                        {presets.map(([label, from, to]) => (
                            <Button key={label} size="sm" variant={filters.from === from && filters.to === to ? 'default' : 'outline'} onClick={() => apply({ from, to })}>{label}</Button>
                        ))}
                    </div>
                </CardContent>
            </Card>

            <div className="grid gap-4 lg:grid-cols-3">
                <Card>
                    <CardContent className="p-5">
                        <p className="text-sm text-muted-foreground">{tax.name} collected</p>
                        <p className="mt-1 text-3xl font-bold tabular-nums">RM {formatMoney(summary.tax)}</p>
                        <p className="mt-1 text-xs text-muted-foreground">from {summary.count} sale{summary.count === 1 ? '' : 's'}</p>
                    </CardContent>
                </Card>
                <Card className="lg:col-span-2">
                    <CardHeader className="pb-2"><CardTitle className="text-base">By rate</CardTitle></CardHeader>
                    <CardContent>
                        <dl className="space-y-1.5 text-sm">
                            {summary.rates.map((r) => (
                                <div key={r.rate} className="flex justify-between gap-4">
                                    <dt className="text-muted-foreground">{tax.name} {percent(r.rate)} on RM {formatMoney(r.taxable)}</dt>
                                    <dd className="font-medium tabular-nums">{formatMoney(r.tax)}</dd>
                                </div>
                            ))}
                            {summary.rates.length === 0 && <p className="text-muted-foreground">No taxed sales in this period.</p>}
                        </dl>
                    </CardContent>
                </Card>
            </div>

            <Card>
                <Table>
                    <TableHeader>
                        <TableRow>
                            <TableHead className="pl-4">Month</TableHead>
                            <TableHead>Store</TableHead>
                            {['Taxed sales, before tax', 'Sales without tax', 'Service charge', 'Tax', 'Cash rounding', 'Total'].map((h) => <TableHead key={h} className="text-right last:pr-4">{h}</TableHead>)}
                        </TableRow>
                    </TableHeader>
                    <TableBody>
                        {rows.map((r) => (
                            <TableRow key={r.month + r.store_id}>
                                <TableCell className="whitespace-nowrap pl-4 font-medium">{monthName(r.month)}</TableCell>
                                <TableCell>{r.store_name}</TableCell>
                                {figures(r).map((v, i) => <TableCell key={i} className="text-right tabular-nums last:pr-4">{formatMoney(v)}</TableCell>)}
                            </TableRow>
                        ))}
                        {rows.length === 0 && <TableRow><TableCell colSpan={8} className="py-12 text-center text-muted-foreground">No sales in this period.</TableCell></TableRow>}
                    </TableBody>
                    {rows.length > 1 && (
                        <TableFooter>
                            <TableRow>
                                <TableCell className="pl-4" colSpan={2}>Total (RM)</TableCell>
                                {figures(summary).map((v, i) => <TableCell key={i} className="text-right tabular-nums last:pr-4">{formatMoney(v)}</TableCell>)}
                            </TableRow>
                        </TableFooter>
                    )}
                </Table>
            </Card>
        </InventoryPage>
    );
}
