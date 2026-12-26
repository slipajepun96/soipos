import '@fontsource-variable/inter';
import '@ionic/react/css/core.css';
import '../../css/app.css';
import loading from '../../loading.html?raw';

import { createRoot } from 'react-dom/client';
import { useMemo } from 'react';
import { IonApp, setupIonicReact } from '@ionic/react';
import { CloudOff, ShieldAlert } from 'lucide-react';
import { Button } from '@/Components/ui/button';
import { ConfirmDialogHost } from '@/Components/ui/confirm-dialog';
import { Toaster } from '@/Components/ui/sonner';
import AppFrame from '@/Layouts/AppFrame';
import { setupNativeApp } from '@/lib/native';
import ChooseStore from '@/Pages/Auth/ChooseStore';
import Login from '@/Pages/Auth/Login';
import Pos from '@/Pages/Sales/Pos';
import PosLock from '@/Pages/Sales/PosLock';
import Message from './Message';
import { POS_PAGE, SERVER, openPage } from './addresses';
import { route } from './routes';
import { needsSignIn, pageHeaders, setToken } from './server';
import { get, isStale, set, start, sync, usePosStore } from './store';
import { remainingStock } from './stock';
import { t } from '@/lib/i18n';

/**
 * The phone app starts here (index.html): logging in and the POS, which also works without a connection.
 * All other screens are in pages.html (pages.jsx).
 */
window.route = route;
setupIonicReact();
setupNativeApp({
    fileHeaders: (url) => {
        setToken(get().session?.token);
        return needsSignIn(url) ? { Authorization: `Bearer ${get().session?.token}`, ...pageHeaders(), Accept: '*/*' } : null;
    },
});

const params = new URLSearchParams(window.location.search);

/** The loading logo of the page itself (resources/loading.html), while products are read the first time. */
const Loading = () => <div dangerouslySetInnerHTML={{ __html: loading }} />;

function SignIn() {
    const { storeChoice, queue } = usePosStore();
    if (storeChoice) return <ChooseStore stores={storeChoice.stores} currentStoreId={null} isOwner={false} />;

    return <Login status={queue.length ? t('{{count}} sales on this device will be sent after you log in.', { count: queue.length }) : null} />;
}

function PosApp() {
    const { session, data, seller, queue, online, signedOut, blocked, qr } = usePosStore();
    const stock = useMemo(() => data && remainingStock(data, queue.filter((s) => !s.saved && s.store_id === data.store.id)), [data, queue]);

    // Their pictures are on the server ("/storage/…"), not in the app.
    const products = useMemo(() => data?.products.map((p) => (p.product_img_address?.startsWith('/') ? { ...p, product_img_address: SERVER + p.product_img_address } : p)), [data]);

    if (!session || signedOut) return <SignIn />;
    if (blocked) {
        return <Message icon={ShieldAlert} title={t('The POS is closed')} text={blocked}><Button onClick={sync}>{t('Try again')}</Button><Button variant="outline" onClick={() => openPage('/home')}>{t('Home')}</Button></Message>;
    }
    if (!data) {
        return online ? <Loading /> : <Message icon={CloudOff} title={t("Can't reach SoiPOS")} text={t('The POS needs a connection the first time it opens on this device. After that it also works without one.')}><Button onClick={sync}>{t('Try again')}</Button></Message>;
    }
    if (isStale()) {
        return <Message icon={CloudOff} title={t('Connect to the internet')} text={t('The POS has had no connection for 7 days. Connect once to continue selling.')}><Button onClick={sync}>{t('Try again')}</Button></Message>;
    }

    return (
        <AppFrame>
            {seller ? <Pos {...data} availableStock={stock} duitnowQr={data.duitnowQr && (qr?.src ?? SERVER + data.duitnowQr)} products={products} /> : <PosLock />}
        </AppFrame>
    );
}

(async () => {
    await start();
    const { session } = get();
    const { pathname, search } = window.location;
    if (params.has('login')) {
        if (session) set({ signedOut: true }); // the other screens were told so; the POS asks again itself
        window.history.replaceState(null, '', POS_PAGE);
    } else if (pathname !== '/' && !pathname.endsWith('.html')) { // reloaded on, or back to, another screen
        openPage(pathname + search);
        return;
    } else if (session && !params.has('pos')) {
        // Opening the app: cashiers go to the POS, others home (without a connection, to the POS).
        if (session.user.role !== 'cashier' && navigator.onLine) {
            openPage(session.store_id ? '/home' : '/company');
            return;
        }
        window.history.replaceState(null, '', POS_PAGE);
    }
    createRoot(document.getElementById('app')).render(
        <IonApp>
            <PosApp />
            <ConfirmDialogHost />
            <Toaster />
        </IonApp>,
    );
})();
