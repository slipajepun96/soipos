import { router } from '@inertiajs/react';
import { IonContent, IonHeader, IonRefresher, IonRefresherContent } from '@ionic/react';

const touchScreen = window.matchMedia('(pointer: coarse)').matches;

/**
 * One screen inside AppFrame: the navigation bar, then the page, which scrolls under it.
 * `top` (notices, page title) scrolls with the page. `fullHeight`: no page scroll (POS scrolls its own panels).
 */
export default function AppPage({ nav, top, fullHeight = false, children }) {
    // Inertia keeps and restores the scroll position of elements marked scroll-region.
    return (
        <>
            <IonHeader className="ion-no-border print:hidden">{nav}</IonHeader>
            <IonContent scrollY={false}>
                {!fullHeight && touchScreen && (
                    <IonRefresher slot="fixed" onIonRefresh={(e) => router.reload({ onFinish: () => e.detail.complete() })}>
                        <IonRefresherContent />
                    </IonRefresher>
                )}
                {fullHeight ? (
                    <div className="flex h-full flex-col overflow-hidden">
                        {top}
                        <main className="flex min-h-0 flex-1 flex-col">{children}</main>
                    </div>
                ) : (
                    <div scroll-region="" className="ion-content-scroll-host h-full overflow-y-auto overscroll-contain">
                        {top}
                        <main className="pb-safe">{children}</main>
                    </div>
                )}
            </IonContent>
        </>
    );
}
