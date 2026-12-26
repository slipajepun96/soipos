import { Head, Link, usePage } from '@inertiajs/react';
import { LogOut, ShieldCheck } from 'lucide-react';
import LanguageSwitch from '@/Components/LanguageSwitch';
import AppPage from '@/Layouts/AppPage';
import { ADMIN_NAV, isActive } from '@/lib/navigation';
import { cn } from '@/lib/utils';
import { t } from '@/lib/i18n';

function NavBar() {
    const { user } = usePage().props.auth;

    return (
        <nav className="pt-safe border-b bg-background">
            <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
                <div className="flex items-center gap-4">
                    <span className="flex items-center gap-2 font-semibold"><ShieldCheck className="h-5 w-5" /><span className="hidden sm:inline">{t('Master admin')}</span></span>
                    <div className="flex gap-1">
                        {ADMIN_NAV.map((item) => (
                            <Link
                                key={item.route}
                                href={route(item.route)}
                                className={cn('rounded-md px-3 py-1.5 text-sm font-medium', isActive(item) ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:bg-accent hover:text-foreground')}
                            >
                                {item.label}
                            </Link>
                        ))}
                    </div>
                </div>
                <div className="flex items-center gap-3">
                    <span className="hidden text-sm text-muted-foreground md:inline">{user.name}</span>
                    <LanguageSwitch short className="flex items-center gap-1.5 whitespace-nowrap rounded-md px-2 py-1.5 text-sm hover:bg-accent" />
                    <Link href={route('admin.logout')} method="post" as="button" className="flex items-center gap-1.5 whitespace-nowrap rounded-md px-2 py-1.5 text-sm hover:bg-accent">
                        <LogOut className="h-4 w-4" />{t('Log out')}
                    </Link>
                </div>
            </div>
        </nav>
    );
}

/** Master admin area: customer companies, their subscriptions, users and pricing. */
export default function AdminLayout({ title, children, actions }) {
    return (
        <AppPage nav={<NavBar />}>
            <Head title={t('{{title}} · Master admin', { title })} />
            <div className="mx-auto max-w-6xl space-y-4 px-4 pt-6 sm:px-6">
                <div className="flex flex-wrap items-center justify-between gap-3">
                    <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
                    {actions}
                </div>
                {children}
            </div>
        </AppPage>
    );
}
