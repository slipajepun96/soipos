import { Capacitor } from '@capacitor/core';
import { Directory, Encoding, Filesystem } from '@capacitor/filesystem';

/**
 * Shared by the website (when it runs inside the phone app) and the app's own POS
 * (resources/js/pos-app): the POS files on the phone, and going from one to the other.
 * The two have different addresses, so they can only share the phone's storage.
 */

/** This app version has its own POS (older ones show the website's). */
export const hasAppPos = Capacitor.isNativePlatform() && /SoiPOSApp\/2/.test(navigator.userAgent);

/** The app's own pages, e.g. capacitor://localhost. */
export const appUrl = (path = '') => `${window.WEBVIEW_SERVER_URL}/${path}`;

const at = (path) => ({ path: `pos/${path}`, directory: Directory.LibraryNoCloud, encoding: Encoding.UTF8 });

/** null when the file is missing or damaged. */
export async function readFile(path) {
    try {
        return JSON.parse((await Filesystem.readFile(at(path))).data);
    } catch {
        return null;
    }
}

export const writeFile = (path, value) => Filesystem.writeFile({ ...at(path), data: JSON.stringify(value), recursive: true });

export async function deleteFile(path) {
    try { await Filesystem.deleteFile(at(path)); } catch { /* already gone */ }
}

/** Sales not sent to the server yet, one file each. */
export async function queuedFiles() {
    try {
        return (await Filesystem.readdir(at('queue'))).files.map((f) => f.name).filter((n) => n.endsWith('.json'));
    } catch {
        return [];
    }
}

/**
 * Sign the app's POS out. The sign-in stays valid on the server while sales made with it still
 * have to be sent.
 */
export async function endSession(api) {
    const session = await readFile('session.json');
    if (!session) return;
    if ((await queuedFiles()).length === 0) {
        await fetch(`${api}/session`, { method: 'DELETE', headers: { Authorization: `Bearer ${session.token}`, Accept: 'application/json' } }).catch(() => {});
    }
    await Promise.all(['session.json', 'seller.json', 'data.json', 'qr.json'].map(deleteFile));
}
