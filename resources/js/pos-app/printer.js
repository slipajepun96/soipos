import { useSyncExternalStore } from 'react';
import { registerPlugin } from '@capacitor/core';
import { DOTS_PER_MM, escpos } from './escpos';
import { toDataUrl } from './store';
import { t } from '@/lib/i18n';

/**
 * The Bluetooth receipt printer of this device: ios/App/App/ReceiptPrinterPlugin.swift and
 * android/app/src/main/java/dev/slipa/soipos/ReceiptPrinterPlugin.java. Chosen once per device, whoever sells.
 */
const ReceiptPrinter = registerPlugin('ReceiptPrinter');
const KEY = 'soipos.printer';

const read = () => { try { return JSON.parse(window.localStorage.getItem(KEY)); } catch { return null; } };
let printer = read();
const listeners = new Set();

/** { id, name, paper: 58 | 80 }, or null. */
export const getPrinter = () => printer;
export const usePrinter = () => useSyncExternalStore((l) => { listeners.add(l); return () => listeners.delete(l); }, getPrinter);
export function setPrinter(value) {
    printer = value;
    if (value) window.localStorage.setItem(KEY, JSON.stringify(value));
    else window.localStorage.removeItem(KEY);
    listeners.forEach((l) => l());
}

/** [{ id, name, printer }], the likely printers first. */
export async function findPrinters() {
    const { devices } = await ReceiptPrinter.search();
    const likely = (d) => d.printer || /print|receipt|thermal|\bpos|rpp|mtp|mpt|\bpt-?\d|xp-|tm-|58|80mm/i.test(d.name);
    return devices.map((d) => ({ ...d, printer: likely(d) })).sort((a, b) => b.printer - a.printer);
}

export const openBluetoothSettings = () => ReceiptPrinter.openSettings();

const HELP = {
    off: t('Turn on Bluetooth, then try again.'),
    denied: t("Allow Bluetooth for SoiPOS in the phone's settings."),
    missing: t('Check that the printer is on, near this device, and not in use by another phone.'),
    unsupported: t('Choose another printer.'),
    busy: t('Wait until the last receipt is printed.'),
};
export const printerError = (error) => [t(error.message), HELP[error.code]].filter(Boolean).join('. ').replace('..', '.');

/** file: a PDF or a picture. */
export async function printFile(file, to = printer) {
    const base64 = async (blob) => (await toDataUrl(blob)).split(',')[1];
    const sources = file.type.startsWith('application/pdf')
        ? (await ReceiptPrinter.pdfToImages({ data: await base64(file), dotsPerMm: DOTS_PER_MM })).images.map((i) => `data:image/png;base64,${i}`)
        : [await toDataUrl(file)];
    const images = await Promise.all(sources.map(async (src) => {
        const image = new Image();
        image.src = src;
        await image.decode();
        return image;
    }));
    const commands = escpos(images, to.paper);
    await ReceiptPrinter.send({ id: to.id, data: await base64(new Blob([commands])) });
}
