import { Capacitor } from '@capacitor/core';
import { menuController } from '@ionic/core/components';
import axios from 'axios';
import { router } from '@inertiajs/react';
import { toast } from 'sonner';
import { confirmDialog } from '@/Components/ui/confirm-dialog';
import { leavePage } from '@/lib/loading';
import { appUrl, endSession, hasAppPos, queuedFiles, readFile, writeFile } from '@/lib/appPos';
import { t } from '@/lib/i18n';

/** Running inside the iPhone / Android app (not a browser or home-screen shortcut). */
export const isNativeApp = Capacitor.isNativePlatform();

// Links that answer with a file instead of a page.
const FILE_LINK = /\/(pdf|csv|receipt|receipt\/a4|invoice|slips|summary|proof)$/;

const toBase64 = (blob) => new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(',')[1]);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
});

const extension = (type) => ({ 'application/pdf': 'pdf', 'text/csv': 'csv', 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp' }[type] ?? 'pdf');

/** Show a file in the phone's own viewer, which can print, share and save it. */
export async function openBlob(blob, filename) {
    const [{ Filesystem, Directory }, { FileViewer }] = await Promise.all([import('@capacitor/filesystem'), import('@capacitor/file-viewer')]);
    const type = blob.type.split(';')[0];
    const path = (filename || `SoiPOS-${Date.now()}.${extension(type)}`).replace(/[^\w.-]+/g, '-');
    const { uri } = await Filesystem.writeFile({ path, data: await toBase64(blob), directory: Directory.Cache });
    await FileViewer.openDocumentFromLocalPath({ path: uri });
}

/** Set by the app's own screens: how to sign in for a file on the server (null = not one of its files). */
let fileHeaders = () => null;

/** In the app: a function that downloads this file with the app's sign-in. Null when its address works as it is. */
export function signedFile(href) {
    const headers = fileHeaders(new URL(href, window.location.href));
    return headers && (async () => {
        const response = await fetch(href, { headers });
        if (!response.ok) throw new Error(t('The server answered with error {{status}}.', { status: response.status }));
        return response.blob();
    });
}

/** The app has no browser tabs: files open in the phone's viewer, pages in an in-app browser. */
async function openUrl(href) {
    const url = new URL(href, window.location.href);
    const inBrowser = async () => (await import('@capacitor/browser')).Browser.open({ url: url.href });
    const headers = fileHeaders(url);
    if (!headers && url.origin !== window.location.origin) return inBrowser();

    const loading = toast.loading(t('Opening…'));
    try {
        // With the app's own session; the phone's browser is not logged in.
        const response = await fetch(url, headers ? { headers } : { credentials: 'same-origin' });
        if (!response.ok) throw new Error(t('The server answered with error {{status}}.', { status: response.status }));
        if (response.headers.get('content-type')?.startsWith('text/html')) {
            if (FILE_LINK.test(url.pathname)) throw new Error(t('You are signed out. Sign in again and retry.'));
            await inBrowser();
        } else {
            const filename = response.headers.get('content-disposition')?.match(/filename="?([^";]+)"?/)?.[1];
            await openBlob(await response.blob(), filename);
        }
        toast.dismiss(loading);
    } catch (e) {
        toast.error(t('Could not open the file'), { id: loading, description: e?.message });
    }
    return null;
}

/** Android back button: close what is open, then go back, then leave the app. */
async function handleBackButton() {
    const { App } = await import('@capacitor/app');
    App.addListener('backButton', async ({ canGoBack }) => {
        if (document.querySelector('[role="dialog"][data-state="open"], [role="alertdialog"][data-state="open"], [role="menu"][data-state="open"], [role="listbox"][data-state="open"]')) {
            document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
        } else if (await menuController.isOpen()) {
            menuController.close();
        } else if (canGoBack && !['/home', '/login', '/admin'].includes(window.location.pathname)) {
            window.history.back();
        } else {
            App.minimizeApp();
        }
    });
}

/* ---------- app version 1.0, which opens the website's pages: handing over to the app's own POS ---------- */

/** Make sure the app's POS is signed in as this user in this store, with a token from this website session. */
async function signInAppPos({ auth, store }) {
    const session = await readFile('session.json');
    if (session && String(session.user.id) === String(auth.user.id) && session.store_id === store.id) return;
    const { data } = await axios.post(route('pos.app.open'));
    await writeFile('session.json', data);
}

/** Platform support has no card, and uses the website's POS. */
const usesAppPos = ({ auth, store }) => Boolean(store && auth?.user && !auth.user.is_master_admin);

async function openAppPos(props, search = '') {
    const stop = leavePage();
    try {
        await signInAppPos(props);
        window.location.href = appUrl(`index.html?pos${search.replace(/^\?/, '&')}`);
    } catch (error) {
        stop();
        toast.error(t('Could not open the POS'), { description: error.response?.data?.message ?? t('Check your internet connection and try again.') });
    }
}

async function logOut() {
    const waiting = (await queuedFiles()).length;
    if (waiting && !(await confirmDialog({
        title: t('{{count}} sales are not sent yet', { count: waiting }),
        description: t('Open the POS while connected to send them first. If you log out now, they stay on this device until someone signs in to the POS here again.'),
        confirmLabel: t('Log out anyway'),
    }))) return;
    await endSession('/api/pos');
    loggingOut = true;
    router.post(route('logout'));
}
let loggingOut = false;

/** Called once by the website (app.jsx). */
export function connectAppPos(initialPage) {
    if (!hasAppPos) return;

    const arrived = ({ component, props, url }) => {
        if (window.location.hash === '#app-logout') {
            window.history.replaceState(window.history.state, '', url);
            if (props.auth?.user) { logOut(); return; }
        }
        if (component === 'Auth/Login') {
            // The app has its own login screen; a phone still signed in there comes straight back (pos-app/signIn.js).
            document.body.classList.add('is-leaving'); // the loading logo, not for a moment the website's own form
            window.location.replace(appUrl(`index.html?website=${encodeURIComponent(props.intended ?? '')}`));
        } else if (!usesAppPos(props)) {
            // nothing to hand over
        } else if ((component === 'Sales/Pos' && !props.joint) || (component === 'Sales/PosLock' && !props.forJointEvent)) {
            openAppPos(props, new URL(url, window.location.href).search);
        } else {
            // Another store or user since the POS was opened: let it follow.
            readFile('session.json').then((session) => session && signInAppPos(props)).catch(() => {});
        }
    };
    let page = initialPage;
    router.on('navigate', (event) => { page = event.detail.page; arrived(page); }); // also for the first page
    router.on('before', (event) => {
        const { url, method } = event.detail.visit;
        if (url.pathname === '/pos' && method === 'get' && usesAppPos(page.props)) {
            openAppPos(page.props, url.search);
            return false;
        }
        if (url.pathname === '/logout' && !loggingOut) {
            logOut();
            return false;
        }
        return undefined;
    });
}

/** Called once at start-up, by the website and by the app's own screens. Does nothing in a browser. */
export function setupNativeApp(options = {}) {
    if (!isNativeApp) return;
    fileHeaders = options.fileHeaders ?? fileHeaders;

    window.open = (url) => { if (url) openUrl(url); return null; };
    document.addEventListener('click', (e) => {
        const link = e.target.closest?.('a[href]');
        if (!link || !/^https?:$/.test(link.protocol)) return;
        if (link.target !== '_blank' && !((fileHeaders(new URL(link.href)) || link.origin === window.location.origin) && FILE_LINK.test(link.pathname))) return;
        e.preventDefault();
        openUrl(link.href);
    }, true);
    if (Capacitor.getPlatform() === 'android') handleBackButton();
}
