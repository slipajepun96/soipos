import axios from 'axios';
import { newUuid } from '@/lib/uuid';
import { SERVER } from './addresses';
import { locale } from '@/lib/i18n';

/**
 * Asking the website for the data of the app's screens. Its address is another one than the app's, so
 * there are no cookies: the sign-in goes along in a header (App\Support\AppPages).
 */
const guest = `guest-${newUuid()}`; // nobody signed in: only holds messages, for the forgot-password screen
let token = null;
export const setToken = (value) => { token = value || null; };

export const pageHeaders = () => ({ 'X-App-Token': token ?? guest, 'X-Locale': locale });

/** Files and pages on the website that need the sign-in. Uploaded pictures (/storage) are public. */
export const needsSignIn = (url) => url.origin === new URL(SERVER).origin && !url.pathname.startsWith('/storage/');

/** Every request of the screens, Inertia's too, goes through axios. */
export function connectToServer() {
    axios.defaults.headers.common['X-Requested-With'] = 'XMLHttpRequest';
    axios.interceptors.request.use((config) => {
        const url = new URL(config.url, window.location.href);
        if (url.origin === window.location.origin) config.url = SERVER + url.pathname + url.search; // e.g. reloading this page
        if (config.url.startsWith(`${SERVER}/`)) {
            config.headers.set(pageHeaders());
            config.headers.set('X-App-Page', window.location.pathname + window.location.search);
        }
        return config;
    });
    // Pictures come as "/storage/…", which is on the website and not in the app.
    const pictures = (data) => (typeof data === 'string' ? data.replace(/"\\?\/storage\\?\//g, `"${SERVER}/storage/`) : data);
    axios.defaults.transformResponse = [pictures, ...[axios.defaults.transformResponse].flat()];
}
