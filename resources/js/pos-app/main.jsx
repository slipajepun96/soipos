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
import { leavePage } from '@/lib/loading';
import { setupNativeApp } from '@/lib/native';
import ChooseStore from '@/Pages/Auth/ChooseStore';
import Login from '@/Pages/Auth/Login';
import Pos from '@/Pages/Sales/Pos';
import PosLock from '@/Pages/Sales/PosLock';
import { API, POS_PAGE, SERVER, route } from './routes';
import { openWebsite } from './signIn';
import { get, isStale, start, sync, usePosStore } from './store';
import { remainingStock } from './stock';

/**
 * The part of the phone app that is inside the app: logging in and the POS. Everything else is the website,
 * opened in the same window. The app starts here (index.html); unreachable.html is shown when
 * a website page could not be loaded.
 */
window.route = route;
setupIonicReact();
setupNativeApp({ fileHeaders: (url) => (url.href.startsWith(API) ? { Authorization: `Bearer ${get().session?.token}`, Accept: '*/*' } : null) });

const params = new URLSearchParams(window.location.search);
const unreachable = window.location.pathname.endsWith('unreachable.html');
const goTo = (path) => { leavePage(); window.location.replace(SERVER + path); };

function Message({ icon: Icon, title, text, children }) {
    return (
        <div className="flex h-[100dvh] flex-col items-center justify-center gap-3 p-6 text-center">
            <Icon className="h-10 w-10 text-muted-foreground" />
            <h1 className="text-xl font-semibold">{title}</h1>
            <p className="max-w-xs text-sm text-muted-foreground">{text}</p>
            <div className="mt-3 flex w-full max-w-xs flex-col gap-2 [&>*]:h-11">{children}</div>
        </div>
    );
}

/** The loading logo of the page itself (resources/loading.html), while products are read the first time. */
const Loading = () => <div dangerouslySetInnerHTML={{ __html: loading }} />;

function SignIn() {
    const { storeChoice, queue } = usePosStore();
    if (storeChoice) return <ChooseStore stores={storeChoice.stores} currentStoreId={null} isOwner={false} />;

    return <Login status={queue.length ? `${queue.length} sale${queue.length === 1 ? '' : 's'} on this device will be sent after you log in.` : null} />;
}

function PosApp() {
    const { session, data, seller, queue, online, signedOut, blocked, qr } = usePosStore();
    const stock = useMemo(() => data && remainingStock(data, queue.filter((s) => !s.saved && s.store_id === data.store.id)), [data, queue]);

    if (!session || signedOut) return <SignIn />;
    if (blocked) {
        return <Message icon={ShieldAlert} title="The POS is closed" text={blocked}><Button onClick={sync}>Try again</Button><Button variant="outline" onClick={() => goTo('/home')}>Home</Button></Message>;
    }
    if (!data) {
        return online ? <Loading /> : <Message icon={CloudOff} title="Can't reach SoiPOS" text="The POS needs a connection the first time it opens on this device. After that it also works without one."><Button onClick={sync}>Try again</Button></Message>;
    }
    if (isStale()) {
        return <Message icon={CloudOff} title="Connect to the internet" text="The POS has had no connection for 7 days. Connect once to continue selling."><Button onClick={sync}>Try again</Button></Message>;
    }

    return (
        <AppFrame>
            {seller ? <Pos {...data} availableStock={stock} duitnowQr={data.duitnowQr && (qr?.src ?? SERVER + data.duitnowQr)} products={data.products} /> : <PosLock />}
        </AppFrame>
    );
}

function Unreachable() {
    const { session } = usePosStore();

    return (
        <Message icon={CloudOff} title="Can't reach SoiPOS" text={session ? 'This page needs an internet connection. The POS also works without one.' : 'Check your internet connection, then try again.'}>
            {session && <Button onClick={() => window.location.replace(POS_PAGE)}>Open the POS</Button>}
            <Button variant={session ? 'outline' : 'default'} onClick={() => goTo('/')}>Try again</Button>
        </Message>
    );
}

(async () => {
    await start();
    const { session } = get();
    if (!unreachable && session && !params.has('pos')) {
        // ?website: a page there asked to log in, but this phone is still signed in.
        if (params.has('website') && await openWebsite(params.get('website'))) return;
        // Opening the app: cashiers go to the POS, others to the website's home (without a connection, to the POS).
        if (!params.has('website') && session.user.role !== 'cashier' && navigator.onLine) {
            goTo('/home');
            return;
        }
        window.history.replaceState(null, '', POS_PAGE);
    }
    createRoot(document.getElementById('app')).render(
        <IonApp>
            {unreachable ? <Unreachable /> : <PosApp />}
            <ConfirmDialogHost />
            <Toaster />
        </IonApp>,
    );
})();
