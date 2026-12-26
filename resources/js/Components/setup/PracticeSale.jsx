import { useState } from 'react';
import { CheckCircle2, Minus, Plus, ShoppingCart } from 'lucide-react';
import ProductTile from '@/Components/sales/ProductTile';
import WeightDialog from '@/Components/sales/WeightDialog';
import { Button } from '@/Components/ui/button';
import { Input } from '@/Components/ui/input';
import { Label } from '@/Components/ui/label';
import { formatKg, formatMoney, formatQty, isWeighed, productLabel } from '@/lib/format';
import { cn } from '@/lib/utils';
import { t } from '@/lib/i18n';

const round2 = (n) => Math.round((Number(n) + Number.EPSILON) * 100) / 100;
const PRACTICE_STOCK = 10; // so products without stock can still be practised with

const SAMPLES = [
    { id: 'sample-1', product_name: t('Iced Coffee'), product_price: 6.5, sold_by: 'unit', track_stock: true },
    { id: 'sample-2', product_name: t('Curry Puff'), product_price: 2, sold_by: 'unit', track_stock: true },
    { id: 'sample-3', product_name: t('Strawberries'), product_price: 30, sold_by: 'weight', track_stock: false },
];

const TIPS = [
    [t('Open it with your code'), t('Scan your code before selling, so the sale is recorded under your name. See and print codes in Settings → Members.')],
    [t('Find a product quickly'), t('Type its name in the search box or scan its barcode. On a computer, F2 jumps to the search box. On a phone, tap the camera icon.')],
    [t('Give a discount'), t('Enter it above the total, in RM or as a percentage.')],
    [t('Issue an invoice'), t('Tap the person icon in the cart, choose Issue invoice and enter the customer’s name. They can also pay later.')],
    [t('Correct a mistake'), t('Open Sales and void the cash sale. A store manager scans their code to approve, and the stock goes back.')],
];

/** The POS in small: the owner makes one sale with their own products. Nothing is sent to the server. */
export default function PracticeSale({ products, availableStock, paymentMethods, onAddProduct, onFinish }) {
    const items = products.length ? products : SAMPLES;
    const [cart, setCart] = useState({}); // product id -> quantity
    const [method, setMethod] = useState(paymentMethods[0] || 'Cash');
    const [tendered, setTendered] = useState('');
    const [weighing, setWeighing] = useState(null);
    const [completed, setCompleted] = useState(null);

    const stockOf = (p) => {
        if (!p.track_stock) return Infinity;
        const real = Number(availableStock[p.id] || 0);
        return real > 0 ? real : PRACTICE_STOCK;
    };
    const setQty = (p, qty) => setCart((c) => ({ ...c, [p.id]: Math.max(0, Math.min(stockOf(p), Math.round(qty * 1000) / 1000)) }));
    const add = (p) => (isWeighed(p) ? setWeighing(p) : setQty(p, (cart[p.id] || 0) + 1));

    const lines = items.filter((p) => cart[p.id] > 0).map((p) => ({ product: p, qty: cart[p.id], amount: round2(cart[p.id] * Number(p.product_price)) }));
    const total = round2(lines.reduce((sum, l) => sum + l.amount, 0));
    const isCash = method === 'Cash';
    const paid = isCash ? Number(tendered || 0) : total;
    const ready = lines.length > 0 && paid >= total;

    const stage = completed ? 3 : lines.length === 0 ? 0 : !ready ? 1 : 2;
    const lesson = [
        [t('Tap a product to put it in the cart'), t('Tap it again to add one more. Products sold by weight ask for the weight first.')],
        [t('Choose how the customer pays'), t('For cash, enter the amount they hand you. This sale is RM {{total}}.', { total: formatMoney(total) })],
        [t('Press Charge to finish the sale'), isCash ? t('Give back RM {{formatMoney}} in change.', { formatMoney: formatMoney(paid - total) }) : t('Check that the {{method}} payment has arrived before you press it.', { method })],
        [t('That is a complete sale'), t('On the real POS this also saves the cash sale, takes the stock out and lets you print.')],
    ][stage];

    const restart = () => { setCart({}); setTendered(''); setMethod(paymentMethods[0] || 'Cash'); setCompleted(null); };
    const focusRing = (on) => on && 'border-primary ring-1 ring-primary';

    return (
        <div className="space-y-4">
            <section className="overflow-hidden rounded-xl border bg-card shadow-sm">
                <div className="flex flex-col gap-1 border-b p-5 sm:px-6" aria-live="polite">
                    <h2 className="text-lg font-semibold">{lesson[0]}</h2>
                    <p className="text-sm text-muted-foreground">{lesson[1]}</p>
                    <p className="text-sm text-muted-foreground">
                        {t('This is practice. Nothing is saved and your stock does not change.')}
                        {products.length === 0 && (
                            <> {t('These are sample products.')} <button type="button" onClick={onAddProduct} className="font-medium text-foreground underline underline-offset-4">{t('Add your own')}</button></>
                        )}
                    </p>
                </div>

                {completed ? (
                    <div className="mx-auto max-w-sm space-y-5 p-6 text-center">
                        <CheckCircle2 className="mx-auto h-12 w-12" />
                        <dl className="space-y-2 rounded-lg border p-4 text-left text-sm">
                            <Row label={t('Total')} value={completed.total} />
                            <Row label={t(completed.method)} value={completed.paid} />
                            {completed.paid > completed.total && <Row label={t('Change')} value={completed.paid - completed.total} strong />}
                        </dl>
                        <div className="grid gap-2">
                            <Button size="lg" onClick={() => onFinish('pos')}>{t('Finish and open the POS')}</Button>
                            <Button variant="outline" onClick={() => onFinish('home')}>{t('Finish and go to Home')}</Button>
                            <Button variant="ghost" onClick={restart}>{t('Practise again')}</Button>
                        </div>
                    </div>
                ) : (
                    <div className="grid lg:grid-cols-[minmax(0,1fr)_360px]">
                        <div className="p-4 sm:p-5">
                            <div className={cn('grid grid-cols-2 gap-3 rounded-lg border border-transparent p-2 sm:grid-cols-3', focusRing(stage === 0))}>
                                {items.map((p) => (
                                    <ProductTile key={p.id} product={p} stock={stockOf(p)} inCart={cart[p.id] || 0} onAdd={() => add(p)} />
                                ))}
                            </div>
                        </div>

                        <div className="flex flex-col border-t bg-muted/30 lg:border-l lg:border-t-0">
                            <h3 className="border-b px-4 py-3 font-semibold">{t('Current sale')}</h3>
                            {lines.length === 0 ? (
                                <div className="flex min-h-32 flex-1 flex-col items-center justify-center gap-2 p-6 text-center text-sm text-muted-foreground">
                                    <ShoppingCart className="h-8 w-8" />{t('The cart is empty.')}
                                </div>
                            ) : (
                                <ul className="flex-1 divide-y">
                                    {lines.map(({ product: p, qty, amount }) => (
                                        <li key={p.id} className="space-y-2 px-4 py-3 text-sm">
                                            <p className="font-medium">{productLabel(p)}</p>
                                            <div className="flex items-center justify-between gap-2">
                                                {isWeighed(p) ? (
                                                    <div className="flex gap-2">
                                                        <Button variant="outline" size="sm" onClick={() => setWeighing(p)}>{formatKg(qty)} kg</Button>
                                                        <Button variant="ghost" size="sm" onClick={() => setQty(p, 0)}>{t('Remove')}</Button>
                                                    </div>
                                                ) : (
                                                    <div className="flex items-center rounded-md border bg-background">
                                                        <button type="button" className="flex h-8 w-8 items-center justify-center hover:bg-accent" onClick={() => setQty(p, qty - 1)} aria-label={t('One less {{product_name}}', { product_name: p.product_name })}><Minus className="h-3.5 w-3.5" /></button>
                                                        <span className="w-10 text-center tabular-nums">{formatQty(qty)}</span>
                                                        <button type="button" className="flex h-8 w-8 items-center justify-center hover:bg-accent disabled:opacity-40" disabled={qty + 1 > stockOf(p)} onClick={() => setQty(p, qty + 1)} aria-label={t('One more {{product_name}}', { product_name: p.product_name })}><Plus className="h-3.5 w-3.5" /></button>
                                                    </div>
                                                )}
                                                <span className="font-semibold tabular-nums">{formatMoney(amount)}</span>
                                            </div>
                                        </li>
                                    ))}
                                </ul>
                            )}

                            <div className="space-y-4 border-t p-4">
                                <div className="flex items-baseline justify-between">
                                    <span className="font-semibold">{t('Total')}</span>
                                    <span className="text-2xl font-bold tabular-nums">RM {formatMoney(total)}</span>
                                </div>
                                <div className={cn('-m-2 space-y-3 rounded-lg border border-transparent p-2', focusRing(stage === 1))}>
                                    <div className="grid grid-cols-2 gap-1.5">
                                        {paymentMethods.map((m) => (
                                            <button
                                                key={m}
                                                type="button"
                                                onClick={() => setMethod(m)}
                                                aria-pressed={method === m}
                                                className={cn('rounded-md border px-2 py-2 text-xs font-medium transition-colors', method === m ? 'border-primary bg-primary text-primary-foreground' : 'bg-background hover:bg-accent')}
                                            >
                                                {t(m)}
                                            </button>
                                        ))}
                                    </div>
                                    {isCash && (
                                        <div className="space-y-2">
                                            <Label htmlFor="practice-cash" className="text-xs text-muted-foreground">{t('Cash received')}</Label>
                                            <div className="flex gap-2">
                                                <Input id="practice-cash" type="number" inputMode="decimal" min="0" step="0.01" value={tendered} onChange={(e) => setTendered(e.target.value)} placeholder="0.00" className="bg-background text-right tabular-nums" />
                                                <Button variant="outline" disabled={!lines.length} onClick={() => setTendered(String(total))}>{t('Exact')}</Button>
                                            </div>
                                            <div className="flex justify-between text-sm">
                                                <span className="text-muted-foreground">{t('Change')}</span>
                                                <span className="font-semibold tabular-nums">
                                                    {tendered === '' || !lines.length ? '—' : paid < total ? t('Short {{formatMoney}}', { formatMoney: formatMoney(total - paid) }) : `RM ${formatMoney(paid - total)}`}
                                                </span>
                                            </div>
                                        </div>
                                    )}
                                </div>
                                <Button className="h-12 w-full text-base" disabled={!ready} onClick={() => setCompleted({ total, paid, method })}>
                                    {t('Charge RM {{total}}', { total: formatMoney(total) })}
                                </Button>
                            </div>
                        </div>
                    </div>
                )}
            </section>

            <section className="rounded-xl border p-5 sm:p-6">
                <h2 className="font-semibold">{t('Also on the real POS')}</h2>
                <dl className="mt-4 grid gap-x-8 gap-y-4 text-sm sm:grid-cols-2">
                    {TIPS.map(([title, text]) => (
                        <div key={title}>
                            <dt className="font-medium">{title}</dt>
                            <dd className="text-muted-foreground">{text}</dd>
                        </div>
                    ))}
                </dl>
            </section>

            {!completed && (
                <div className="flex justify-end">
                    <Button variant="ghost" onClick={() => onFinish('home')}>{t('Finish without practising')}</Button>
                </div>
            )}

            {weighing && (
                <WeightDialog
                    product={weighing}
                    initialKg={cart[weighing.id] || null}
                    maxKg={stockOf(weighing)}
                    onConfirm={(kg) => { setQty(weighing, kg); setWeighing(null); }}
                    onClose={() => setWeighing(null)}
                />
            )}
        </div>
    );
}

function Row({ label, value, strong = false }) {
    return (
        <div className={cn('flex items-baseline justify-between', strong && 'border-t pt-2')}>
            <dt className={strong ? 'font-medium' : 'text-muted-foreground'}>{label}</dt>
            <dd className={cn('tabular-nums', strong ? 'text-xl font-bold' : 'font-medium')}>RM {formatMoney(value)}</dd>
        </div>
    );
}
