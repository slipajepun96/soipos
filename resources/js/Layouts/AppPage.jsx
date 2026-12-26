import { useRef, useState } from 'react';
import { router } from '@inertiajs/react';
import { IonContent, IonHeader } from '@ionic/react';
import { RefreshCw } from 'lucide-react';
import { cn } from '@/lib/utils';
import { t } from '@/lib/i18n';

const touchScreen = window.matchMedia('(pointer: coarse)').matches;
const ENOUGH = 90; // px to pull before letting go refreshes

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
                {fullHeight ? (
                    <div className="flex h-full flex-col overflow-hidden">
                        {top}
                        <main className="flex min-h-0 flex-1 flex-col">{children}</main>
                    </div>
                ) : (
                    <ScrollingPage top={top}>{children}</ScrollingPage>
                )}
            </IonContent>
        </>
    );
}

/**
 * Pull down at the top to refresh. Only watches the finger and never stops the page from scrolling: Ionic's
 * IonRefresher can (a touch listener that is not passive), and an iPhone then ignored the first swipe on a page.
 */
function ScrollingPage({ top, children }) {
    const start = useRef(null);
    const [pull, setPull] = useState(0);
    const [refreshing, setRefreshing] = useState(false);

    const down = (e) => {
        const { clientX: x, clientY: y } = e.touches[0];
        // Touches in a dialog arrive here too (React), but are not on this page.
        start.current = !refreshing && e.touches.length === 1 && e.currentTarget.contains(e.target) && e.currentTarget.scrollTop <= 0 ? { x, y } : null;
    };
    const move = (e) => {
        if (!start.current) return;
        const x = Math.abs(e.touches[0].clientX - start.current.x);
        const y = e.touches[0].clientY - start.current.y;
        if (e.touches.length > 1 || e.currentTarget.scrollTop > 0 || y < -5 || x > Math.max(20, y)) {
            start.current = null;
            setPull(0);
        } else {
            setPull(y > 15 ? Math.min(y, ENOUGH) : 0);
        }
    };
    const up = (e) => {
        if (start.current && pull >= ENOUGH && e.type === 'touchend') {
            setRefreshing(true);
            router.reload({ onFinish: () => setRefreshing(false) });
        }
        start.current = null;
        setPull(0);
    };

    return (
        <>
            {(pull > 0 || refreshing) && (
                <div
                    role={refreshing ? 'status' : undefined}
                    aria-label={refreshing ? t('Refreshing') : undefined}
                    className="pointer-events-none absolute inset-x-0 top-3 z-10 flex justify-center print:hidden"
                    style={{ opacity: refreshing ? 1 : pull / ENOUGH }}
                >
                    <span className="rounded-full border bg-background p-2 text-primary shadow">
                        <RefreshCw className={cn('h-5 w-5', refreshing && 'animate-spin')} style={refreshing ? undefined : { transform: `rotate(${pull * 3}deg)` }} />
                    </span>
                </div>
            )}
            <div
                scroll-region=""
                className="ion-content-scroll-host h-full overflow-y-auto overscroll-contain"
                {...(touchScreen && { onTouchStart: down, onTouchMove: move, onTouchEnd: up, onTouchCancel: up })}
            >
                {top}
                <main className="pb-safe">{children}</main>
            </div>
        </>
    );
}
