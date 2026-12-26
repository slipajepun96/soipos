import '@fontsource-variable/inter';
import '@ionic/react/css/core.css';
import '../../css/app.css';

import axios from 'axios';
import { createInertiaApp, router } from '@inertiajs/react';
import { IonApp, setupIonicReact } from '@ionic/react';
import { CloudOff, Download } from 'lucide-react';
import { createRoot } from 'react-dom/client';
import { toast } from 'sonner';
import { route as websiteRoute } from 'ziggy-js';
import { Ziggy } from '../../../native/routes.js';
import { Button } from '@/Components/ui/button';
import { ConfirmDialogHost, confirmDialog } from '@/Components/ui/confirm-dialog';
import { Toaster } from '@/Components/ui/sonner';
import AppFrame from '@/Layouts/AppFrame';
import { endSession, queuedFiles, readFile, writeFile } from '@/lib/appPos';
import { leavePage, showPageLoading } from '@/lib/loading';
import { setupNativeApp } from '@/lib/native';
import { errorMessage, registerNotifications } from '@/lib/notifications';
import Message from './Message';
import { API, LOGIN_PAGE, POS_PAGE, SERVER, openPage } from './addresses';
import { connectToServer, needsSignIn, pageHeaders, setToken } from './server';
import { t } from '@/lib/i18n';

/**
 * Every screen of the phone app except logging in and the POS (main.jsx). The screens are the website's, but
 * they are inside the app: only their data comes from the server, as Inertia's page data. So a changed screen
 * needs a new version of the app, and the server must keep giving older versions the data they expect.
 */
const TIMEOUT = 20000;

// The website's addresses, for the server; route().current() looks at the screen that is open here.
const routes = {
    ...Ziggy,
    location: {
        host: new URL(SERVER).host,
        get pathname() { return window.location.pathname; },
        get search() { return window.location.search; },
    },
};
window.route = (name, params, absolute) => websiteRoute(name, params, absolute, routes);

setupIonicReact();
connectToServer();
setupNativeApp({ fileHeaders: (url) => (needsSignIn(url) ? { ...pageHeaders(), Accept: '*/*' } : null) });

// Not in the app: the public website, signing up and platform support. Login and the POS are in main.jsx.
const screens = import.meta.glob([
    '../Pages/**/*.jsx', '!../Pages/Public/{Landing,PreorderForm,PreorderThanks,TableOrder,TableClosed}.jsx', '!../Pages/Admin/**',
    '!../Pages/{Welcome,Dashboard}.jsx', '!../Pages/Auth/{Login,Register}.jsx', '!../Pages/**/Partials/**',
]);

const NotInApp = () => (
    <Message icon={Download} title={t('Update SoiPOS')} text={t('This page is not in your version of the app. Install the latest version to open it.')}>
        <Button onClick={() => openPage('/home')}>{t('Home')}</Button>
    </Message>
);
NotInApp.layout = (page) => page;

const appFrame = (page) => <AppFrame>{page}</AppFrame>;

let session = null;
const setSession = (value) => { session = value; setToken(value?.token); };

/* ---------- going to the POS and logging out ---------- */

/** The sign-in on this phone is for one store: follow when another one was chosen. */
async function followStore({ auth, store }) {
    if (!session || !store || !auth?.user || session.store_id === store.id) return;
    const { data } = await axios.post(route('pos.app.open'), null, { timeout: TIMEOUT });
    await writeFile('session.json', data);
    setSession(data);
}

async function openPos(props, search = '') {
    const stop = leavePage();
    try {
        await followStore(props);
        window.location.href = POS_PAGE + search.replace(/^\?/, '&');
    } catch (error) {
        stop();
        toast.error(t('Could not open the POS'), { description: errorMessage(error) });
    }
}

async function logOut() {
    const waiting = (await queuedFiles()).length;
    if (waiting && !(await confirmDialog({
        title: t('{{count}} sales are not sent yet', { count: waiting }),
        description: t('Open the POS while connected to send them first. If you log out now, they stay on this device until someone signs in to the POS here again.'),
        confirmLabel: t('Log out anyway'),
    }))) return;
    leavePage();
    await endSession(API);
    window.location.replace(LOGIN_PAGE);
}

const isAppPos = ({ component, props }) => (component === 'Sales/Pos' && !props.joint) || (component === 'Sales/PosLock' && !props.forJointEvent);

/** Login and the POS are not here, wherever the server sends us. */
function elsewhere(page) {
    if (page.component === 'Auth/Login') {
        document.body.classList.add('is-leaving');
        window.location.replace(LOGIN_PAGE);
        return true;
    }
    if (!isAppPos(page)) return false;
    openPos(page.props, new URL(page.url, SERVER).search);
    return true;
}

function connectNavigation(firstPage) {
    let page = firstPage;
    router.on('navigate', (event) => {
        page = event.detail.page;
        if (!elsewhere(page)) followStore(page.props).catch(() => {}); // tried again on the next page
    });
    router.on('before', (event) => {
        const { url, method } = event.detail.visit;
        if (url.pathname === '/pos' && method === 'get') {
            openPos(page.props, url.search);
            return false;
        }
        if (url.pathname === '/logout') {
            logOut();
            return false;
        }
        return undefined;
    });
}

/* ---------- start ---------- */

async function firstPage(path) {
    const response = await axios.get(SERVER + path, {
        timeout: TIMEOUT,
        responseType: 'text',
        headers: { 'X-Inertia': 'true', Accept: 'text/html, application/xhtml+xml' },
        validateStatus: () => true, // a page can come with an error status, e.g. an ended subscription
    });
    const data = typeof response.data === 'string' ? JSON.parse(response.data) : response.data;
    if (!response.headers['x-inertia']) throw Object.assign(new Error(), { response: { ...response, data } });
    return data;
}

function showProblem(error, path) {
    const signedIn = Boolean(session?.store_id);
    createRoot(document.getElementById('app')).render(
        <Message
            icon={CloudOff}
            title={error?.response ? t('This page could not be opened') : t("Can't reach SoiPOS")}
            text={error?.response ? errorMessage(error) : signedIn ? t('This page needs an internet connection. The POS also works without one.') : t('This page needs an internet connection. Check it, then try again.')}
        >
            {signedIn && <Button onClick={() => window.location.replace(POS_PAGE)}>{t('Open the POS')}</Button>}
            <Button variant={signedIn ? 'outline' : 'default'} onClick={() => openPage(path)}>{t('Try again')}</Button>
            {error?.response && path !== '/home' && session && <Button variant="outline" onClick={() => openPage('/home')}>{t('Home')}</Button>}
        </Message>,
    );
}

(async () => {
    const to = new URLSearchParams(window.location.search).get('to') ?? '';
    const path = /^\/(?![/\\])/.test(to) ? to : '/home';
    let page;
    try {
        setSession(await readFile('session.json'));
        page = await firstPage(path);
    } catch (error) {
        showProblem(error instanceof SyntaxError ? null : error, path); // not JSON: a Wi-Fi login page in between
        return;
    }
    if (elsewhere(page)) return;

    showPageLoading(router);
    createInertiaApp({
        page,
        resolve: async (name) => {
            const screen = screens[`../Pages/${name}.jsx`];
            if (!screen) return NotInApp;
            const module = await screen();
            module.default.layout ??= appFrame;
            return module;
        },
        setup({ el, App, props }) {
            registerNotifications(props.initialPage);
            connectNavigation(props.initialPage);
            createRoot(el).render(
                <IonApp>
                    <App {...props} />
                    <ConfirmDialogHost />
                    <Toaster />
                </IonApp>,
            );
        },
        progress: { color: '#5cc8dc' },
    });
})();
