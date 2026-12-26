import { Link, usePage } from '@inertiajs/react';
import { ChevronDown, Menu, Store } from 'lucide-react';
import ApplicationLogo from '@/Components/ApplicationLogo';
import Dropdown from '@/Components/Dropdown';
import LanguageSwitch from '@/Components/LanguageSwitch';
import AppPage from '@/Layouts/AppPage';
import { isActive, openMenu, storeLinks, storeNav } from '@/lib/navigation';
import { isNativeApp } from '@/lib/native';
import { cn } from '@/lib/utils';
import { t } from '@/lib/i18n';

/** Trial / overdue notice under the navigation bar. Owners get a link to the subscription page. */
function SubscriptionBanner({ company }) {
    const s = company?.subscription;
    if (isNativeApp || !s || !['trial', 'past_due'].includes(s.status)) return null;
    const trial = s.status === 'trial';
    const text = trial
        ? t('Free trial: {{count}} days left.', { count: s.days_left })
        : t('A subscription bill is overdue. Pay it soon to avoid your stores being locked.');

    return (
        <div className={cn('border-b px-4 py-2 text-center text-sm print:hidden', trial ? 'bg-primary/10 text-primary' : 'bg-amber-50 text-amber-900')}>
            {text}
            {company.is_owner && (
                <Link href={route('company.show', { tab: 'billing' })} className="ml-2 font-medium underline underline-offset-4">
                    {trial ? t('View plan') : t('Pay now')}
                </Link>
            )}
        </div>
    );
}

function NavBar() {
    const { props } = usePage();
    const { auth: { user }, store } = props;

    return (
        <nav className="pt-safe border-b bg-background">
            <div className="mx-auto flex h-14 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
                <div className="flex items-center gap-6">
                    <Link href={route('dashboard')} className="text-foreground"><ApplicationLogo /></Link>
                    <div className="hidden items-center gap-1 xl:flex">
                        {storeNav(props).map((item) => (
                            <Link
                                key={item.route}
                                href={route(item.route)}
                                className={cn(
                                    'rounded-md px-3 py-1.5 text-sm font-medium transition-colors',
                                    isActive(item) ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:bg-accent hover:text-foreground',
                                )}
                            >
                                {item.label}
                            </Link>
                        ))}
                    </div>
                </div>

                <div className="hidden xl:block">
                    <Dropdown>
                        <Dropdown.Trigger>
                            <button type="button" className="inline-flex items-center gap-2 rounded-md px-2 py-1.5 text-sm font-medium hover:bg-accent">
                                <span className="flex h-7 w-7 items-center justify-center rounded-full bg-primary text-xs font-semibold text-primary-foreground">{user.name.charAt(0).toUpperCase()}</span>
                                <span className="flex min-w-0 flex-col items-start text-left leading-tight">
                                    <span className="max-w-[12rem] truncate">{user.name}</span>
                                    {store && (
                                        <span className="flex max-w-[12rem] items-center gap-1 text-xs font-normal text-muted-foreground" title={t('Current store')}>
                                            <Store className="h-3 w-3 shrink-0" /><span className="truncate">{store.name}</span>
                                        </span>
                                    )}
                                </span>
                                <ChevronDown className="h-4 w-4 shrink-0 text-muted-foreground" />
                            </button>
                        </Dropdown.Trigger>
                        <Dropdown.Content>
                            {storeLinks(props).map(({ label, href }) => <Dropdown.Link key={label} href={href}>{label}</Dropdown.Link>)}
                            <LanguageSwitch className="flex w-full items-center gap-2 px-4 py-2 text-start text-sm leading-5 hover:bg-accent focus:bg-accent focus:outline-none" />
                            <Dropdown.Link href={route('logout')} method="post" as="button">{t('Log out')}</Dropdown.Link>
                        </Dropdown.Content>
                    </Dropdown>
                </div>

                <button type="button" onClick={openMenu} className="rounded-md p-2 hover:bg-accent xl:hidden" aria-label={t('Open menu')}><Menu className="h-5 w-5" /></button>
            </div>
        </nav>
    );
}

/**
 * A signed-in store page. `title` adds a title bar under the navigation.
 * `fullHeight`: lock the page to the screen; the page scrolls its own panels (POS).
 */
export default function AuthenticatedLayout({ title, children, fullHeight = false }) {
    const { company } = usePage().props;

    return (
        <AppPage
            nav={<NavBar />}
            fullHeight={fullHeight}
            top={(
                <>
                    <SubscriptionBanner company={company} />
                    {title && (
                        <header className="border-b bg-background">
                            <div className="mx-auto max-w-7xl px-4 py-4 sm:px-6 lg:px-8">
                                <h2 className="text-xl font-semibold leading-tight">{title}</h2>
                            </div>
                        </header>
                    )}
                </>
            )}
        >
            {children}
        </AppPage>
    );
}
