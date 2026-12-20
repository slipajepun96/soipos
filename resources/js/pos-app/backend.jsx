import { useEffect, useState } from 'react';
import axios from 'axios';
import { format } from 'date-fns';
import { CloudOff, Loader2, Printer, RefreshCw, ScanFace } from 'lucide-react';
import { toast } from 'sonner';
import { attachProofToNewSale } from '@/Components/sales/PaymentProof';
import { Button } from '@/Components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/Components/ui/dialog';
import { formatMoney, isWeighed, productLabel } from '@/lib/format';
import { withLoading } from '@/lib/loading';
import { openBlob } from '@/lib/native';
import { errorMessage } from '@/lib/notifications';
import { quote } from '@/lib/tax';
import { biometricStatus, offerBiometric, removeBiometric, unlockWithBiometric } from './biometric';
import { getPrinter, printFile, printerError } from './printer';
import { receiptImage } from './receipt';
import { API, route } from './routes';
import { TIMEOUT, forgetSale, get, isStale, isUnreachable, keepSale, lockPos, notOurAnswer, scanSeller, sync, toDataUrl, usePosStore } from './store';

/** The app's version of lib/posBackend.js: sales are first saved on the phone, then sent. */

const round2 = (n) => Math.round((Number(n) + Number.EPSILON) * 100) / 100;

/** Like crypto.randomUUID(), which older phones do not have on the app's own address. */
function newUuid() {
    const b = crypto.getRandomValues(new Uint8Array(16));
    b[6] = (b[6] & 0x0f) | 0x40;
    b[8] = (b[8] & 0x3f) | 0x80;
    return [...b].map((v) => v.toString(16).padStart(2, '0')).join('').replace(/^(.{8})(.{4})(.{4})(.{4})/, '$1-$2-$3-$4-');
}

// An invoice that got no answer may have been saved: trying the same one again must not make a second.
let lastInvoice = { key: '', uuid: '' };

async function issueInvoice(payload, proof) {
    const key = JSON.stringify(payload);
    if (lastInvoice.key !== key) lastInvoice = { key, uuid: newUuid() };
    try {
        const { data } = await axios.post(`${API}/sales`, { ...payload, client_uuid: lastInvoice.uuid }, { timeout: TIMEOUT * 2 });
        if (!data?.sale?.id) throw notOurAnswer();
        lastInvoice = { key: '', uuid: '' };
        if (proof) await attachProofToNewSale(data.sale, proof);
        return data.sale;
    } catch (error) {
        if (isUnreachable(error)) throw new Error('An invoice needs an internet connection. Try again when it is back, or make it a cash sale.');
        throw error;
    }
}

export async function checkout(payload, proof) {
    const { data, seller, session, online, blocked, signedOut } = get();
    if (signedOut) throw new Error('You are signed out. Sign in again and retry.');
    if (blocked || isStale()) throw new Error(blocked || 'Connect to the internet to continue selling.');
    if (payload.document_type === 'invoice') return issueInvoice(payload, proof);

    const uuid = newUuid();
    const now = new Date();
    const entry = {
        uuid,
        state: 'sending',
        error: '',
        sold_at: now.toISOString(),
        store_id: data.store.id,
        store_name: data.store.name,
        token: session.token,
        seller,
        proof: proof ? await toDataUrl(proof) : null,
        sale: describe(payload, data, seller, { uuid, now }),
    };
    entry.payload = {
        ...payload,
        client_uuid: uuid,
        offline: true,
        sold_at: entry.sold_at,
        reference: entry.sale.receipt_no,
        seller: { id: seller.id, key: seller.key },
        tax: data.tax,
        items: entry.sale.items.map(({ product_id, name, quantity, unit_price, tax_rate }) => ({ product_id, name, quantity, unit_price, tax_rate })),
    };
    await keepSale(entry); // before anything else: from here on it cannot get lost

    if (online && navigator.onLine) {
        try {
            const response = await axios.post(`${API}/sales`, { ...payload, client_uuid: uuid }, { timeout: TIMEOUT });
            if (!response.data?.sale?.id) throw notOurAnswer();
            await forgetSale(uuid);
            if (proof) await attachProofToNewSale(response.data.sale, proof);
            return response.data.sale;
        } catch (error) {
            // Refused (out of stock, locked, ...): there is no sale. Any other failure: keep it and go on.
            if (error.response && !isUnreachable(error) && error.response.status < 500 && error.response.status !== 429) {
                await forgetSale(uuid);
                if ([401, 402, 403, 423].includes(error.response.status)) sync();
                throw error;
            }
        }
    }
    await keepSale({ ...entry, state: 'waiting' });
    sync();
    return entry.sale;
}

/** The sale as the server would return it, for the screen and the receipt. */
function describe(payload, data, seller, { uuid, now }) {
    const { tax } = data;
    const products = new Map(data.products.map((p) => [p.id, p]));
    const items = payload.items.map((item) => {
        const product = products.get(item.product_id);
        return {
            ...item,
            name: product ? productLabel(product) : 'Product',
            weighed: Boolean(product && isWeighed(product)),
            tax_rate: Number(product?.tax_percent ?? tax.rate ?? 0),
            line_total: round2(item.quantity * item.unit_price),
        };
    });
    const sums = quote(items.map((i) => ({ amount: i.line_total, rate: i.tax_rate })), { discount: payload.discount, serviceCharge: payload.service_charge, settings: tax });
    const total = payload.expected_total;
    const tendered = payload.amount_tendered ?? total;

    return {
        id: uuid,
        offline: true,
        document_type: 'receipt',
        receipt_no: `T-${uuid.slice(0, 8).toUpperCase()}`,
        created_at: now.toISOString(),
        cashier_name: seller?.name,
        customer_name: payload.customer_name,
        items,
        subtotal: sums.subtotal,
        discount: sums.discount,
        service_charge: sums.serviceCharge,
        service_charge_rate: tax.service_charge_rate,
        tax_name: tax.enabled ? tax.name : null,
        tax_reg_no: tax.enabled ? tax.reg_no : null,
        tax_inclusive: tax.inclusive,
        tax_lines: sums.taxLines,
        rounding: round2(total - sums.total),
        total,
        payment_method: payload.payment_method,
        payment_reference: payload.payment_reference,
        payment_status: 'paid',
        amount_paid: total,
        amount_tendered: tendered,
        change_due: round2(tendered - total),
        balance_due: 0,
    };
}

export const refreshStock = () => { sync(); };

export async function unlock(code, { onFinish } = {}) {
    const known = await scanSeller(code);
    if (known) toast.success(`Sales are now recorded under ${get().seller.name}.`);
    else toast.error('This is not the code of anyone in this store.', { description: get().online ? undefined : 'A card printed since the last connection works after you are back online.' });
    onFinish?.();
    if (known) offerBiometric(setUpBiometric);
    setUpBiometric = false;
}

export const lock = () => { lockPos(); };

let setUpBiometric = false; // turn it on after the next scan

/** Face ID / Touch ID on the lock screen, for the account signed in on this iPhone or iPad. */
export function BiometricUnlock() {
    const { data } = usePosStore();
    const [status, setStatus] = useState(null);
    const [busy, setBusy] = useState(false);
    const [setup, setSetup] = useState(false);
    const check = () => biometricStatus().then(setStatus);

    useEffect(() => {
        setUpBiometric = false;
        check();
        const onShow = () => { if (!document.hidden) check(); }; // may have changed in the phone's settings
        document.addEventListener('visibilitychange', onShow);
        return () => document.removeEventListener('visibilitychange', onShow);
    }, []);

    if (!status?.available) return null;

    const open = async () => {
        setBusy(true);
        if (!(await unlockWithBiometric(status.name))) {
            setBusy(false);
            check();
        }
    };
    const link = 'font-medium text-foreground underline underline-offset-4';

    return (
        <div className="space-y-3 text-sm text-muted-foreground">
            {status.enrolled ? (
                <>
                    <Button type="button" className="h-12 w-full text-base" disabled={busy} onClick={open}>
                        {busy ? <Loader2 className="animate-spin" /> : <ScanFace />}Open with {status.name}
                    </Button>
                    <p>Sells as {data.user.name}. <button type="button" className={link} onClick={async () => { await removeBiometric(); check(); }}>Turn off {status.name}</button></p>
                </>
            ) : setup ? (
                <p role="status">Scan the card of {data.user.name} once to turn on {status.name}.</p>
            ) : (
                <button type="button" className={link} onClick={() => { setUpBiometric = true; setSetup(true); }}>Set up {status.name}</button>
            )}
        </div>
    );
}

export async function voidSale(sale, { reason, code }, { onSuccess, onError, onFinish }) {
    try {
        const { data } = await axios.post(`${API}/sales/${sale.id}/void`, { reason, manager_code: code }, { timeout: TIMEOUT * 2 });
        toast.success(data.message);
        sync();
        onSuccess?.();
    } catch (error) {
        const bag = error.response?.data?.errors;
        onError?.(bag ? Object.fromEntries(Object.entries(bag).map(([k, v]) => [k, [v].flat()[0]])) : { reason: errorMessage(error) });
    } finally {
        onFinish?.();
    }
}

const receiptFile = async (sale, paper) => {
    if (sale.offline) return receiptImage(sale, get().data.shop, paper);
    const { data } = await axios.get(route('sales.receipt', sale.id), { params: { paper }, responseType: 'blob', timeout: TIMEOUT * 3 });
    return data;
};

/** Opens in the phone's viewer, which prints and shares. */
const viewReceipt = async (sale) => openBlob(await receiptFile(sale), `${sale.receipt_no}.${sale.offline ? 'png' : 'pdf'}`);

/** Straight to the Bluetooth printer when one is set up, otherwise the phone's viewer. */
export async function printReceipt(sale) {
    const printer = getPrinter();
    if (!printer) return viewReceipt(sale);
    const file = await receiptFile(sale, printer.paper);
    try {
        await printFile(file, printer);
        toast.success(`${sale.receipt_no} sent to the printer`);
    } catch (error) {
        toast.error('Not printed', {
            description: `The sale is saved. ${printerError(error)}`,
            duration: 10000,
            action: { label: 'Open', onClick: () => viewReceipt(sale).catch((e) => toast.error('Could not open the receipt', { description: errorMessage(e) })) },
        });
    }
    return undefined;
}

export { PrinterChoice } from './PrinterSetup';

const sales = (n) => `${n} sale${n === 1 ? '' : 's'}`;

/** Above the products, only while something needs to be known. */
export function PosStatus() {
    const { online, queue, sending } = usePosStore();
    const [open, setOpen] = useState(false);
    const waiting = queue.filter((s) => s.state === 'waiting');
    const refused = waiting.some((s) => s.error);
    if (online && waiting.length === 0) return null;

    return (
        <>
            <div className={`flex items-center gap-3 rounded-lg border px-3 py-2 text-sm ${refused ? 'border-destructive/50 text-destructive' : 'border-amber-200 bg-amber-50 text-amber-900'}`} role="status">
                {online ? <RefreshCw className="h-4 w-4 shrink-0" /> : <CloudOff className="h-4 w-4 shrink-0" />}
                <p className="min-w-0 flex-1">
                    {refused ? `${sales(waiting.filter((s) => s.error).length)} could not be sent.`
                        : online ? `${sales(waiting.length)} waiting to be sent.`
                            : waiting.length ? `No connection. ${sales(waiting.length)} saved on this device.`
                                : 'No connection. You can keep selling.'}
                </p>
                {waiting.length > 0 && <button type="button" onClick={() => setOpen(true)} className="shrink-0 font-medium underline underline-offset-4">View</button>}
            </div>
            <Dialog open={open && waiting.length > 0} onOpenChange={setOpen}>
                <DialogContent className="flex max-h-[90dvh] flex-col sm:max-w-lg">
                    <DialogHeader>
                        <DialogTitle>Sales on this device</DialogTitle>
                        <DialogDescription>They are sent by themselves when the connection is back. Do not delete the app before then.</DialogDescription>
                    </DialogHeader>
                    <ul className="-mx-2 min-h-0 divide-y overflow-y-auto px-2">
                        {waiting.map(({ uuid, sale, error, saved }) => (
                            <li key={uuid} className="flex items-center gap-2 py-3 text-sm">
                                <div className="min-w-0 flex-1">
                                    <p className="truncate font-medium">{sale.receipt_no}</p>
                                    <p className="truncate text-xs text-muted-foreground">{[format(new Date(sale.created_at), 'dd/MM HH:mm'), sale.payment_method, sale.cashier_name].filter(Boolean).join(' · ')}</p>
                                    {saved && <p className="text-xs text-muted-foreground">Sent. Its payment proof photo is still waiting.</p>}
                                    {error && <p className="text-xs text-destructive">{error}</p>}
                                </div>
                                <span className="font-semibold tabular-nums">RM {formatMoney(sale.total)}</span>
                                <Button variant="ghost" size="icon" aria-label={`Print ${sale.receipt_no}`}
                                    onClick={() => withLoading(printReceipt(sale)).catch((e) => toast.error('Not printed', { description: errorMessage(e) }))}><Printer /></Button>
                            </li>
                        ))}
                    </ul>
                    <Button onClick={sync} disabled={sending}>{sending ? <Loader2 className="animate-spin" /> : <RefreshCw />}Send now</Button>
                </DialogContent>
            </Dialog>
        </>
    );
}
