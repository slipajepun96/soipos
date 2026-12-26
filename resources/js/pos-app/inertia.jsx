import { forwardRef, useState } from 'react';
import { toast } from 'sonner';
import { leavePage } from '@/lib/loading';
import { LOGIN_PAGE } from './addresses';
import { chooseStore, logIn } from './signIn';
import { get, signOut, sync, usePosStore } from './store';
import { t } from '@/lib/i18n';

/**
 * Stands in for @inertiajs/react in the app's own POS, for the screens it shares with the website
 * (see vite.app.config.js). Page data comes from the phone; links open the app's other screens (pages.jsx).
 */
export const Head = () => null;

export function usePage() {
    const { data, seller, sellerError, storeChoice } = usePosStore();
    if (storeChoice) return { component: 'Auth/ChooseStore', props: { auth: { user: storeChoice.user }, errors: storeChoice.errors } };

    return {
        component: 'Sales/Pos',
        props: { auth: { user: data.user }, store: data.store, company: data.company, seller, errors: sellerError ? { code: sellerError } : {} },
    };
}

async function logOut() {
    if (get().storeChoice) { // not signed in yet
        window.location.reload();
        return;
    }
    const stop = leavePage();
    await sync();
    if (!get().online) {
        stop();
        toast.error(t('You need a connection to log out'), { description: t('To stop others from selling, lock the POS instead.') });
        return;
    }
    await signOut();
    window.location.replace(LOGIN_PAGE);
}

export const Link = forwardRef(({ href, method, as, preserveScroll, preserveState, onClick, ...props }, ref) => (method
    ? <button ref={ref} type="button" {...props} onClick={(e) => { onClick?.(e); logOut(); }} />
    : <a ref={ref} href={href} {...props} onClick={(e) => { onClick?.(e); if (!e.defaultPrevented) leavePage(); }} />));
Link.displayName = 'Link';

export const router = {
    post: (name, data) => (name === 'store.select' ? chooseStore(data.store_id) : undefined),
    reload: ({ onFinish } = {}) => { sync().finally(() => onFinish?.()); },
    on: () => () => {},
};

/** As much of Inertia's form helper as the login screen uses. */
export function useForm(initial) {
    const [data, setData] = useState(initial);
    const [errors, setErrors] = useState({});
    const [processing, setProcessing] = useState(false);

    return {
        data,
        errors,
        processing,
        setData: (key, value) => setData((d) => ({ ...d, [key]: value })),
        reset: (key) => setData((d) => ({ ...d, [key]: initial[key] })),
        post: async (name, { onFinish } = {}) => {
            setProcessing(true);
            setErrors(await logIn(data));
            setProcessing(false);
            onFinish?.();
        },
    };
}
