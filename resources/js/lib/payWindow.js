import { isNativeApp } from '@/lib/native';

const NAME = 'soipos-pay';
const SIZE = 'popup,width=480,height=820';

/**
 * CHIP's payment page with the DuitNow QR. It does not allow being shown inside our page, so it gets
 * its own window on a computer, and the in-app browser in the phone app. The POS closes it once paid.
 */
let win = null;

/** Call this in the click itself: browsers block windows opened later. */
export function preparePayWindow() {
    if (isNativeApp) return;
    win = window.open('', NAME, SIZE);
    try {
        win.document.title = 'DuitNow QR';
        win.document.body.innerHTML = '<p style="font-family:system-ui,sans-serif;text-align:center;margin-top:40vh;color:#64748b">Getting the DuitNow QR…</p>';
    } catch { /* blocked, or still on CHIP's page */ }
}

/** Returns false when the browser blocked it: then it takes another click. */
export async function showPayWindow(url) {
    if (isNativeApp) {
        await (await import('@capacitor/browser')).Browser.open({ url });
        return true;
    }
    if (!win || win.closed) win = window.open(url, NAME, SIZE);
    else win.location = url;
    win?.focus();
    return Boolean(win);
}

export async function closePayWindow() {
    try {
        if (isNativeApp) await (await import('@capacitor/browser')).Browser.close();
        else win?.close();
    } catch { /* already closed */ }
    win = null;
}
