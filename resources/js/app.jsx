import '@fontsource-variable/inter';
import '@ionic/react/css/core.css';
import '../css/app.css';
import './bootstrap';

import { createInertiaApp, router } from '@inertiajs/react';
import { IonApp, setupIonicReact } from '@ionic/react';
import { resolvePageComponent } from 'laravel-vite-plugin/inertia-helpers';
import { createRoot } from 'react-dom/client';
import { ConfirmDialogHost } from '@/Components/ui/confirm-dialog';
import { Toaster } from '@/Components/ui/sonner';
import AppFrame from '@/Layouts/AppFrame';
import { followLanguage } from '@/lib/language';
import { showPageLoading } from '@/lib/loading';
import { connectAppPos, setupNativeApp } from '@/lib/native';
import { registerNotifications } from '@/lib/notifications';

setupIonicReact();
setupNativeApp();
showPageLoading(router);

// One shared function: the frame then stays mounted while pages change.
const appFrame = (page) => <AppFrame>{page}</AppFrame>;

const appName = import.meta.env.VITE_APP_NAME || 'Laravel';

createInertiaApp({
    title: (title) => `${title} - ${appName}`,
    resolve: (name) =>
        resolvePageComponent(
            `./Pages/${name}.jsx`,
            import.meta.glob('./Pages/**/*.jsx'),
        ).then((page) => {
            page.default.layout ??= appFrame;
            return page;
        }),
    setup({ el, App, props }) {
        const root = createRoot(el);

        registerNotifications(props.initialPage);
        followLanguage(router);
        connectAppPos(props.initialPage);

        root.render(
            <IonApp>
                <App {...props} />
                <ConfirmDialogHost />
                <Toaster />
            </IonApp>,
        );
    },
    progress: {
        color: '#5cc8dc',
    },
});
