import { useState } from 'react';
import { router, usePoll } from '@inertiajs/react';
import { CheckCircle2, Loader2, Minus, Plus } from 'lucide-react';
import { PublicShell } from '@/Components/preorders/PublicShell';
import { Alert, AlertDescription } from '@/Components/ui/alert';
import { Button } from '@/Components/ui/button';
import { Card, CardContent } from '@/Components/ui/card';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/Components/ui/dialog';
import { Input } from '@/Components/ui/input';
import { formatMoney, formatQty } from '@/lib/format';
import { cn } from '@/lib/utils';
import { newUuid } from '@/lib/uuid';
import { t } from '@/lib/i18n';

const MAX = 50;

/** The page behind a table's QR code: their table, what they ordered so far, and the menu to order (more). */
export default function TableOrder({ token, table, shop, menu, order }) {
    const [cart, setCart] = useState({}); // product id => { quantity, note }
    const [batch, setBatch] = useState(newUuid); // sending the same order again after a bad connection adds it once
    const [reviewing, setReviewing] = useState(false);
    const [sending, setSending] = useState(false);
    const [sent, setSent] = useState(false);
    const [error, setError] = useState('');
    usePoll(15000, { only: ['order'] }); // others at the table order too, and dishes get served

    const items = menu.flatMap((c) => c.items);
    const chosen = items.filter((i) => cart[i.id]?.quantity > 0);
    const count = chosen.reduce((n, i) => n + cart[i.id].quantity, 0);
    const total = chosen.reduce((sum, i) => sum + cart[i.id].quantity * i.price, 0);
    const change = (id, values) => { setCart((c) => ({ ...c, [id]: { quantity: 0, note: '', ...c[id], ...values } })); setSent(false); };
    const step = (item, by) => change(item.id, { quantity: Math.max(0, Math.min(MAX, item.left ?? MAX, (cart[item.id]?.quantity ?? 0) + by)) });

    const send = () => router.post(route('table.order', token), {
        batch, items: chosen.map((i) => ({ product_id: i.id, quantity: cart[i.id].quantity, note: cart[i.id].note || null })),
    }, {
        preserveState: true,
        onStart: () => { setSending(true); setError(''); },
        onSuccess: () => { setCart({}); setBatch(newUuid()); setReviewing(false); setSent(true); window.scrollTo({ top: 0 }); },
        onError: (errors) => setError(Object.values(errors)[0]),
        onFinish: () => setSending(false),
    });

    return (
        <PublicShell
            title={t('Table {{table}}', { table })}
            shop={shop}
            footer={count > 0 && (
                <div className="sticky bottom-0 border-t bg-background/95 backdrop-blur">
                    <div className="mx-auto flex max-w-xl items-center justify-between gap-3 px-4 pt-3 pb-safe-bar">
                        <div>
                            <p className="text-xs text-muted-foreground">{t('{{count}} items, not sent yet', { count })}</p>
                            <p className="text-lg font-semibold tabular-nums">RM {formatMoney(total)}</p>
                        </div>
                        <Button size="lg" onClick={() => { setError(''); setReviewing(true); }}>{t('Check and order')}</Button>
                    </div>
                </div>
            )}
        >
            <div className="rounded-xl bg-primary p-5 text-primary-foreground">
                <p className="text-sm opacity-80">{t('You are at table')}</p>
                <h1 className="break-words text-4xl font-bold">{table}</h1>
                {!order && <p className="mt-2 text-sm opacity-90">{t('Choose from the menu and send your order. Pay when you are done.')}</p>}
            </div>

            {sent && (
                <p role="status" className="flex items-center gap-2 rounded-xl border border-primary bg-primary/10 p-4 font-medium text-primary">
                    <CheckCircle2 className="h-5 w-5 shrink-0" />{t('We got your order. You can add more any time.')}
                </p>
            )}

            {order && (
                <Card>
                    <CardContent className="space-y-3 p-5 text-sm">
                        <h2 className="text-base font-semibold">{t('Ordered so far')}</h2>
                        <ul className="space-y-2">
                            {order.items.map((i) => (
                                <li key={i.id} className="flex justify-between gap-3">
                                    <span className="min-w-0">
                                        {formatQty(i.quantity)} × {i.name}
                                        <span className={cn('block text-xs', i.served ? 'text-muted-foreground' : 'font-medium text-primary')}>{i.served ? t('Served') : t('Being prepared')}{i.note ? ` · ${i.note}` : ''}</span>
                                    </span>
                                    <span className="tabular-nums">{formatMoney(i.amount)}</span>
                                </li>
                            ))}
                        </ul>
                        <div className="space-y-1 border-t pt-3">
                            {order.service_charge > 0 && <Row label={t('Service charge')} value={order.service_charge} />}
                            {order.tax > 0 && <Row label={order.tax_name} value={order.tax} />}
                            <p className="flex justify-between text-lg font-bold"><span>{t('Total now')}</span><span className="tabular-nums">RM {formatMoney(order.total)}</span></p>
                            <p className="text-xs text-muted-foreground">{t('Pay at the counter or ask our staff.')}</p>
                        </div>
                    </CardContent>
                </Card>
            )}

            <h2 className="pt-2 text-lg font-semibold">{order ? t('Order more') : t('Menu')}</h2>
            {menu.length > 1 && (
                <nav className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1" aria-label={t('Menu sections')}>
                    {menu.map((c, i) => <a key={c.name} href={`#menu-${i}`} className="shrink-0 rounded-full border bg-background px-4 py-1.5 text-sm font-medium">{c.name}</a>)}
                </nav>
            )}
            {items.length === 0 && <p className="py-10 text-center text-sm text-muted-foreground">{t('The menu is empty. Please ask our staff.')}</p>}
            {menu.map((c, n) => (
                <section key={c.name} id={`menu-${n}`} className="scroll-mt-4">
                    <Card>
                        <CardContent className="divide-y p-0">
                            <h3 className="px-5 pb-2 pt-4 font-semibold">{c.name}</h3>
                            {c.items.map((item) => <MenuItem key={item.id} item={item} quantity={cart[item.id]?.quantity ?? 0} step={step} />)}
                        </CardContent>
                    </Card>
                </section>
            ))}

            <Dialog open={reviewing && chosen.length > 0} onOpenChange={setReviewing}>
                <DialogContent className="flex max-h-[90dvh] flex-col sm:max-w-md">
                    <DialogHeader>
                        <DialogTitle>{t('Send this order?')}</DialogTitle>
                        <DialogDescription>{t('For table {{table}}. The kitchen starts right away.', { table })}</DialogDescription>
                    </DialogHeader>
                    <ul className="-mx-2 min-h-0 space-y-4 overflow-y-auto px-2 py-1">
                        {chosen.map((i) => (
                            <li key={i.id} className="space-y-2">
                                <div className="flex justify-between gap-3 text-sm font-medium"><span>{cart[i.id].quantity} × {i.name}</span><span className="tabular-nums">{formatMoney(cart[i.id].quantity * i.price)}</span></div>
                                <Input value={cart[i.id].note} maxLength={200} onChange={(e) => change(i.id, { note: e.target.value })} placeholder={t('Note, e.g. less spicy')} aria-label={t('Note for {{name}}', { name: i.name })} />
                            </li>
                        ))}
                    </ul>
                    {error && <Alert variant="destructive"><AlertDescription>{error}</AlertDescription></Alert>}
                    <Button size="lg" className="h-12 text-base" disabled={sending} onClick={send}>{sending && <Loader2 className="animate-spin" />}{t('Send order RM {{total}}', { total: formatMoney(total) })}</Button>
                </DialogContent>
            </Dialog>
        </PublicShell>
    );
}

const Row = ({ label, value }) => <p className="flex justify-between text-muted-foreground"><span>{label}</span><span className="tabular-nums">{formatMoney(value)}</span></p>;

function MenuItem({ item, quantity, step }) {
    const soldOut = item.left !== null && item.left < 1;

    return (
        <div className={cn('flex items-center gap-3 px-5 py-3', soldOut && 'opacity-50')}>
            {item.image && <img src={item.image} alt="" loading="lazy" className="h-16 w-16 shrink-0 rounded-md object-cover" />}
            <div className="min-w-0 flex-1">
                <p className="font-medium leading-snug">{item.name}</p>
                {item.description && <p className="line-clamp-2 text-xs text-muted-foreground">{item.description}</p>}
                <p className="text-sm tabular-nums">{soldOut ? t('Sold out') : `RM ${formatMoney(item.price)}`}</p>
            </div>
            {!soldOut && (
                <div className="flex shrink-0 items-center gap-1">
                    {quantity > 0 && (
                        <>
                            <Button type="button" variant="outline" size="icon" className="h-10 w-10" onClick={() => step(item, -1)} aria-label={t('Fewer {{name}}', { name: item.name })}><Minus /></Button>
                            <span className="w-8 text-center text-lg font-semibold tabular-nums">{quantity}</span>
                        </>
                    )}
                    <Button type="button" variant={quantity ? 'default' : 'outline'} size="icon" className="h-10 w-10" disabled={quantity >= Math.min(MAX, item.left ?? MAX)} onClick={() => step(item, 1)} aria-label={t('Add {{name}}', { name: item.name })}><Plus /></Button>
                </div>
            )}
        </div>
    );
}
