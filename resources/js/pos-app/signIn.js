import axios from 'axios';
import { deleteFile, writeFile } from '@/lib/appPos';
import { leavePage } from '@/lib/loading';
import { errorMessage } from '@/lib/notifications';
import { POS_PAGE, SERVER, openPage } from './addresses';
import { TIMEOUT, get, set } from './store';
import { STORED, locale, t } from '@/lib/i18n';

/** Logging in on the app's own screen: see AppSignInController. */
let credentials = null; // only while a store is being chosen

/** Returns the errors by field; on success the next page opens. */
export async function logIn({ email, password, store_id: storeId = null }) {
    try {
        const { data } = await axios.post(`${SERVER}/api/app/login`, { email, password, store_id: storeId }, { timeout: TIMEOUT * 2, headers: { 'X-Locale': locale } });
        if (data.stores) {
            credentials = { email, password };
            set({ storeChoice: { stores: data.stores, user: data.user, errors: {} } });
            return {};
        }
        if (!data.token) throw new Error(t('Could not reach the server. Check your internet connection and try again.'));
        credentials = null;
        if (data.user.locale) window.localStorage.setItem(STORED, data.user.locale); // the language of their account, from the next page on
        // Someone else may have used this phone before: their card does not stay open.
        await deleteFile('seller.json');
        await writeFile('session.json', { token: data.token, user: data.user, store_id: data.store_id });
        if (data.user.role === 'cashier') { leavePage(); window.location.replace(POS_PAGE); }
        else openPage(data.store_id ? '/home' : '/company'); // no store: all of the owner's are closed
        return {};
    } catch (error) {
        const bag = error.response?.data?.errors;
        if (bag) return Object.fromEntries(Object.entries(bag).map(([k, v]) => [k, [v].flat()[0]]));
        return { password: errorMessage(error) };
    }
}

export async function chooseStore(id) {
    const errors = await logIn({ ...credentials, store_id: id });
    if (Object.keys(errors).length) set({ storeChoice: { ...get().storeChoice, errors: { store_id: Object.values(errors)[0] } } });
}
