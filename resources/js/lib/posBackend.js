import axios from 'axios';
import { router } from '@inertiajs/react';
import { attachProofToNewSale } from '@/Components/sales/PaymentProof';
import { printPdf } from '@/lib/print';

/**
 * What the POS screen does besides showing things, on the website. The POS inside the phone app
 * uses resources/js/pos-app/backend.jsx instead (see vite.app.config.js): keep both alike.
 */

/** Save a sale. Returns it, or throws (see errorMessage). */
export async function checkout(payload, proof) {
    const { data } = await axios.post(route('sales.checkout'), payload);
    if (proof) await attachProofToNewSale(data.sale, proof);
    return data.sale;
}

/** Read stock again after a sale. */
export const refreshStock = () => router.reload({ only: ['availableStock'] });

/** Someone scanned their code. callbacks: onError({ code }), onFinish() */
export const unlock = (code, callbacks = {}) => router.post(route('pos.unlock'), { code }, { preserveState: true, preserveScroll: true, ...callbacks });

export const lock = () => router.post(route('pos.lock.store'));

/** callbacks: onSuccess(), onError(errors by field), onFinish() */
export const voidSale = (sale, { reason, code }, callbacks) => router.post(
    route('sales.void', sale.id), { reason, manager_code: code }, { preserveScroll: true, preserveState: true, ...callbacks },
);

/** Throws when the receipt cannot be loaded. A joint checkout prints one combined receipt. */
export const printReceipt = (sale) => printPdf(route(sale.joint ? 'sales.joint.receipt' : 'sales.receipt', sale.id));

/** Whether the server can be asked now (the phone app also sells without a connection). */
export const useOnline = () => true;

/** Connection notice above the products (phone app only). */
export const PosStatus = () => null;

/** Face ID / Touch ID on the lock screen (iPhone and iPad app only). */
export const BiometricUnlock = () => null;

/** The Bluetooth receipt printer (phone app only). */
export const PrinterChoice = () => null;
