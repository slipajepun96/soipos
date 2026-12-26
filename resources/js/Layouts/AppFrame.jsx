import { Link, usePage } from '@inertiajs/react';
import { IonMenu } from '@ionic/react';
import { LogOut, Store, X } from 'lucide-react';
import ApplicationLogo from '@/Components/ApplicationLogo';
import LanguageSwitch from '@/Components/LanguageSwitch';
import { MENU_ID, closeMenu, isActive, storeLinks, storeNav } from '@/lib/navigation';
import { cn } from '@/lib/utils';
import { t } from '@/lib/i18n';

const MAIN_ID = 'app-main';

/** Pages without app navigation: public pages, signing in and choosing a store. */
const isGuestPage = (component) => /^(Public|Auth)\/|^Welcome$|^Admin\/Login$|^Company\/Inactive$/.test(component);

/**
 * The app around every signed-in page, with the slide-out menu for phones and tablets.
 * It is an Inertia persistent layout (see app.jsx), so it stays in place while pages change.
 */
export default function AppFrame({ children }) {
    const { component, props } = usePage();
    if (isGuestPage(component)) return children;

    return (
        <div className="app-frame">
            {!component.startsWith('Admin/') && <StoreMenu {...props} />}
            <div id={MAIN_ID} className="ion-page">{children}</div>
        </div>
    );
}

function StoreMenu(props) {
    const { auth: { user }, store } = props;

    return (
        <IonMenu menuId={MENU_ID} contentId={MAIN_ID} type="overlay" className="app-menu print:hidden">
            <div className="pt-safe pb-safe-bar flex h-full flex-col overflow-y-auto pl-[var(--ion-safe-area-left)]">
                <div className="flex h-14 shrink-0 items-center justify-between border-b px-4">
                    <ApplicationLogo />
                    <button type="button" onClick={closeMenu} className="rounded-md p-2 hover:bg-accent" aria-label={t('Close menu')}><X className="h-5 w-5" /></button>
                </div>
                <div className="grid shrink-0 grow auto-rows-min grid-cols-2 gap-2 p-3">
                    {storeNav(props).map(({ icon: Icon, ...item }) => (
                        <Link
                            key={item.route}
                            href={route(item.route)}
                            onClick={closeMenu}
                            className={cn(
                                'flex flex-col items-center justify-center gap-2 rounded-lg border px-2 py-4 text-center text-sm font-medium transition-colors',
                                isActive(item) ? 'border-primary bg-primary text-primary-foreground' : 'bg-background hover:bg-accent',
                            )}
                        >
                            <Icon className="h-6 w-6" aria-hidden="true" />{item.label}
                        </Link>
                    ))}
                </div>
                <div className="shrink-0 border-t p-3">
                    <div className="px-3 py-2">
                        <p className="truncate text-sm font-medium">{user.name}</p>
                        {store && <p className="flex items-center gap-1 text-xs text-muted-foreground"><Store className="h-3 w-3 shrink-0" /><span className="truncate">{store.name}</span></p>}
                        <p className="truncate text-xs text-muted-foreground">{user.email}</p>
                    </div>
                    {storeLinks(props).map(({ label, href }) => (
                        <Link key={label} href={href} onClick={closeMenu} className="block rounded-md px-3 py-2.5 text-sm hover:bg-accent">{label}</Link>
                    ))}
                    <LanguageSwitch className="flex w-full items-center gap-2 rounded-md px-3 py-2.5 text-left text-sm hover:bg-accent" />
                    <Link href={route('logout')} method="post" as="button" onClick={closeMenu} className="flex w-full items-center gap-2 rounded-md px-3 py-2.5 text-left text-sm hover:bg-accent">
                        <LogOut className="h-4 w-4" />{t('Log out')}
                    </Link>
                </div>
            </div>
        </IonMenu>
    );
}
