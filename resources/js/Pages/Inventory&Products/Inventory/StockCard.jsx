import { router } from '@inertiajs/react';
import { FileDown } from 'lucide-react';
import { Badge } from '@/Components/ui/badge';
import { Button } from '@/Components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/Components/ui/card';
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
import ProductCombobox from '@/Components/inventory/ProductCombobox';
import DatePicker from '@/Components/inventory/DatePicker';
import DocumentDialog from '@/Components/inventory/DocumentDialog';
import FormField from '@/Components/inventory/FormField';
import { DOC_TYPES, formatDate, formatMoney, formatQty } from '@/lib/format';
import { t } from '@/lib/i18n';

export default function StockCard({ products = [], filters, product, card }) {
    const apply = (patch) => {
        router.get(route('inventory.stockCard'), { ...filters, ...patch }, {
            preserveState: true,
            preserveScroll: true,
            replace: true,
        });
    };

    const unit = product?.product_unit ?? '';

    return (
        <InventoryPage
            title={t('Stock Card')}
            description={t('Every movement of a product with its running balance.')}
            backHref={route('inventory.index')}
            actions={card && (
                <Button variant="outline" asChild>
                    <a href={route('inventory.stockCard.pdf', filters)}>
                        <FileDown />
                        {t('Download PDF')}
                    </a>
                </Button>
            )}
        >
            <Card>
                <CardContent className="grid gap-4 pt-6 md:grid-cols-[2fr_1fr_1fr]">
                    <FormField label={t('Product')} htmlFor="product">
                        <ProductCombobox
                            id="product"
                            products={products}
                            value={filters.product_id}
                            onChange={(p) => apply({ product_id: p.id })}
                        />
                    </FormField>
                    <FormField label={t('From')} htmlFor="from">
                        <DatePicker id="from" value={filters.from} onChange={(v) => v && apply({ from: v })} />
                    </FormField>
                    <FormField label={t('To')} htmlFor="to">
                        <DatePicker id="to" value={filters.to} onChange={(v) => v && apply({ to: v })} />
                    </FormField>
                </CardContent>
            </Card>

            {!product && (
                <Card>
                    <CardContent className="py-16 text-center text-sm text-muted-foreground">
                        {t('Choose a product to see its stock card.')}
                    </CardContent>
                </Card>
            )}

            {product && card && (
                <>
                    <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
                        <Stat label={t('Opening balance')} value={card.opening} unit={unit} hint={t('Before {{from}}', { from: formatDate(filters.from) })} />
                        <Stat label={t('Total in')} value={card.total_in} unit={unit} prefix="+" />
                        <Stat label={t('Total out')} value={card.total_out} unit={unit} prefix="−" />
                        <Stat label={t('Closing balance')} value={card.closing} unit={unit} hint={t('As at {{to}}', { to: formatDate(filters.to) })} strong />
                    </div>

                    <Card>
                        <CardHeader>
                            <CardTitle>{product.product_name}</CardTitle>
                            <CardDescription>
                                {product.product_sku_code && <>{t('SKU {{product_sku_code}}', { product_sku_code: product.product_sku_code })}{' · '}</>}
                                {product.product_num_of_measure} {unit} · {formatDate(filters.from)} – {formatDate(filters.to)}
                            </CardDescription>
                        </CardHeader>
                        <Table>
                            <TableHeader>
                                <TableRow>
                                    <TableHead className="pl-6">{t('Date')}</TableHead>
                                    <TableHead>{t('Document')}</TableHead>
                                    <TableHead>{t('Party / Remarks')}</TableHead>
                                    <TableHead className="text-right">{t('In')}</TableHead>
                                    <TableHead className="text-right">{t('Out')}</TableHead>
                                    <TableHead className="text-right">{t('Unit cost')}</TableHead>
                                    <TableHead className="pr-6 text-right">{t('Balance')}</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                <TableRow className="bg-muted/40 hover:bg-muted/40">
                                    <TableCell className="pl-6">{formatDate(filters.from)}</TableCell>
                                    <TableCell colSpan={5} className="text-muted-foreground">{t('Opening balance')}</TableCell>
                                    <TableCell className="pr-6 text-right font-medium tabular-nums">{formatQty(card.opening)}</TableCell>
                                </TableRow>
                                {card.movements.map((m) => (
                                    <TableRow key={m.id}>
                                        <TableCell className="whitespace-nowrap pl-6">{formatDate(m.date)}</TableCell>
                                        <TableCell>
                                            {m.doc ? (
                                                <DocumentDialog
                                                    doc={m.doc}
                                                    trigger={(
                                                        <button type="button" className="font-medium underline-offset-4 hover:underline">
                                                            {m.doc_num}
                                                        </button>
                                                    )}
                                                />
                                            ) : (
                                                <span className="font-medium">{m.doc_num}</span>
                                            )}
                                            <div>
                                                <Badge variant="outline" className="mt-1 font-normal">
                                                    {DOC_TYPES[m.doc_type]?.short || m.doc_type}
                                                </Badge>
                                            </div>
                                        </TableCell>
                                        <TableCell className="max-w-xs">
                                            <div className="truncate">{m.party ? t(m.party) : '—'}</div>
                                            {m.remarks && <div className="truncate text-xs text-muted-foreground">{t(m.remarks)}</div>}
                                        </TableCell>
                                        <TableCell className="text-right tabular-nums">{m.in ? formatQty(m.in) : ''}</TableCell>
                                        <TableCell className="text-right tabular-nums">{m.out ? formatQty(m.out) : ''}</TableCell>
                                        <TableCell className="text-right tabular-nums text-muted-foreground">{formatMoney(m.unit_cost)}</TableCell>
                                        <TableCell className="pr-6 text-right font-medium tabular-nums">{formatQty(m.balance)}</TableCell>
                                    </TableRow>
                                ))}
                                {card.movements.length === 0 && (
                                    <TableRow>
                                        <TableCell colSpan={7} className="py-10 text-center text-muted-foreground">
                                            {t('No movements in this period.')}
                                        </TableCell>
                                    </TableRow>
                                )}
                            </TableBody>
                            <TableFooter>
                                <TableRow>
                                    <TableCell colSpan={3} className="pl-6">{t('Closing balance')}</TableCell>
                                    <TableCell className="text-right tabular-nums">{formatQty(card.total_in)}</TableCell>
                                    <TableCell className="text-right tabular-nums">{formatQty(card.total_out)}</TableCell>
                                    <TableCell />
                                    <TableCell className="pr-6 text-right font-semibold tabular-nums">{formatQty(card.closing)}</TableCell>
                                </TableRow>
                            </TableFooter>
                        </Table>
                    </Card>
                </>
            )}
        </InventoryPage>
    );
}

function Stat({ label, value, unit, hint, prefix = '', strong = false }) {
    return (
        <Card>
            <CardContent className="p-4">
                <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{label}</p>
                <p className={`mt-1 text-2xl tabular-nums ${strong ? 'font-bold' : 'font-semibold'}`}>
                    {value ? prefix : ''}{formatQty(value)}
                    <span className="ml-1 text-sm font-normal text-muted-foreground">{unit}</span>
                </p>
                {hint && <p className="mt-1 text-xs text-muted-foreground">{hint}</p>}
            </CardContent>
        </Card>
    );
}
