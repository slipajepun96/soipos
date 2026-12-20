import { useState } from 'react';
import axios from 'axios';
import { ArrowLeft, Check, Loader2, Plus, Wallet, X } from 'lucide-react';
import { toast } from 'sonner';
import { Badge } from '@/Components/ui/badge';
import { Button } from '@/Components/ui/button';
import { confirmDialog } from '@/Components/ui/confirm-dialog';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/Components/ui/dialog';
import { formatMoney, formatQty } from '@/lib/format';
import { errorMessage } from '@/lib/notifications';
import { cn } from '@/lib/utils';

const clock = (iso) => new Date(iso).toLocaleTimeString('en-MY', { hour: 'numeric', minute: '2-digit' });

/** Restaurant tables at the POS. onOrder(table): take an order, no payment. onBill(table): take payment. */
export default function TablesDialog({ open, onOpenChange, tables, error, reload, onOrder, onBill }) {
    const [openId, setOpenId] = useState(null);
    const table = tables?.find((t) => t.id === openId);

    return (
        <Dialog open={open} onOpenChange={(o) => { if (!o) setOpenId(null); onOpenChange(o); }}>
            <DialogContent className="flex max-h-[92dvh] flex-col gap-4 sm:max-w-2xl">
                {table ? <TableStep key={table.id} table={table} reload={reload} onBack={() => setOpenId(null)} onOrder={onOrder} onBill={onBill} /> : (
                    <>
                        <DialogHeader>
                            <DialogTitle>Tables</DialogTitle>
                            <DialogDescription>Tap a table to take an order, see what is ordered or take payment.</DialogDescription>
                        </DialogHeader>
                        {error && <p role="status" className="text-sm text-destructive">{error}</p>}
                        {!tables ? !error && <Loader2 className="mx-auto my-10 h-5 w-5 animate-spin text-muted-foreground" aria-label="Loading" />
                            : tables.length === 0 ? <p className="py-10 text-center text-sm text-muted-foreground">No tables yet. A manager can add them in Settings, under Tables.</p> : (
                                <div className="-mx-2 grid min-h-0 grid-cols-2 gap-3 overflow-y-auto px-2 pb-1 sm:grid-cols-4">
                                    {tables.map((t) => <Tile key={t.id} table={t} onClick={() => setOpenId(t.id)} />)}
                                </div>
                            )}
                    </>
                )}
            </DialogContent>
        </Dialog>
    );
}

function Tile({ table, onClick }) {
    const busy = table.items.length > 0;

    return (
        <button type="button" onClick={onClick} className={cn('flex min-h-28 flex-col rounded-lg border p-3 text-left transition-colors', busy ? 'border-primary bg-primary/10' : 'hover:bg-accent')}>
            <span className="truncate text-2xl font-bold">{table.name}</span>
            {busy ? (
                <>
                    <span className="font-semibold tabular-nums">RM {formatMoney(table.total)}</span>
                    <span className="text-xs text-muted-foreground">since {clock(table.opened_at)}</span>
                    {table.to_serve > 0 && <Badge className="mt-auto self-start">{table.to_serve} to serve</Badge>}
                </>
            ) : <span className="text-sm text-muted-foreground">Free</span>}
        </button>
    );
}

function TableStep({ table, reload, onBack, onOrder, onBill }) {
    const [busy, setBusy] = useState('');
    const act = async (item, name, data) => {
        setBusy(item.id);
        try {
            await axios.post(route(name, item.id), data);
            await reload();
        } catch (e) {
            toast.error('Not changed', { description: errorMessage(e) });
            reload();
        } finally {
            setBusy('');
        }
    };
    const remove = async (item) => {
        if (await confirmDialog({ title: `Take ${item.name} off table ${table.name}?`, description: 'The customer is not charged for it.', confirmLabel: 'Take off' })) act(item, 'pos.tables.remove', {});
    };

    return (
        <>
            <DialogHeader>
                <div className="flex items-center gap-2">
                    <Button variant="ghost" size="icon" className="-ml-2 h-8 w-8" onClick={onBack} aria-label="All tables"><ArrowLeft /></Button>
                    <DialogTitle className="text-xl">Table {table.name}</DialogTitle>
                </div>
                <DialogDescription>{table.items.length ? `Open since ${clock(table.opened_at)}. Tap the circle when an item is served.` : 'Nothing ordered yet.'}</DialogDescription>
            </DialogHeader>
            {table.items.length > 0 && (
                <ul className="-mx-2 min-h-0 divide-y overflow-y-auto border-y px-2">
                    {table.items.map((item) => (
                        <li key={item.id} className="flex items-start gap-3 py-2.5 text-sm">
                            <button
                                type="button"
                                disabled={busy === item.id}
                                onClick={() => act(item, 'pos.tables.serve', { served: !item.served })}
                                className={cn('mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full border-2', item.served ? 'border-primary bg-primary text-primary-foreground' : 'border-input hover:border-primary')}
                                aria-label={`${item.name}: ${item.served ? 'served' : 'not served yet'}`}
                                aria-pressed={item.served}
                            >
                                {item.served && <Check className="h-4 w-4" />}
                            </button>
                            <div className="min-w-0 flex-1">
                                <p className={cn('font-medium', item.served && 'text-muted-foreground')}>{formatQty(item.quantity)} × {item.name}</p>
                                {item.note && <p className="font-medium text-primary">{item.note}</p>}
                                <p className="text-xs text-muted-foreground">{clock(item.ordered_at)} · {item.ordered_by ?? 'QR code'}</p>
                            </div>
                            <span className="tabular-nums">{formatMoney(item.quantity * item.unit_price)}</span>
                            <button type="button" disabled={busy === item.id} onClick={() => remove(item)} className="rounded p-1 text-muted-foreground hover:text-destructive" aria-label={`Take off ${item.name}`}><X className="h-4 w-4" /></button>
                        </li>
                    ))}
                </ul>
            )}
            <div className="grid gap-2 sm:grid-cols-2">
                <Button variant={table.items.length ? 'outline' : 'default'} className="h-12 text-base" onClick={() => onOrder(table)}><Plus />{table.items.length ? 'Add to the order' : 'Take an order'}</Button>
                {table.items.length > 0 && <Button className="h-12 text-base" onClick={() => onBill(table)}><Wallet />Take payment RM {formatMoney(table.total)}</Button>}
            </div>
        </>
    );
}
