import axios from 'axios';
import { toast } from 'sonner';
import { deleteFile, writeFile } from '@/lib/appPos';
import { leavePage } from '@/lib/loading';
import { errorMessage } from '@/lib/notifications';
import { API, POS_PAGE, SERVER } from './routes';
import { TIMEOUT, get, set } from './store';

/** Logging in on the app's own screen: see AppSignInController. */
let credentials = null; // only while a store is being chosen

/** Returns the errors by field; on success the next page opens. */
export async function logIn({ email, password, store_id: storeId = null }) {
    try {
        const { data } = await axios.post(`${SERVER}/api/app/login`, { email, password, store_id: storeId }, { timeout: TIMEOUT * 2 });
        if (data.stores) {
            credentials = { email, password };
            set({ storeChoice: { stores: data.stores, user: data.user, errors: {} } });
            return {};
        }
        if (!data.ticket) throw new Error('Could not reach the server. Check your internet connection and try again.');
        credentials = null;
        // Someone else may have used this phone before: their card does not stay open.
        await deleteFile('seller.json');
        if (!data.token) {
            enterWebsite(data.ticket);
            return {};
        }
        await writeFile('session.json', { token: data.token, user: data.user, store_id: data.store_id });
        if (data.user.role === 'cashier') { leavePage(); window.location.replace(POS_PAGE); }
        else enterWebsite(data.ticket);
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

/** A normal form, so the window itself goes there and gets the website's session. */
function enterWebsite(ticket, to = '') {
    const form = document.createElement('form');
    form.method = 'post';
    form.action = `${SERVER}/app/enter`;
    Object.entries({ ticket, to }).forEach(([name, value]) => {
        const input = document.createElement('input');
        input.type = 'hidden';
        input.name = name;
        input.value = value;
        form.append(input);
    });
    document.body.append(form);
    leavePage();
    form.submit();
}

/** The website's session ended: start a new one with this phone's sign-in. False = not possible now. */
export async function openWebsite(to) {
    // Straight back again means the website does not keep the session: do not go round in circles.
    const last = Number(window.sessionStorage.getItem('soipos.website') || 0);
    window.sessionStorage.setItem('soipos.website', String(Date.now()));
    if (Date.now() - last < 8000) {
        setTimeout(() => toast.error('This page could not be opened', { description: 'Log out and log in again. The POS still works.' }), 500);
        return false;
    }
    try {
        const { data } = await axios.post(`${API}/website-ticket`, null, { timeout: TIMEOUT });
        if (!data.ticket) return false;
        enterWebsite(data.ticket, to);
        return true;
    } catch (error) {
        if (error.response?.status === 401) set({ signedOut: true });
        return false;
    }
}
