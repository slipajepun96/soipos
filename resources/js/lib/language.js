import axios from 'axios';
import { toast } from 'sonner';
import { hasAppPos } from '@/lib/appPos';
import { STORED, locale, t } from '@/lib/i18n';
import { leavePage } from '@/lib/loading';
import { errorMessage } from '@/lib/notifications';

/** Website: someone logged in whose account is in the other language. Texts are read once, so load the page again. */
export function followLanguage(router) {
    router.on('navigate', ({ detail: { page } }) => {
        if (page.props.locale && page.props.locale !== locale) window.location.reload();
    });
}

/**
 * Show SoiPOS in another language. The website remembers it in a cookie, and in the account of whoever is
 * signed in; the phone app keeps it on the phone, so it also works without a connection.
 */
export async function changeLanguage(code) {
    if (code === locale) return;
    const stop = leavePage();
    const saving = axios.put(route('language.update'), { locale: code }, { timeout: 5000 });
    if (hasAppPos) {
        window.localStorage.setItem(STORED, code);
        await saving.catch(() => {}); // no connection, or nobody signed in: the phone knows it
    } else {
        try {
            await saving;
        } catch (error) {
            stop();
            toast.error(t('Language not changed'), { description: errorMessage(error) });
            return;
        }
    }
    // The Malay addresses (/ms) stay Malay: English has the address without it.
    const { pathname, search } = window.location;
    if (code !== 'ms' && /^\/ms(\/|$)/.test(pathname)) window.location.replace((pathname.slice(3) || '/') + search);
    else window.location.reload();
}
