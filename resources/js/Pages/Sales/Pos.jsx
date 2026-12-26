import { cloneElement, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Head, Link, usePage } from '@inertiajs/react';
import axios from 'axios';
import { toast } from 'sonner';
import { confirmDialog } from '@/Components/ui/confirm-dialog';
import { errorMessage } from '@/lib/notifications';
import { PosStatus, PrinterChoice, checkout, lock, printReceipt as printSaleReceipt, refreshStock, unlock, useOnline } from '@/lib/posBackend';
import {
    ArrowLeft,
    Banknote,
    Camera,
    CalendarDays,
    Check,
    Clock,
    FileText,
    CheckCircle2,
    ChevronUp,
    CreditCard,
    History,
    PackageCheck,
    Landmark,
    Loader2,
    LockKeyhole,
    Minus,
    Plus,
    Printer,
    QrCode,
    Scale,
    ScanBarcode,
    Search,
    ShoppingCart,
    Store,
    Smartphone,
    Trash2,
    UserRound,
    UtensilsCrossed,
    X,
} from 'lucide-react';
import AuthenticatedLayout from '@/Layouts/AuthenticatedLayout';
import { Button } from '@/Components/ui/button';
import { Input } from '@/Components/ui/input';
import { Label } from '@/Components/ui/label';
import { Badge } from '@/Components/ui/badge';
import { Alert, AlertDescription } from '@/Components/ui/alert';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/Components/ui/dialog';
import { Popover, PopoverContent, PopoverTrigger } from '@/Components/ui/popover';
import { Drawer, DrawerContent, DrawerDescription, DrawerHeader, DrawerTitle } from '@/Components/ui/drawer';
import CollectPreorderDialog from '@/Components/preorders/CollectPreorderDialog';
import BarcodeScannerDialog from '@/Components/sales/BarcodeScannerDialog';
import { formatDate, formatKg, formatMoney, formatQty, formatUnits, isWeighed, productLabel, wholeUnits } from '@/lib/format';
import ProductTile from '@/Components/sales/ProductTile';
import WeightDialog from '@/Components/sales/WeightDialog';
import TablesDialog from '@/Components/sales/TablesDialog';
import TodaySalesDialog from '@/Components/sales/TodaySalesDialog';
import { isAccessCode, isCashier } from '@/lib/roles';
import { addQuotes, cashRounding, cashTotal, percent, quote, taxRows } from '@/lib/tax';
import { closePayWindow, preparePayWindow, showPayWindow } from '@/lib/payWindow';
import { useTables } from '@/lib/useTables';
import { newUuid } from '@/lib/uuid';
import { cn } from '@/lib/utils';
import ChipPayDialog from '@/Components/sales/ChipPayDialog';
import DuitNowQr from '@/Components/sales/DuitNowQr';
import BankDetails from '@/Components/sales/BankDetails';
import { PaymentProofInput, PROOF_METHODS } from '@/Components/sales/PaymentProof';
import { Trans, t } from '@/lib/i18n';

const CART_KEY = 'soipos.pos.cart';
const EVENT_KEY = 'soipos.pos.event';
const CHIP_KEY = 'soipos.pos.chip'; // the payment being waited for, in case the page closes
const TABLE_KEY = 'soipos.pos.table'; // the restaurant table the cart is for
const METHOD_ICONS = { Cash: Banknote, Card: CreditCard, 'E-Wallet': Smartphone, 'Bank Transfer': Landmark };

const round2 = (n) => Math.round((Number(n) + Number.EPSILON) * 100) / 100;

function rememberPayment(id) {
    try {
        if (id) window.localStorage.setItem(CHIP_KEY, id);
        else window.localStorage.removeItem(CHIP_KEY);
    } catch { /* storage unavailable */ }
}

function loadCart(key = CART_KEY) {
    try {
        const saved = JSON.parse(window.localStorage.getItem(key) || '[]');
        return Array.isArray(saved) ? saved.filter((l) => !l.option).map((l) => ({ ...l, key: l.table_items ? l.key : l.product_id })) : [];
    } catch {
        return [];
    }
}

function loadTable() {
    try { return JSON.parse(window.localStorage.getItem(TABLE_KEY) || 'null'); } catch { return null; }
}

/** Suggested cash notes for quick tender: exact, then rounded up to common notes. */
function cashSuggestions(total) {
    if (total <= 0) return [];
    const values = [total, ...[1, 5, 10, 20, 50, 100].map((n) => Math.ceil(total / n) * n)];
    return [...new Set(values.map(round2))].filter((v) => v >= total).slice(0, 5);
}

export default function Pos({ products = [], categories = [], availableStock = {}, paymentMethods = [], events = [], duitnowQr = null, chipQr = false, bankAccount = null, joint = null, tax = {}, business = true, restaurant = false }) {
    const { auth, seller } = usePage().props;
    const posOnly = isCashier(auth.user);
    const [todayOpen, setTodayOpen] = useState(false);
    const searchRef = useRef(null);
    // Phones get a short search placeholder so it is not cut off.
    const [isPhone] = useState(() => typeof window !== 'undefined' && window.matchMedia('(max-width: 639px)').matches);
    const [query, setQuery] = useState('');
    const [category, setCategory] = useState('all');
    // Joint event POS (host selling for partner stores too): its own cart, store per line.
    const cartKey = joint ? `${CART_KEY}.joint.${joint.event.id}` : CART_KEY;
    const storeById = useMemo(() => Object.fromEntries((joint?.stores ?? []).map((st) => [st.id, st])), [joint]);
    const [storeFilter, setStoreFilter] = useState('all');
    const [cart, setCart] = useState(() => loadCart(cartKey));
    // Restaurant: { id, name, mode }. 'order' sends the cart to the table without payment, 'bill' takes payment for it.
    const [table, setTable] = useState(() => (restaurant && !joint ? loadTable() : null));
    const ordering = table?.mode === 'order';
    const [tablesOpen, setTablesOpen] = useState(false);
    const sentOrder = useRef({ key: '', batch: '' });
    const [customer, setCustomer] = useState({ name: '', company: '', phone: '', email: '', address: '' });
    const [docType, setDocType] = useState('receipt'); // receipt | invoice
    const [payLater, setPayLater] = useState(false);
    const [showCustomer, setShowCustomer] = useState(false);
    const [discountValue, setDiscountValue] = useState('');
    const [discountMode, setDiscountMode] = useState('amount'); // amount | percent
    const [serviceCharge, setServiceCharge] = useState(true); // switched off per sale, e.g. a takeaway
    const [method, setMethod] = useState(paymentMethods[0] || 'Cash');
    const [tendered, setTendered] = useState('');
    const [reference, setReference] = useState('');
    const [proof, setProof] = useState(null); // photo of the customer's transfer success screen
    const [errors, setErrors] = useState([]);
    const [notice, setNotice] = useState('');
    const [processing, setProcessing] = useState(false);
    const [completed, setCompleted] = useState(null);
    const [payment, setPayment] = useState(null); // a DuitNow QR being paid through CHIP
    const [paidOtherwise, setPaidOtherwise] = useState(false); // an e-wallet without CHIP, e.g. the printed QR
    const online = useOnline();
    const tables = useTables(restaurant && !joint && online);
    const toServe = (tables.tables ?? []).reduce((n, t) => n + t.to_serve, 0);
    const [mobileCartOpen, setMobileCartOpen] = useState(false);
    // ?collect=<order id> (from a pre-order session page) opens the collect dialog on that order.
    const [collectOrderId, setCollectOrderId] = useState(() => new URLSearchParams(window.location.search).get('collect'));
    const [collectOpen, setCollectOpen] = useState(() => !!new URLSearchParams(window.location.search).get('collect'));
    const [eventId, setEventId] = useState(() => {
        try { return window.localStorage.getItem(EVENT_KEY) || ''; } catch { return ''; }
    });
    const activeEvent = events.find((e) => e.id === eventId) || null;

    // Forget a remembered event once it is closed or deleted.
    useEffect(() => {
        if (eventId && !activeEvent) setEventId('');
    }, [eventId, activeEvent]);

    useEffect(() => {
        try {
            if (eventId) window.localStorage.setItem(EVENT_KEY, eventId);
            else window.localStorage.removeItem(EVENT_KEY);
        } catch { /* storage unavailable */ }
    }, [eventId]);

    useEffect(() => {
        // Once paid, do not bring the cart back if the page is closed before "New sale".
        const paid = completed && !completed.fromPreorder;
        try { window.localStorage.setItem(cartKey, JSON.stringify(paid ? [] : cart)); } catch { /* storage unavailable */ }
        if (joint) return;
        try {
            if (table && !paid) window.localStorage.setItem(TABLE_KEY, JSON.stringify(table));
            else window.localStorage.removeItem(TABLE_KEY);
        } catch { /* storage unavailable */ }
    }, [cart, completed, table]);

    useEffect(() => {
        if (!notice) return undefined;
        const t = setTimeout(() => setNotice(''), 2500);
        return () => clearTimeout(t);
    }, [notice]);

    // No-stock products (track_stock = false) can always be sold. A Bakul's figure is how many
    // can be made from its items (null = no limit, when none of its items keep stock).
    const unstocked = useMemo(() => new Set(products.filter((p) => p.track_stock === false && !p.is_bundle).map((p) => p.id)), [products]);
    const stockOf = useCallback(
        (id) => (unstocked.has(id) || availableStock[id] === null ? Infinity : Number(availableStock[id] || 0)),
        [availableStock, unstocked],
    );

    const usedCategories = useMemo(() => {
        const ids = new Set(products.map((p) => p.product_category_id));
        return categories.filter((c) => ids.has(c.id));
    }, [products, categories]);

    const visibleProducts = useMemo(() => {
        const q = query.trim().toLowerCase();
        return products.filter((p) => {
            if (category !== 'all' && p.product_category_id !== category) return false;
            if (joint && storeFilter !== 'all' && p.store_id !== storeFilter) return false;
            if (!q) return true;
            return [productLabel(p), p.product_sku_code, p.product_code]
                .some((v) => v && String(v).toLowerCase().includes(q));
        });
    }, [products, query, category, joint, storeFilter]);

    /* ---------- cart ---------- */

    // Weighed products: { product, key? } while the weight is being entered or corrected.
    const [weighing, setWeighing] = useState(null);

    /** Returns an error message, or null when the product was added. */
    const addToCart = (product, qty = null) => {
        if (isWeighed(product) && qty === null) {
            setWeighing({ product });
            return null;
        }
        qty ??= 1;
        const key = product.id;
        const available = stockOf(product.id);
        const inCart = cart.filter((l) => l.product_id === product.id).reduce((s, l) => s + Number(l.quantity || 0), 0);
        if (inCart + qty > available) {
            const message = available <= 0
                ? t('{{product}} is out of stock.', { product: productLabel(product) })
                : t('Only {{product}} more of {{product2}} left in stock.', { product: formatUnits(available - inCart, product), product2: productLabel(product) });
            setNotice(message);
            return message;
        }
        setErrors([]);
        setCart((current) => {
            const existing = current.find((l) => l.key === key);
            if (existing) {
                return current.map((l) => (l.key === key ? { ...l, quantity: Math.round((Number(l.quantity) + qty) * 1000) / 1000 } : l));
            }
            return [...current, {
                key,
                product_id: product.id,
                name: productLabel(product),
                unit: product.product_unit,
                store_id: product.store_id,
                weighed: isWeighed(product),
                unit_price: Number(product.product_price || 0),
                quantity: qty,
            }];
        });
        return null;
    };

    /* ---------- camera scan ---------- */

    const [scannerOpen, setScannerOpen] = useState(false);
    const findByCode = (code) => {
        const q = String(code).trim().toLowerCase();
        return products.find((p) => [p.product_sku_code, p.product_code].some((v) => v && String(v).trim().toLowerCase() === q));
    };
    // A colleague's card scanned here hands the POS over: the cart stays, the login does not change.
    const handOver = (code) => unlock(code);
    const onScanned = (code) => {
        const product = findByCode(code);
        if (!product && isAccessCode(code)) {
            setScannerOpen(false);
            handOver(code);
            return { ok: true, message: t('Card scanned') };
        }
        if (!product) return { ok: false, message: t('No product with barcode {{code}}.', { code }) };
        if (isWeighed(product)) {
            setScannerOpen(false);
            setWeighing({ product });
            return { ok: true, message: t('{{product}}: enter the weight', { product: productLabel(product) }) };
        }
        const error = addToCart(product);
        if (error) return { ok: false, message: error };
        const inCart = cart.filter((l) => l.product_id === product.id).reduce((s, l) => s + Number(l.quantity || 0), 0) + 1;
        return { ok: true, message: t('{{product}} added ({{inCart}} in cart)', { product: productLabel(product), inCart: formatQty(inCart) }) };
    };

    const setQuantity = (key, quantity) => {
        const line = cart.find((l) => l.key === key);
        if (!line) return;
        let q = line.weighed ? Math.max(0, Math.round(Number(quantity || 0) * 1000) / 1000) : wholeUnits(quantity);
        const available = stockOf(line.product_id);
        if (q > available) {
            setNotice(t('Only {{amount}} left in stock.', { amount: line.weighed ? `${formatKg(available)} kg` : formatUnits(available) }));
            q = available;
        }
        if (line.table_quantity && q < line.table_quantity) {
            setNotice(t('This is what the table ordered. To charge less, take it off in Tables.'));
            q = line.table_quantity;
        }
        setCart((current) => current.map((l) => (l.key === key ? { ...l, quantity: q } : l)));
    };

    const setPrice = (key, price) => {
        setCart((current) => current.map((l) => (l.key === key ? { ...l, unit_price: price } : l)));
    };

    const removeLine = (key) => setCart((current) => current.filter((l) => l.key !== key));

    const setNote = (key, note) => setCart((current) => current.map((l) => (l.key === key ? { ...l, note } : l)));

    const resetSale = () => {
        setCart([]);
        setTable(null);
        setCustomer({ name: '', company: '', phone: '', email: '', address: '' });
        setDocType('receipt');
        setPayLater(false);
        setShowCustomer(false);
        setDiscountValue('');
        setDiscountMode('amount');
        setServiceCharge(true);
        setMethod(paymentMethods[0] || 'Cash');
        setTendered('');
        setReference('');
        setProof(null);
        setPaidOtherwise(false);
        setErrors([]);
        setCompleted(null);
        setTimeout(() => searchRef.current?.focus(), 50);
    };

    /* ---------- totals ---------- */

    const subtotal = round2(cart.reduce((sum, l) => sum + round2(Number(l.quantity || 0) * Number(l.unit_price || 0)), 0));
    const rawDiscount = Number(discountValue || 0);
    const discount = Math.min(subtotal, round2(discountMode === 'percent' ? (subtotal * Math.min(rawDiscount, 100)) / 100 : rawDiscount));
    const taxPercent = useMemo(() => Object.fromEntries(products.map((p) => [p.id, p.tax_percent])), [products]);
    const quoteOf = (lines) => quote(
        lines.map((l) => ({ amount: round2(Number(l.quantity || 0) * Number(l.unit_price || 0)), rate: taxPercent[l.product_id] ?? tax.rate })),
        { discount: joint ? 0 : discount, serviceCharge, settings: tax },
    );
    // A joint sale is saved as one sale per store, so its tax is worked out per store too.
    const storeTotals = joint
        ? joint.stores.map((st) => ({ ...st, quote: quoteOf(cart.filter((l) => l.store_id === st.id)) })).filter((st) => st.quote.total > 0)
        : [];
    const sums = joint ? addQuotes(storeTotals.map((st) => st.quote)) : quoteOf(cart);
    const isInvoice = docType === 'invoice' && !ordering;
    const isCash = !payLater && method === 'Cash';
    const canUseChip = chipQr && online && !joint && !payLater && method === 'E-Wallet';
    const isChip = canUseChip && !paidOtherwise;
    const rounding = isCash ? cashRounding(sums.total) : 0;
    const total = isCash ? cashTotal(sums.total) : sums.total;
    const paid = payLater ? 0 : isCash ? Number(tendered || 0) : total;
    const change = round2(paid - total);
    const itemCount = cart.reduce((sum, l) => sum + (l.weighed ? 1 : Number(l.quantity || 0)), 0); // a weighed line counts as one item
    const validLines = cart.filter((l) => Number(l.quantity) > 0);
    const canCharge = validLines.length > 0 && !processing && !payment && !completed
        && (ordering || payLater || !isCash || paid >= total) && (!isInvoice || customer.name.trim() !== '');

    /* ---------- checkout ---------- */

    const finish = (sale) => {
        if (table) tables.reload();
        setCompleted(sale);
        toast.success(sale.document_type === 'invoice' ? t('Invoice {{receipt_no}} saved.', { receipt_no: sale.receipt_no }) : sale.offline ? t('Sale {{receipt_no}} saved on this device.', { receipt_no: sale.receipt_no }) : t('Sale {{receipt_no}} saved.', { receipt_no: sale.receipt_no }));
        setMobileCartOpen(false);
        refreshStock();
    };

    const refused = (error) => {
        const bag = error.response?.data?.errors;
        setErrors(bag ? [...new Set(Object.values(bag).flat())] : [errorMessage(error)]);
        toast.error(t('Sale not saved'), { description: errorMessage(error) });
    };

    // The page was closed while a customer was paying: go on waiting, or show the sale it became.
    useEffect(() => {
        let id = null;
        try { id = window.localStorage.getItem(CHIP_KEY); } catch { /* storage unavailable */ }
        if (!id || joint) return;
        axios.get(route('pos.chip.show', id)).then(({ data }) => {
            if (data.payment.sale) paymentDone(data.payment.sale);
            else if (['pending', 'paid'].includes(data.payment.status)) setPayment(data.payment);
            else rememberPayment(null);
        }).catch((error) => { if (error.response?.status === 404) rememberPayment(null); });
    }, []);

    const paymentDone = (sale) => {
        rememberPayment(null);
        setPayment(null);
        finish(sale);
    };

    /** Ask CHIP for a DuitNow QR of this total. The sale is saved by the server once it is paid. */
    const chargeChip = async (payload) => {
        try {
            const { data } = await axios.post(route('pos.chip.store'), payload, { timeout: 30000 });
            rememberPayment(data.payment.id);
            setMobileCartOpen(false);
            setPayment(data.payment);
            showPayWindow(data.payment.checkout_url).catch(() => {}); // the dialog has a button for it too
        } catch (error) {
            closePayWindow();
            refused(error);
        } finally {
            setProcessing(false);
        }
    };

    /* ---------- restaurant tables ---------- */

    const orderFor = (t) => {
        if (table?.mode === 'bill') setCart([]); // that was another table's bill
        setTable({ id: t.id, name: t.name, mode: 'order' });
        setTablesOpen(false);
        setErrors([]);
    };

    /** Load what the table ordered into the cart, to take payment like any sale. */
    const billFor = async (ordered) => {
        if (cart.length && table?.mode !== 'bill' && !(await confirmDialog({ title: t('Replace the cart?'), description: t('The cart has items that are not saved. They are removed to take payment for table {{name}}.', { name: ordered.name }), confirmLabel: t('Replace') }))) return;
        const lines = new Map();
        ordered.items.forEach((i) => {
            const key = `table:${i.product_id}:${i.unit_price}`;
            const line = lines.get(key) ?? { key, product_id: i.product_id, name: i.name, unit_price: i.unit_price, weighed: products.some((p) => p.id === i.product_id && isWeighed(p)), quantity: 0, table_items: [] };
            line.quantity = Math.round((line.quantity + i.quantity) * 1000) / 1000;
            line.table_quantity = line.quantity;
            line.table_items.push(i.id);
            lines.set(key, line);
        });
        resetSale();
        setCart([...lines.values()]);
        setTable({ id: t.id, name: t.name, mode: 'bill' });
        setTablesOpen(false);
        if (window.matchMedia('(max-width: 1023px)').matches) setMobileCartOpen(true);
    };

    const leaveTable = () => {
        if (table?.mode === 'bill') resetSale(); // the order stays open on the table
        else setTable(null);
    };

    const sendOrder = async () => {
        const items = validLines.map((l) => ({ product_id: l.product_id, quantity: l.quantity, unit_price: Number(l.unit_price || 0), note: l.note || null }));
        const key = JSON.stringify([table.id, items]);
        if (sentOrder.current.key !== key) sentOrder.current = { key, batch: newUuid() }; // same order again after no answer: saved once
        try {
            await axios.post(route('pos.tables.order', table.id), { batch: sentOrder.current.batch, items }, { timeout: 20000 });
            sentOrder.current = { key: '', batch: '' };
            toast.success(t('Order added for table {{name}}.', { name: table.name }));
            setMobileCartOpen(false);
            resetSale();
            tables.reload();
        } catch (error) {
            const bag = error.response?.data?.errors;
            setErrors(bag ? [...new Set(Object.values(bag).flat())] : [errorMessage(error)]);
            toast.error(t('Order not added'), { description: errorMessage(error) });
        } finally {
            setProcessing(false);
        }
    };

    const charge = async () => {
        if (!canCharge) return;
        if (ordering) {
            setProcessing(true);
            setErrors([]);
            await sendOrder();
            return;
        }
        if (isChip) preparePayWindow();
        setProcessing(true);
        setErrors([]);
        if (joint) {
            await chargeJoint();
            return;
        }
        const payload = {
            document_type: docType,
            sales_event_id: activeEvent?.id || null,
            customer_name: customer.name || null,
            customer_phone: customer.phone || null,
            customer_company: isInvoice ? customer.company || null : null,
            customer_email: isInvoice ? customer.email || null : null,
            customer_address: isInvoice ? customer.address || null : null,
            pay_later: payLater,
            items: validLines.map((l) => ({ product_id: l.product_id, quantity: l.quantity, unit_price: Number(l.unit_price || 0) })),
            table_item_ids: validLines.flatMap((l) => l.table_items ?? []),
            notes: table ? t('Table {{name}}', { name: table.name }) : null,
            discount,
            service_charge: sums.serviceCharge > 0,
            expected_total: total,
            payment_method: payLater ? null : method,
            payment_reference: reference || null,
            amount_tendered: isCash ? paid : null,
        };
        if (isChip) {
            await chargeChip(payload);
            return;
        }
        try {
            const proofFile = !payLater && PROOF_METHODS.includes(method) ? proof : null;
            finish(await checkout(payload, proofFile));
        } catch (error) {
            refused(error);
        } finally {
            setProcessing(false);
        }
    };

    /** Joint event: one checkout, saved as one sale per store; all money goes to the host. */
    const chargeJoint = async () => {
        try {
            const { data } = await axios.post(route('sales.events.jointCheckout', joint.event.id), {
                customer_name: customer.name || null,
                customer_phone: customer.phone || null,
                items: validLines.map((l) => ({ product_id: l.product_id, quantity: l.quantity, unit_price: Number(l.unit_price || 0) })),
                expected_total: total,
                payment_method: method,
                payment_reference: reference || null,
                amount_tendered: isCash ? paid : null,
            });
            if (PROOF_METHODS.includes(method) && proof) {
                try {
                    const form = new FormData();
                    form.append('proof', proof);
                    await axios.post(route('sales.joint.proof', data.sale.id), form);
                } catch (error) {
                    toast.warning(t('Sale saved, but the payment proof photo was not'), { description: errorMessage(error) });
                }
            }
            setCompleted(data.sale);
            toast.success(t('Joint sale {{receipt_no}} saved.', { receipt_no: data.sale.receipt_no }));
            setMobileCartOpen(false);
            refreshStock();
        } catch (error) {
            const bag = error.response?.data?.errors;
            setErrors(bag ? [...new Set(Object.values(bag).flat())] : [errorMessage(error)]);
            toast.error(t('Sale not saved'), { description: errorMessage(error) });
        } finally {
            setProcessing(false);
        }
    };

    /* ---------- search / scan ---------- */

    const onSearchKeyDown = (e) => {
        if (e.key !== 'Enter') return;
        e.preventDefault();
        const q = query.trim().toLowerCase();
        if (!q) return;
        const exact = products.find((p) => [p.product_sku_code, p.product_code].some((v) => v && String(v).toLowerCase() === q));
        const target = exact || (visibleProducts.length === 1 ? visibleProducts[0] : null);
        if (target) {
            addToCart(target);
            setQuery('');
        } else if (isAccessCode(q)) {
            setQuery('');
            handOver(q);
        } else {
            setNotice(t('No single product matches "{{query}}".', { query }));
        }
    };

    useEffect(() => {
        const onKey = (e) => {
            if (e.key === 'F2') { e.preventDefault(); searchRef.current?.focus(); }
            if (e.key === 'F9' || (e.key === 'Enter' && (e.ctrlKey || e.metaKey))) { e.preventDefault(); charge(); }
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    });

    const cartPanel = (
        <CartPanel
            cart={cart}
            stockOf={stockOf}
            setQuantity={setQuantity}
            setPrice={setPrice}
            removeLine={removeLine}
            clear={() => (table?.mode === 'bill' ? resetSale() : setCart([]))}
            business={business}
            restaurant={restaurant}
            table={table}
            leaveTable={leaveTable}
            setNote={setNote}
            customer={customer}
            activeEvent={activeEvent}
            seller={seller}
            docType={docType}
            setDocType={(t) => { setDocType(t); if (t === 'receipt') setPayLater(false); }}
            payLater={payLater}
            setPayLater={setPayLater}
            setCustomer={setCustomer}
            showCustomer={showCustomer}
            setShowCustomer={setShowCustomer}
            discountValue={discountValue}
            setDiscountValue={setDiscountValue}
            discountMode={discountMode}
            setDiscountMode={setDiscountMode}
            subtotal={subtotal}
            discount={discount}
            tax={tax}
            sums={sums}
            rounding={rounding}
            byStore={storeTotals}
            serviceCharge={serviceCharge}
            setServiceCharge={setServiceCharge}
            total={total}
            itemCount={itemCount}
            paymentMethods={paymentMethods}
            duitnowQr={duitnowQr}
            canUseChip={canUseChip}
            isChip={isChip}
            setPaidOtherwise={setPaidOtherwise}
            bankAccount={bankAccount}
            method={method}
            setMethod={setMethod}
            tendered={tendered}
            setTendered={setTendered}
            reference={reference}
            setReference={setReference}
            proof={proof}
            setProof={setProof}
            change={change}
            isCash={isCash}
            paid={paid}
            errors={errors}
            processing={processing}
            canCharge={canCharge}
            charge={charge}
            joint={joint}
            storeById={storeById}
            reweigh={(line) => setWeighing({ product: products.find((p) => p.id === line.product_id) ?? { ...line, product_name: line.name, product_price: line.unit_price, sold_by: 'weight' }, key: line.key })}
        />
    );

    return (
        <AuthenticatedLayout fullHeight>
            <Head title={t('POS')} />

            <div className="mx-auto grid min-h-0 w-full max-w-[1600px] flex-1 grid-cols-[minmax(0,1fr)] lg:grid-cols-[minmax(0,1fr)_420px]">
                {/* Products */}
                <section className={cn('flex min-h-0 min-w-0 flex-col gap-3 px-3 pt-3 pb-safe-pos sm:gap-4 sm:px-4 sm:pt-4 lg:pb-4', table && 'max-lg:mb-[4.75rem]')}>
                    <PosStatus />
                    {/* One row on every screen: search (with camera inside) + 3 icon buttons on phones. Restaurants have one more, so theirs go below the search. */}
                    <div className={cn('flex gap-2 [&>a]:shrink-0 [&>button]:shrink-0 max-sm:[&>a]:w-11 max-sm:[&>a]:px-0 max-sm:[&>button]:w-11 max-sm:[&>button]:px-0', restaurant && 'max-sm:flex-wrap max-sm:[&>a]:flex-1 max-sm:[&>button]:flex-1')}>
                        <div className={cn('relative min-w-0 flex-1', restaurant && 'max-sm:basis-full')}>
                            <ScanBarcode className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                            <Input
                                ref={searchRef}
                                autoFocus
                                value={query}
                                onChange={(e) => setQuery(e.target.value)}
                                onKeyDown={onSearchKeyDown}
                                placeholder={isPhone ? t('Search') : t('Search or scan barcode / SKU')}
                                className="h-11 bg-background pl-9 pr-11 text-base sm:pr-20"
                            />
                            <kbd className="pointer-events-none absolute right-12 top-1/2 hidden -translate-y-1/2 rounded border bg-muted px-1.5 text-[10px] text-muted-foreground sm:block">F2</kbd>
                            <button
                                type="button"
                                onClick={() => setScannerOpen(true)}
                                className="absolute right-1 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground"
                                aria-label={t('Scan with camera')}
                                title={t('Scan with camera')}
                            >
                                <Camera className="h-5 w-5" />
                            </button>
                        </div>
                        {joint ? (
                            <Button className="h-11 justify-center sm:max-w-[16rem] sm:justify-start" asChild title={t('Joint event')}>
                                <Link href={posOnly ? route('sales.pos') : route('sales.events.show', joint.event.id)}>
                                    <CalendarDays />
                                    <span className="hidden truncate sm:inline">{t('Joint · {{name}}', { name: joint.event.name })}</span>
                                </Link>
                            </Button>
                        ) : (
                            <>
                                {restaurant && (
                                    <Button variant={toServe ? 'default' : 'outline'} className="relative h-11" onClick={() => { setTablesOpen(true); tables.reload(); }} title={t('Tables')} aria-label={toServe ? t('Tables, {{toServe}} items to serve', { toServe }) : t('Tables')}>
                                        <UtensilsCrossed />
                                        <span className="hidden sm:inline">{t('Tables')}</span>
                                        {toServe > 0 && <span className="rounded-full bg-primary-foreground px-1.5 text-xs font-bold text-primary max-sm:absolute max-sm:-right-1 max-sm:-top-1 max-sm:border max-sm:border-primary">{toServe}</span>}
                                    </Button>
                                )}
                                {business && <SessionPicker posOnly={posOnly} events={events} value={activeEvent?.id || ''} onChange={setEventId} />}
                                {business && <Button variant="outline" className="h-11" onClick={() => { setCollectOrderId(null); setCollectOpen(true); }}>
                                    <PackageCheck />
                                    <span className="hidden sm:inline">{t('Collect pre-order')}</span>
                                </Button>}
                            </>
                        )}
                        {posOnly || !business ? (
                            <Button variant="outline" className="h-11" onClick={() => setTodayOpen(true)} title={t("Today's sales")}>
                                <History />
                                <span className="hidden sm:inline">{t('Sales')}</span>
                            </Button>
                        ) : (
                            <Button variant="outline" className="h-11" asChild>
                                <Link href={route('sales.index')}>
                                    <History />
                                    <span className="hidden sm:inline">{t('Sales')}</span>
                                </Link>
                            </Button>
                        )}
                        <Button variant="outline" className="h-11 px-3" onClick={lock} aria-label={t('Lock the POS')} title={t('Lock the POS')}>
                            <LockKeyhole />
                        </Button>
                    </div>

                    {joint && (
                        <div className="-mx-3 flex gap-2 overflow-x-auto px-3 pb-1 sm:-mx-4 sm:px-4">
                            {[{ id: 'all', name: t('All stores') }, ...joint.stores].map((st) => (
                                <button
                                    key={st.id}
                                    type="button"
                                    onClick={() => setStoreFilter(st.id)}
                                    className={cn(
                                        'flex shrink-0 items-center gap-1.5 rounded-md border px-3 py-1.5 text-sm font-medium transition-colors',
                                        storeFilter === st.id ? 'border-primary bg-primary text-primary-foreground' : 'bg-background hover:bg-accent',
                                    )}
                                >
                                    <Store className="h-3.5 w-3.5" />
                                    {st.short_code || st.name}
                                    {st.is_host && <span className="text-xs opacity-70">({t('host')})</span>}
                                </button>
                            ))}
                        </div>
                    )}

                    {usedCategories.length > 0 && (
                        <div className="-mx-3 flex gap-2 overflow-x-auto px-3 pb-1 sm:-mx-4 sm:px-4">
                            {[{ id: 'all', product_categories_name: t('All') }, ...usedCategories].map((c) => (
                                <button
                                    key={c.id}
                                    type="button"
                                    onClick={() => setCategory(c.id)}
                                    className={cn(
                                        'shrink-0 rounded-full border px-3 py-1 text-sm font-medium transition-colors sm:px-4 sm:py-1.5',
                                        category === c.id ? 'border-primary bg-primary text-primary-foreground' : 'bg-background hover:bg-accent',
                                    )}
                                >
                                    {c.product_categories_name}
                                </button>
                            ))}
                        </div>
                    )}

                    {notice && (
                        <Alert variant="destructive" className="py-2">
                            <AlertDescription>{notice}</AlertDescription>
                        </Alert>
                    )}

                    <div className="min-h-0 flex-1 overflow-y-auto">
                        {visibleProducts.length === 0 ? (
                            <div className="flex h-48 flex-col items-center justify-center gap-2 text-sm text-muted-foreground">
                                <Search className="h-6 w-6" />
                                {t('No products match.')}
                            </div>
                        ) : (
                            <div className="grid grid-cols-2 gap-2 sm:gap-3 md:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5">
                                {visibleProducts.map((product) => (
                                    <ProductTile
                                        key={product.id}
                                        product={product}
                                        stock={stockOf(product.id)}
                                        storeCode={joint ? storeById[product.store_id]?.short_code || storeById[product.store_id]?.name : null}
                                        inCart={cart.filter((l) => l.product_id === product.id).reduce((s, l) => s + Number(l.quantity || 0), 0)}
                                        onAdd={() => addToCart(product)}
                                    />
                                ))}
                            </div>
                        )}
                    </div>
                </section>

                {/* Cart (desktop) */}
                <aside className="hidden min-h-0 border-l bg-background lg:flex lg:flex-col">{cartPanel}</aside>
            </div>

            {/* Cart (mobile) */}
            <div className="fixed inset-x-0 bottom-0 z-30 border-t bg-background px-3 pt-3 pb-safe-bar lg:hidden">
                {table && <TableBanner table={table} onLeave={leaveTable} className="-mx-3 -mt-3 mb-3 px-4 py-2" />}
                <Button className="h-12 w-full justify-between text-base" onClick={() => setMobileCartOpen(true)}>
                    <span className="flex items-center gap-2">
                        <ShoppingCart />
                        {t('{{itemCount}} items', { itemCount: formatQty(itemCount), count: itemCount })}
                    </span>
                    <span>RM {formatMoney(total)}</span>
                </Button>
            </div>
            <Dialog open={mobileCartOpen} onOpenChange={setMobileCartOpen}>
                <DialogContent hideClose className="flex h-[92dvh] flex-col gap-0 p-0 max-sm:pb-[var(--ion-safe-area-bottom)] max-sm:pt-4 sm:h-[90vh]">
                    <DialogHeader className="sr-only">
                        <DialogTitle>{t('Cart')}</DialogTitle>
                        <DialogDescription>{table ? t('Table {{name}}', { name: table.name }) : t('Current sale')}</DialogDescription>
                    </DialogHeader>
                    {cloneElement(cartPanel, { onClose: () => setMobileCartOpen(false) })}
                </DialogContent>
            </Dialog>

            {weighing && (
                <WeightDialog
                    product={weighing.product}
                    initialKg={weighing.key ? cart.find((l) => l.key === weighing.key)?.quantity : null}
                    maxKg={(() => {
                        const available = stockOf(weighing.product.id);
                        if (available === Infinity) return Infinity;
                        // Adding sums with what is already in the cart; correcting a line replaces it.
                        const inCart = cart.filter((l) => l.product_id === weighing.product.id && l.key !== weighing.key)
                            .reduce((sum, l) => sum + Number(l.quantity || 0), 0);
                        return Math.max(0, Math.round((available - inCart) * 1000) / 1000);
                    })()}
                    onConfirm={(kg) => {
                        if (weighing.key) setQuantity(weighing.key, kg);
                        else addToCart(weighing.product, kg);
                        setWeighing(null);
                        setTimeout(() => searchRef.current?.focus(), 50);
                    }}
                    onClose={() => setWeighing(null)}
                />
            )}

            {(posOnly || !business) && <TodaySalesDialog open={todayOpen} onOpenChange={setTodayOpen} />}

            {restaurant && !joint && <TablesDialog open={tablesOpen} onOpenChange={setTablesOpen} tables={tables.tables} error={tables.error} reload={tables.reload} onOrder={orderFor} onBill={billFor} />}

            <BarcodeScannerDialog open={scannerOpen} onOpenChange={setScannerOpen} onDetected={onScanned} />

            <CollectPreorderDialog
                open={business && collectOpen}
                onOpenChange={(o) => {
                    setCollectOpen(o);
                    if (!o && collectOrderId) {
                        setCollectOrderId(null);
                        window.history.replaceState(window.history.state, '', route('sales.pos'));
                    }
                }}
                paymentMethods={paymentMethods}
                duitnowQr={duitnowQr}
                bankAccount={bankAccount}
                initialOrderId={collectOrderId}
                onCollected={(sale) => {
                    setCollectOpen(false);
                    setCollectOrderId(null);
                    window.history.replaceState(window.history.state, '', route('sales.pos'));
                    setCompleted({ ...sale, fromPreorder: true });
                    toast.success(t('Pre-order collected. Receipt {{receipt_no}} saved.', { receipt_no: sale.receipt_no }));
                    refreshStock();
                }}
            />

            {/* After a pre-order collection keep whatever is in the cart. */}
            {payment && <ChipPayDialog key={payment.id} payment={payment} onPaid={paymentDone} onEnd={() => { rememberPayment(null); setPayment(null); }} />}
            <CompletedDialog sale={completed} table={completed?.fromPreorder ? null : table} onNewSale={completed?.fromPreorder ? () => setCompleted(null) : resetSale} />
        </AuthenticatedLayout>
    );
}

/** Choose whether sales go to normal trading or to an open event. */
function SessionPicker({ events, value, onChange, posOnly }) {
    const [open, setOpen] = useState(false);
    const current = events.find((e) => e.id === value);
    const options = [{ id: '', name: t('Normal sales'), hint: t('Not part of an event') }, ...events.map((e) => ({
        id: e.id,
        name: e.name,
        hint: [e.location, e.start_date === e.end_date ? formatDate(e.start_date) : `${formatDate(e.start_date)} – ${formatDate(e.end_date)}`].filter(Boolean).join(' · '),
    }))];

    return (
        <Popover open={open} onOpenChange={setOpen}>
            <PopoverTrigger asChild>
                <Button
                    variant={current ? 'default' : 'outline'}
                    className="h-11 justify-center sm:max-w-[14rem] sm:justify-start"
                    title={t('Sales session')}
                >
                    <CalendarDays />
                    <span className="hidden truncate sm:inline">{current ? current.name : t('Normal sales')}</span>
                </Button>
            </PopoverTrigger>
            <PopoverContent align="end" className="w-80 p-1">
                <p className="px-2 py-1.5 text-xs font-medium text-muted-foreground">{t('Sales session')}</p>
                {options.map((o) => (
                    <button
                        key={o.id || 'none'}
                        type="button"
                        onClick={() => { onChange(o.id); setOpen(false); }}
                        className="flex w-full items-start gap-2 rounded-sm px-2 py-2 text-left text-sm hover:bg-accent"
                    >
                        <Check className={cn('mt-0.5 h-4 w-4 shrink-0', o.id === value ? 'opacity-100' : 'opacity-0')} />
                        <span className="min-w-0">
                            <span className="block truncate font-medium">{o.name}</span>
                            <span className="block truncate text-xs text-muted-foreground">{o.hint}</span>
                        </span>
                    </button>
                ))}
                {events.filter((e) => e.partners_exists).map((e) => (
                    <Link key={e.id} href={route('sales.events.jointPos', e.id)} className="mt-1 block border-t px-2 py-2 text-sm font-medium hover:bg-accent">
                        {t('Open joint POS: {{name}}', { name: e.name })}
                    </Link>
                ))}
                <div className={cn('mt-1 border-t px-2 py-2', posOnly && 'hidden')}>
                    <Link href={route('sales.events.index')} className="text-xs text-muted-foreground underline-offset-4 hover:underline">
                        {t('Manage events')}
                    </Link>
                </div>
            </PopoverContent>
        </Popover>
    );
}

function CartPanel(props) {
    const {
        cart, stockOf, setQuantity, setPrice, removeLine, clear,
        customer, setCustomer, activeEvent, seller, showCustomer, setShowCustomer, docType, setDocType, payLater, setPayLater,
        discountValue, setDiscountValue, discountMode, setDiscountMode,
        subtotal, discount, total, itemCount, tax, sums, rounding, byStore, serviceCharge, setServiceCharge,
        paymentMethods, canUseChip, isChip, setPaidOtherwise, duitnowQr, bankAccount, method, setMethod, tendered, setTendered, reference, setReference, proof, setProof,
        change, isCash, paid, errors, processing, canCharge, charge, joint, storeById, onClose, reweigh, business, restaurant, table, leaveTable, setNote,
    } = props;
    const ordering = table?.mode === 'order';

    // Clearing a full cart by accident is costly: ask first.
    const confirmClear = async () => {
        if (cart.length === 0) return;
        const title = cart.length === 1 ? t('Remove the product from the cart?') : t('Remove all {{length}} products from the cart?', { length: cart.length });
        if (await confirmDialog({ title, confirmLabel: t('Clear cart') })) clear();
    };
    const [itemsOpen, setItemsOpen] = useState(false); // mobile: items drawer

    const itemList = (
            <ul className="divide-y">
                {cart.map((line) => (
                    <li key={line.key} className="space-y-2 px-4 py-3">
                        <div className="flex items-start justify-between gap-2">
                            <p className="text-sm font-medium leading-snug">
                                {joint && (
                                    <Badge variant="secondary" className="mr-1.5 align-middle text-[10px]">
                                        {storeById[line.store_id]?.short_code || storeById[line.store_id]?.name || '?'}
                                    </Badge>
                                )}
                                {line.name}
                            </p>
                            <button
                                type="button"
                                onClick={() => removeLine(line.key)}
                                className="rounded p-0.5 text-muted-foreground hover:text-destructive"
                                aria-label={t('Remove {{name}}', { name: line.name })}
                            >
                                <X className="h-4 w-4" />
                            </button>
                        </div>
                        <div className="flex items-center gap-2">
                            {line.weighed ? (
                                <button
                                    type="button"
                                    onClick={() => reweigh(line)}
                                    className="flex h-8 items-center gap-1 rounded-md border px-2.5 text-sm font-medium tabular-nums hover:bg-accent"
                                    aria-label={t('Change weight')}
                                >
                                    <Scale className="h-3.5 w-3.5 text-muted-foreground" />
                                    {formatKg(line.quantity)} kg
                                </button>
                            ) : (
                            <div className="flex items-center rounded-md border">
                                <button
                                    type="button"
                                    className="flex h-8 w-8 items-center justify-center hover:bg-accent"
                                    onClick={() => (line.quantity <= 1 ? removeLine(line.key) : setQuantity(line.key, line.quantity - 1))}
                                    aria-label={t('Decrease')}
                                >
                                    <Minus className="h-3.5 w-3.5" />
                                </button>
                                <input
                                    type="number"
                                    min="0"
                                    step="1"
                                    inputMode="numeric"
                                    value={line.quantity}
                                    onChange={(e) => setQuantity(line.key, e.target.value)}
                                    className="h-8 w-12 border-0 bg-transparent p-0 text-center text-sm tabular-nums focus:ring-0 [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none"
                                    aria-label={t('Quantity')}
                                />
                                <button
                                    type="button"
                                    className="flex h-8 w-8 items-center justify-center hover:bg-accent disabled:opacity-40"
                                    onClick={() => setQuantity(line.key, line.quantity + 1)}
                                    disabled={line.quantity + 1 > stockOf(line.product_id)}
                                    aria-label={t('Increase')}
                                >
                                    <Plus className="h-3.5 w-3.5" />
                                </button>
                            </div>
                            )}
                            <span className="text-xs text-muted-foreground">×</span>
                            <div className="relative w-24">
                                <span className="pointer-events-none absolute left-2 top-1/2 -translate-y-1/2 text-xs text-muted-foreground">RM</span>
                                <Input
                                    type="number"
                                    min="0"
                                    step="0.01"
                                    value={line.unit_price}
                                    onChange={(e) => setPrice(line.key, e.target.value)}
                                    disabled={!!joint}
                                    title={joint ? t('Event price set by the store') : undefined}
                                    className="h-8 pl-8 pr-1 text-right text-sm tabular-nums"
                                    aria-label={t('Unit price')}
                                />
                            </div>
                            <span className="ml-auto text-sm font-semibold tabular-nums">
                                {formatMoney(Number(line.quantity || 0) * Number(line.unit_price || 0))}
                            </span>
                        </div>
                        {ordering && <Input value={line.note ?? ''} maxLength={200} onChange={(e) => setNote(line.key, e.target.value)} placeholder={t('Note, e.g. less spicy')} className="h-8 text-sm" aria-label={t('Note for {{name}}', { name: line.name })} />}
                    </li>
                ))}
            </ul>
    );

    const taxes = taxRows({ taxLines: sums.taxLines, name: tax.name, inclusive: tax.inclusive });

    return (
        <div className="flex min-h-0 flex-1 flex-col">
            <div className="flex shrink-0 items-center justify-between gap-2 border-b px-4 py-3">
                {/* Mobile: back on the left, well away from the clear-cart button on the right. */}
                {onClose && (
                    <Button variant="outline" size="sm" className="-ml-1 shrink-0" onClick={onClose}>
                        <ArrowLeft />{t('Back')}
                    </Button>
                )}
                <div className="min-w-0 flex-1">
                    <h2 className="flex items-center gap-2 font-semibold">
                        {table ? (ordering ? t('New order') : t('Bill')) : restaurant ? t('Counter sale') : t('Current sale')}
                        {activeEvent && (
                            <Badge variant="outline" className="max-w-40 truncate font-normal" title={activeEvent.name}>
                                <CalendarDays className="mr-1 h-3 w-3 shrink-0" />
                                <span className="truncate">{activeEvent.name}</span>
                            </Badge>
                        )}
                    </h2>
                    <p className="text-xs text-muted-foreground">
                        {t('{{count}} products', { count: cart.length })} · {t('{{quantity}} items', { count: itemCount, quantity: formatQty(itemCount) })}
                    </p>
                    {seller && <p className="truncate text-xs text-muted-foreground" title={t('Scan another card to change')}><Trans i18nKey="Sold by <b>{{name}}</b>" values={{ name: seller.name }} components={{ b: <span className="font-medium text-foreground" /> }} /></p>}
                </div>
                <div className="flex gap-1">
                    <Button
                        variant={showCustomer || customer.name || docType === 'invoice' ? 'secondary' : 'ghost'}
                        size="icon"
                        onClick={() => setShowCustomer(!showCustomer)}
                        aria-label={t('Customer')}
                    >
                        <UserRound />
                    </Button>
                    <Button variant="ghost" size="icon" onClick={confirmClear} disabled={cart.length === 0} aria-label={t('Clear cart')} className="text-muted-foreground hover:text-destructive">
                        <Trash2 />
                    </Button>
                </div>
            </div>

            {table && <TableBanner table={table} onLeave={leaveTable} className="shrink-0 px-4 py-3" />}
            {table && !ordering && <p className="shrink-0 border-b px-4 py-2 text-xs text-muted-foreground">{t('Items you remove here stay unpaid on the table.')}</p>}

            {!ordering && (showCustomer || docType === 'invoice') && (
                <div className="shrink-0 space-y-2 border-b bg-muted/40 px-4 py-3">
                    <div className={cn('grid grid-cols-2 rounded-md border bg-background p-0.5 text-xs', (joint || !business) && 'hidden')}>
                        {[['receipt', t('Cash sale')], ['invoice', t('Issue invoice')]].map(([key, label]) => (
                            <button
                                key={key}
                                type="button"
                                onClick={() => setDocType(key)}
                                className={cn('rounded py-1 font-medium', docType === key ? 'bg-primary text-primary-foreground' : 'text-muted-foreground')}
                            >
                                {label}
                            </button>
                        ))}
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                        <Input
                            value={customer.name}
                            onChange={(e) => setCustomer({ ...customer, name: e.target.value })}
                            placeholder={docType === 'invoice' ? t('Customer name *') : t('Customer name')}
                            className="bg-background"
                        />
                        <Input
                            value={customer.phone}
                            onChange={(e) => setCustomer({ ...customer, phone: e.target.value })}
                            placeholder={t('Phone')}
                            className="bg-background"
                        />
                        {docType === 'invoice' && (
                            <>
                                <Input
                                    value={customer.company}
                                    onChange={(e) => setCustomer({ ...customer, company: e.target.value })}
                                    placeholder={t('Company')}
                                    className="bg-background"
                                />
                                <Input
                                    type="email"
                                    value={customer.email}
                                    onChange={(e) => setCustomer({ ...customer, email: e.target.value })}
                                    placeholder={t('Email')}
                                    className="bg-background"
                                />
                                <textarea
                                    rows={2}
                                    value={customer.address}
                                    onChange={(e) => setCustomer({ ...customer, address: e.target.value })}
                                    placeholder={t('Billing address')}
                                    className="col-span-2 rounded-md border border-input bg-background px-3 py-2 text-sm shadow-sm placeholder:text-muted-foreground focus:border-input focus:ring-1 focus:ring-ring"
                                />
                            </>
                        )}
                    </div>
                </div>
            )}

            {onClose ? (
                /* Mobile: items live in a drawer so the screen is free for payment. */
                <div className="min-h-0 flex-1 overflow-y-auto p-4">
                    {cart.length === 0 ? (
                        <div className="flex min-h-32 flex-col items-center justify-center gap-2 text-center text-sm text-muted-foreground">
                            <ShoppingCart className="h-8 w-8" />
                            {t('Tap a product or scan a barcode to start a sale.')}
                        </div>
                    ) : (
                        <button
                            type="button"
                            onClick={() => setItemsOpen(true)}
                            className="flex w-full items-center justify-between gap-3 rounded-lg border bg-background p-3 text-left shadow-sm hover:bg-accent"
                        >
                            <span className="min-w-0">
                                <span className="flex items-center gap-2 font-medium">
                                    <ShoppingCart className="h-4 w-4 shrink-0" />
                                    {t('{{count}} products', { count: cart.length })} · {t('{{quantity}} items', { count: itemCount, quantity: formatQty(itemCount) })}
                                </span>
                                <span className="mt-0.5 block truncate text-xs text-muted-foreground">
                                    {cart.map((l) => l.name).join(', ')}
                                </span>
                            </span>
                            <span className="flex shrink-0 items-center gap-1 text-sm font-medium">
                                {t('View & edit')}<ChevronUp className="h-4 w-4" />
                            </span>
                        </button>
                    )}
                    <Drawer open={itemsOpen && cart.length > 0} onOpenChange={setItemsOpen} shouldScaleBackground={false}>
                        <DrawerContent className="max-h-[85dvh] pb-[var(--ion-safe-area-bottom)]">
                            <DrawerHeader className="flex items-center justify-between py-3 text-left">
                                <div>
                                    <DrawerTitle>{t('Items in cart')}</DrawerTitle>
                                    <DrawerDescription>{t('{{count}} products · RM {{subtotal}}', { count: cart.length, subtotal: formatMoney(subtotal) })}</DrawerDescription>
                                </div>
                                <Button size="sm" onClick={() => setItemsOpen(false)}>{t('Done')}</Button>
                            </DrawerHeader>
                            <div className="min-h-0 overflow-y-auto border-t">{itemList}</div>
                        </DrawerContent>
                    </Drawer>
                </div>
            ) : (
                <div className="min-h-16 flex-1 overflow-y-auto">
                    {cart.length === 0 ? (
                        <div className="flex h-full min-h-48 flex-col items-center justify-center gap-2 p-8 text-center text-sm text-muted-foreground">
                            <ShoppingCart className="h-8 w-8" />
                            {t('Tap a product or scan a barcode to start a sale.')}
                        </div>
                    ) : itemList}
                </div>
            )}

            <div className="flex min-h-0 shrink flex-col border-t bg-muted/30">
            {ordering && (
                <div className="space-y-3 p-4 pb-3">
                    <div className="flex items-baseline justify-between"><span className="font-semibold">{t('This order')}</span><span className="text-2xl font-bold tabular-nums">RM {formatMoney(subtotal)}</span></div>
                    {errors.length > 0 && <Alert variant="destructive" className="py-2"><AlertDescription>{errors.map((e) => <div key={e}>{e}</div>)}</AlertDescription></Alert>}
                </div>
            )}
            <div className={cn('min-h-0 space-y-4 overflow-y-auto p-4 pb-3', ordering && 'hidden')}>
                <div className="space-y-1.5 text-sm">
                    <div className="flex justify-between">
                        <span className="text-muted-foreground">{t('Subtotal')}</span>
                        <span className="tabular-nums">{formatMoney(subtotal)}</span>
                    </div>
                    {byStore.map((st) => (
                        <div key={st.id} className="flex justify-between text-xs text-muted-foreground">
                            <span>{st.name}{st.is_host ? ` ${t('(host)')}` : ''}</span>
                            <span className="tabular-nums">{formatMoney(st.quote.subtotal)}</span>
                        </div>
                    ))}
                    <div className={cn('flex items-center justify-between gap-2', joint && 'hidden')}>
                        <span className="text-muted-foreground">{t('Discount')}</span>
                        <div className="flex items-center gap-1.5">
                            <div className="inline-flex rounded-md border bg-background p-0.5 text-xs">
                                {[['amount', 'RM'], ['percent', '%']].map(([mode, label]) => (
                                    <button
                                        key={mode}
                                        type="button"
                                        onClick={() => setDiscountMode(mode)}
                                        className={cn('rounded px-2 py-0.5', discountMode === mode ? 'bg-primary text-primary-foreground' : 'text-muted-foreground')}
                                    >
                                        {label}
                                    </button>
                                ))}
                            </div>
                            <Input
                                type="number"
                                min="0"
                                step="0.01"
                                value={discountValue}
                                onChange={(e) => setDiscountValue(e.target.value)}
                                placeholder="0"
                                className="h-7 w-20 bg-background text-right text-sm tabular-nums"
                                aria-label={t('Discount')}
                            />
                        </div>
                    </div>
                    {discount > 0 && (
                        <div className="flex justify-end text-xs text-muted-foreground tabular-nums">−{formatMoney(discount)}</div>
                    )}
                    {tax.service_charge_enabled && (
                        <div className="flex items-center justify-between gap-2">
                            <label className="flex items-center gap-2 text-muted-foreground">
                                <input type="checkbox" className="rounded border-input" checked={serviceCharge} onChange={(e) => setServiceCharge(e.target.checked)} />
                                {t('Service charge {{service_charge_rate}}', { service_charge_rate: percent(tax.service_charge_rate) })}
                            </label>
                            <span className="tabular-nums">{formatMoney(sums.serviceCharge)}</span>
                        </div>
                    )}
                    {!tax.inclusive && taxes.map((r) => (
                        <div key={r.key} className="flex justify-between"><span className="text-muted-foreground">{r.label}</span><span className="tabular-nums">{formatMoney(r.amount)}</span></div>
                    ))}
                    {rounding !== 0 && (
                        <div className="flex justify-between"><span className="text-muted-foreground">{t('Rounding (cash)')}</span><span className="tabular-nums">{formatMoney(rounding)}</span></div>
                    )}
                    <div className="flex items-baseline justify-between pt-1">
                        <span className="font-semibold">{t('Total')}</span>
                        <span className="text-2xl font-bold tabular-nums">RM {formatMoney(total)}</span>
                    </div>
                    {tax.inclusive && taxes.map((r) => (
                        <div key={r.key} className="flex justify-between text-xs text-muted-foreground"><span>{r.label}</span><span className="tabular-nums">{formatMoney(r.amount)}</span></div>
                    ))}
                </div>

                <div className="grid grid-cols-4 gap-1.5">
                    {paymentMethods.map((m) => {
                        const Icon = METHOD_ICONS[m] || Banknote;
                        return (
                            <button
                                key={m}
                                type="button"
                                onClick={() => { setMethod(m); setPayLater(false); }}
                                className={cn(
                                    'flex flex-col items-center gap-1 rounded-md border px-1 py-2 text-xs font-medium transition-colors',
                                    method === m && !payLater ? 'border-primary bg-primary text-primary-foreground' : 'bg-background hover:bg-accent',
                                )}
                            >
                                <Icon className="h-4 w-4" />
                                {t(m)}
                            </button>
                        );
                    })}
                </div>

                {docType === 'invoice' && (
                    <button
                        type="button"
                        onClick={() => setPayLater(!payLater)}
                        className={cn(
                            '-mt-2 flex w-full items-center justify-center gap-2 rounded-md border py-2 text-xs font-medium transition-colors',
                            payLater ? 'border-primary bg-primary text-primary-foreground' : 'bg-background hover:bg-accent',
                        )}
                    >
                        <Clock className="h-4 w-4" />
                        {t('Pay later — customer pays by the due date')}
                    </button>
                )}

                {payLater ? (
                    <p className="text-xs text-muted-foreground">
                        {t('The invoice is issued unpaid, due in 30 days. Record payments from Sales → Invoices.')}
                    </p>
                ) : isCash ? (
                    <div className="space-y-2">
                        <Label htmlFor="tendered" className="text-xs text-muted-foreground">{t('Cash received')}</Label>
                        <div className="flex gap-2">
                            <Input
                                id="tendered"
                                type="number"
                                min="0"
                                step="0.01"
                                value={tendered}
                                onChange={(e) => setTendered(e.target.value)}
                                placeholder="0.00"
                                className="h-10 bg-background text-right text-base tabular-nums"
                            />
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                            {cashSuggestions(total).map((v, i) => (
                                <Button key={v} type="button" variant="outline" size="sm" className="h-7 bg-background px-2 tabular-nums" onClick={() => setTendered(String(v))}>
                                    {i === 0 ? t('Exact') : `RM ${formatMoney(v)}`}
                                </Button>
                            ))}
                        </div>
                        <div className="flex items-baseline justify-between text-sm">
                            <span className="text-muted-foreground">{t('Change')}</span>
                            <span className={cn('text-lg font-semibold tabular-nums', tendered !== '' && paid < total && 'text-destructive')}>
                                {tendered === '' ? '—' : paid < total ? t('Short {{formatMoney}}', { formatMoney: formatMoney(total - paid) }) : `RM ${formatMoney(change)}`}
                            </span>
                        </div>
                    </div>
                ) : isChip ? (
                    <div className="flex items-start gap-3 rounded-md border bg-background p-3 text-sm">
                        <QrCode className="mt-0.5 h-5 w-5 shrink-0 text-primary" />
                        <div className="space-y-1">
                            <p className="font-medium">{t('DuitNow QR for RM {{total}}', { total: formatMoney(total) })}</p>
                            <p className="text-xs text-muted-foreground">{t('Press the button below to show it. The sale completes by itself once the payment is confirmed.')}</p>
                            <button type="button" className="text-xs underline underline-offset-4" onClick={() => setPaidOtherwise(true)}>{t('Paid with another QR or e-wallet')}</button>
                        </div>
                    </div>
                ) : (
                    <div className="space-y-2">
                        {canUseChip && <button type="button" className="text-xs underline underline-offset-4" onClick={() => setPaidOtherwise(false)}>{t('Use the automatic DuitNow QR instead')}</button>}
                        {method === 'E-Wallet' && <DuitNowQr qr={duitnowQr} total={total} />}
                        {method === 'Bank Transfer' && <BankDetails account={bankAccount} total={total} />}
                        <Label htmlFor="reference" className="text-xs text-muted-foreground">{t('Reference (optional)')}</Label>
                        <Input
                            id="reference"
                            value={reference}
                            onChange={(e) => setReference(e.target.value)}
                            placeholder={t('Approval code / transaction ID')}
                            className="bg-background"
                        />
                        {PROOF_METHODS.includes(method) && <PaymentProofInput file={proof} onChange={setProof} />}
                    </div>
                )}

                {errors.length > 0 && (
                    <Alert variant="destructive" className="py-2">
                        <AlertDescription>
                            {errors.map((e) => <div key={e}>{e}</div>)}
                        </AlertDescription>
                    </Alert>
                )}

            </div>
            <div className="shrink-0 px-4 pb-4">
                <Button className="h-12 w-full text-base" onClick={charge} disabled={!canCharge}>
                    {processing ? <><Loader2 className="animate-spin" />{t('Processing…')}</>
                        : ordering ? t('Add order for table {{name}}', { name: table.name }) : payLater ? t('Issue invoice RM {{total}}', { total: formatMoney(total) }) : isChip ? t('Show QR for RM {{total}}', { total: formatMoney(total) }) : table ? t('Charge table {{name}} · RM {{total}}', { name: table.name, total: formatMoney(total) }) : t('Charge RM {{total}}', { total: formatMoney(total) })}
                    <kbd className="ml-1 hidden rounded border border-primary-foreground/30 px-1 text-[10px] font-normal opacity-70 sm:inline">F9</kbd>
                </Button>
            </div>
            </div>
        </div>
    );
}

/** Says loudly that the cart belongs to a restaurant table, not to a customer at the counter. */
function TableBanner({ table, onLeave, className }) {
    const ordering = table.mode === 'order';

    return (
        <div className={cn('flex items-center justify-between gap-3 bg-primary text-primary-foreground', className)}>
            <div className="flex min-w-0 items-center gap-3">
                <UtensilsCrossed className="h-7 w-7 shrink-0" />
                <div className="min-w-0">
                    <p className="truncate text-3xl font-extrabold leading-tight">{t('Table {{name}}', { name: table.name })}</p>
                    <p className="text-sm font-medium">{ordering ? t('Taking an order') : t('Taking payment')}</p>
                </div>
            </div>
            <Button variant="outline" size="sm" className="shrink-0 border-primary-foreground/60 bg-transparent text-primary-foreground hover:bg-primary-foreground hover:text-primary" onClick={onLeave}>
                <X />{ordering ? t('Leave table') : t('Close bill')}
            </Button>
        </div>
    );
}

function CompletedDialog({ sale, table, onNewSale }) {
    const newSaleRef = useRef(null);
    const [printing, setPrinting] = useState(false);
    if (!sale) return null;

    const isInvoice = sale.document_type === 'invoice';
    const printReceipt = async () => {
        setPrinting(true);
        try {
            await printSaleReceipt(sale);
        } catch (error) {
            toast.error(t('Not printed'), { description: t('The sale is saved. {{problem}}', { problem: error.response ? t('The document could not be loaded.') : errorMessage(error) }) });
        } finally {
            setPrinting(false);
        }
    };
    const unpaid = sale.balance_due > 0;

    return (
        <Dialog open onOpenChange={(o) => { if (!o) onNewSale(); }}>
            <DialogContent className="max-w-sm" onOpenAutoFocus={(e) => { e.preventDefault(); newSaleRef.current?.focus(); }}>
                <DialogHeader className="items-center text-center">
                    {unpaid ? <FileText className="h-12 w-12" /> : <CheckCircle2 className="h-12 w-12" />}
                    <DialogTitle className="text-xl">{table ? t('Table {{name}}: ', { name: table.name }) : ''}{unpaid ? t('Invoice issued') : t('Payment complete')}</DialogTitle>
                    <DialogDescription>
                        {`${isInvoice ? t('Invoice') : t('Cash sale')} ${sale.receipt_no}`}
                        {sale.offline && <span className="mt-1 block">{t('Saved on this device. It gets its final number when the connection is back.')}</span>}
                    </DialogDescription>
                </DialogHeader>
                <dl className="space-y-2 rounded-lg border p-4 text-sm">
                    {sale.parts?.map((part) => (
                        <div key={part.sale_id} className="flex justify-between text-xs">
                            <dt className="text-muted-foreground">{part.short_code || part.store_name} · {part.receipt_no}</dt>
                            <dd className="tabular-nums">RM {formatMoney(part.total)}</dd>
                        </div>
                    ))}
                    <div className="flex justify-between">
                        <dt className="text-muted-foreground">{t('Total')}</dt>
                        <dd className="font-medium tabular-nums">RM {formatMoney(sale.total)}</dd>
                    </div>
                    {sale.payment_method && (
                        <div className="flex justify-between">
                            <dt className="text-muted-foreground">{t(sale.payment_method)}</dt>
                            <dd className="tabular-nums">RM {formatMoney(sale.amount_tendered ?? sale.amount_paid)}</dd>
                        </div>
                    )}
                    {sale.change_due > 0 && (
                        <div className="flex items-baseline justify-between border-t pt-2">
                            <dt className="font-medium">{t('Change')}</dt>
                            <dd className="text-2xl font-bold tabular-nums">RM {formatMoney(sale.change_due)}</dd>
                        </div>
                    )}
                    {unpaid && (
                        <div className="flex items-baseline justify-between border-t pt-2">
                            <dt className="font-medium">{t('Balance due')}</dt>
                            <dd className="text-right">
                                <div className="text-2xl font-bold tabular-nums">RM {formatMoney(sale.balance_due)}</div>
                                {sale.due_date && <div className="text-xs text-muted-foreground">{t('by {{due_date}}', { due_date: formatDate(sale.due_date) })}</div>}
                            </dd>
                        </div>
                    )}
                </dl>
                <div className={cn('grid gap-2', isInvoice ? 'grid-cols-3' : 'grid-cols-2')}>
                    <Button variant="outline" onClick={printReceipt} disabled={printing}>
                        {printing ? <Loader2 className="animate-spin" /> : <Printer />}
                        {isInvoice ? t('Receipt') : t('Cash sale')}
                    </Button>
                    {isInvoice && (
                        <Button variant="outline" onClick={() => window.open(route('sales.invoice', sale.id), '_blank', 'noopener')}>
                            <FileText />
                            {t('Invoice')}
                        </Button>
                    )}
                    <Button ref={newSaleRef} onClick={onNewSale}>{t('New sale')}</Button>
                </div>
                {!sale.joint && !sale.offline && sale.payment_status !== 'unpaid' && (
                    <a href={route('sales.receipt.a4', sale.id)} target="_blank" rel="noopener" className="text-center text-sm text-muted-foreground underline underline-offset-4 hover:text-foreground">
                        {isInvoice ? t('A4 receipt') : t('A4 cash sale')}
                    </a>
                )}
                <PrinterChoice />
            </DialogContent>
        </Dialog>
    );
}
