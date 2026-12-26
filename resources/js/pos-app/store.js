import { useSyncExternalStore } from 'react';
import axios from 'axios';
import { toast } from 'sonner';
import { deleteFile, endSession, queuedFiles, readFile, writeFile } from '@/lib/appPos';
import { errorMessage } from '@/lib/notifications';
import { API } from './addresses';
import { findSeller, sellerStillValid } from './seller';
import { locale, t } from '@/lib/i18n';

/**
 * What the app's POS knows and keeps on the phone:
 *   session  sign-in on this phone: { token, user, store_id }
 *   data     everything the screen shows (PosAppController::data), as of savedAt
 *   seller   who scanned their code
 *   queue    sales the server does not have yet
 */
const REFRESH_EVERY = 2 * 60 * 1000;
const RETRY_EVERY = 15 * 1000; // the phone says it is online a moment before the server can be reached
const OFFLINE_DAYS = 7; // longer without contact: a blocked member or expired subscription would go unnoticed
export const TIMEOUT = 10000;

let state = { ready: false, session: null, data: null, savedAt: 0, seller: null, sellerError: '', queue: [], online: navigator.onLine, sending: false, signedOut: false, blocked: '', qr: null, storeChoice: null };
const listeners = new Set();
export const get = () => state;
export function set(change) {
    state = { ...state, ...change };
    listeners.forEach((l) => l());
}
export const usePosStore = () => useSyncExternalStore((l) => { listeners.add(l); return () => listeners.delete(l); }, get);

/** No usable answer: no connection, server down, or a Wi-Fi login page in between. */
export const isUnreachable = (error) => Boolean(error.unreachable) || (!error.response && Boolean(error.request)) || [408, 502, 503, 504].includes(error.response?.status) || error.response?.status >= 520;

export function notOurAnswer() {
    return Object.assign(new Error(t('Could not reach the server. Check your internet connection and try again.')), { unreachable: true });
}

export const sellerHeader = (seller) => (seller ? `${seller.id}:${seller.key}` : '');

function applyHeaders() {
    axios.defaults.headers.common.Accept = 'application/json';
    axios.defaults.headers.common['X-Locale'] = locale;
    axios.defaults.headers.common.Authorization = `Bearer ${state.session?.token}`;
    axios.defaults.headers.common['X-Pos-Seller'] = sellerHeader(state.seller);
}

/* ---------- start ---------- */

export async function start() {
    const [session, saved, seller, qr, names] = await Promise.all([readFile('session.json'), readFile('data.json'), readFile('seller.json'), readFile('qr.json'), queuedFiles()]);
    const mine = saved && session && saved.data.store.id === session.store_id && String(saved.data.user.id) === String(session.user.id);
    const queue = (await Promise.all(names.map((n) => readFile(`queue/${n}`)))).filter(Boolean).sort((a, b) => a.sold_at.localeCompare(b.sold_at));

    // The app was closed while a sale was being saved: it counts, so it must not be charged again.
    const cut = queue.filter((s) => s.state === 'sending');
    for (const sale of cut) {
        sale.state = 'waiting';
        await writeFile(`queue/${sale.uuid}.json`, sale);
    }
    if (cut.length) {
        window.localStorage.removeItem('soipos.pos.cart');
        setTimeout(() => toast.info(t('The app closed during sale {{receipt_no}}', { receipt_no: cut[0].sale.receipt_no }), { description: t('It was saved. Do not charge the customer again.'), duration: 15000 }), 500);
    }

    const data = mine ? saved.data : null;
    set({ ready: true, session, data, savedAt: mine ? saved.savedAt : 0, blocked: mine ? saved.blocked ?? '' : '', seller: data && seller && sellerStillValid(seller, data) ? seller : null, qr, queue });
    applyHeaders();
    if (!session) return;

    sync();
    setInterval(sync, REFRESH_EVERY);
    setInterval(() => { if (!state.online && navigator.onLine && !document.hidden) sync(); }, RETRY_EVERY);
    window.addEventListener('online', sync);
    window.addEventListener('offline', () => set({ online: false }));
    document.addEventListener('visibilitychange', () => { if (!document.hidden) sync(); });
}

/** Too long without contact with the server. */
export const isStale = () => Boolean(state.data) && Date.now() - state.savedAt > OFFLINE_DAYS * 24 * 60 * 60 * 1000;

/* ---------- talking to the server ---------- */

let running = null;
let again = false;

/** Send waiting sales, then read products, stock and settings again. One at a time. */
export function sync() {
    if (running) {
        again = true;
        return running;
    }
    running = (async () => {
        do {
            again = false;
            await sendQueue();
            await refresh();
        } while (again && state.online);
    })().finally(() => { running = null; });
    return running;
}

async function refresh() {
    if (!state.session) return;
    try {
        const { data } = await axios.get(`${API}/data`, { timeout: TIMEOUT * 2 });
        if (!Array.isArray(data?.products)) throw notOurAnswer();
        const seller = state.seller && sellerStillValid(state.seller, data) ? state.seller : null;
        if (state.seller && !seller) await deleteFile('seller.json');
        set({ data, savedAt: Date.now(), online: true, signedOut: false, blocked: '', seller });
        applyHeaders();
        await writeFile('data.json', { data, savedAt: state.savedAt, blocked: '' });
        await keepQr(data.duitnowQr);
    } catch (error) {
        if (isUnreachable(error)) {
            set({ online: false });
        } else if (error.response?.status === 401) {
            set({ online: true, signedOut: true });
        } else if ([402, 403].includes(error.response?.status)) {
            set({ online: true, blocked: errorMessage(error) });
            if (state.data) await writeFile('data.json', { data: state.data, savedAt: state.savedAt, blocked: state.blocked });
        } else {
            set({ online: true });
            toast.error(t('Could not update products and stock'), { id: 'refresh', description: errorMessage(error) });
        }
    }
}

/** The DuitNow QR is needed to take payment, so the phone keeps the picture itself. */
async function keepQr(path) {
    if (!path) {
        if (state.qr) { await deleteFile('qr.json'); set({ qr: null }); }
        return;
    }
    if (state.qr?.path === path) return;
    try {
        const { data } = await axios.get(`${API}/duitnow-qr`, { responseType: 'blob', timeout: TIMEOUT * 2 });
        const qr = { path, src: await toDataUrl(data) };
        await writeFile('qr.json', qr);
        set({ qr });
    } catch { /* tried again at the next refresh */ }
}

/* ---------- sales waiting to be sent ---------- */

export const toDataUrl = (blob) => new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
});

/** Keeps a sale safe on the phone, replacing what was saved about it before. */
export async function keepSale(sale) {
    await writeFile(`queue/${sale.uuid}.json`, sale);
    set({ queue: [...state.queue.filter((s) => s.uuid !== sale.uuid), sale] });
}

export async function forgetSale(uuid) {
    await deleteFile(`queue/${uuid}.json`);
    set({ queue: state.queue.filter((s) => s.uuid !== uuid) });
}

async function sendQueue() {
    const waiting = state.queue.filter((s) => s.state !== 'sending');
    if (!waiting.length) return;
    set({ sending: true });
    let sent = 0;
    for (const sale of waiting) {
        // Use today's sign-in for its store; otherwise the one the sale was made with.
        const token = state.session?.store_id === sale.store_id && !state.signedOut ? state.session.token : sale.token;
        const config = { timeout: TIMEOUT * 3, headers: { Authorization: `Bearer ${token}`, 'X-Pos-Seller': sellerHeader(sale.seller) } };
        try {
            let { saved } = sale;
            if (!saved) {
                const { data } = await axios.post(`${API}/sales`, sale.payload, config);
                if (!data?.sale?.id) throw notOurAnswer();
                saved = { id: data.sale.id, payment_id: data.sale.payments?.at(-1)?.id };
                sent += 1;
                if (sale.proof) await keepSale({ ...sale, saved, state: 'waiting', error: '' });
            }
            if (sale.proof && saved.payment_id) await sendProof(sale, saved, config);
            await forgetSale(sale.uuid);
        } catch (error) {
            if (isUnreachable(error)) {
                set({ online: false });
                break;
            }
            const current = state.queue.find((s) => s.uuid === sale.uuid) ?? sale;
            await keepSale({ ...current, error: error.response?.status === 401 ? t('Sign in again to {{store_name}} to send this sale.', { store_name: sale.store_name }) : errorMessage(error) });
        }
    }
    set({ sending: false });
    if (sent) toast.success(sent === 1 ? t('The offline sale was sent.') : t('{{sent}} offline sales were sent.', { sent }));
}

async function sendProof(sale, saved, config) {
    const photo = await (await fetch(sale.proof)).blob();
    const body = new FormData();
    body.append('proof', photo, 'payment-proof.jpg');
    try {
        await axios.post(`${API}/sales/${saved.id}/payments/${saved.payment_id}/proof`, body, config);
    } catch (error) {
        if (isUnreachable(error)) throw error; // the sale is saved; only the photo is tried again
        toast.warning(t('The payment proof photo of {{receipt_no}} was not saved', { receipt_no: sale.sale.receipt_no }), { description: errorMessage(error), duration: 10000 });
    }
}

/* ---------- who is selling ---------- */

/** Returns false when the code is nobody's here. */
export async function scanSeller(code) {
    const seller = state.data && findSeller(code, state.data);
    if (!seller) {
        set({ sellerError: t('This is not the code of anyone in this store.') });
        return false;
    }
    await setSeller(seller);
    return true;
}

/** The POS is now open under this person's name. */
export async function setSeller(seller) {
    set({ seller, sellerError: '' });
    applyHeaders();
    await writeFile('seller.json', seller);
}

export async function lockPos() {
    set({ seller: null, sellerError: '' });
    applyHeaders();
    await deleteFile('seller.json');
}

export const signOut = () => endSession(API);
