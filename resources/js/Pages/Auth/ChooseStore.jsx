import { Head, Link, router, usePage } from '@inertiajs/react';
import { ChevronRight, LogOut, Settings, Store } from 'lucide-react';
import GuestLayout from '@/Layouts/GuestLayout';
import { Badge } from '@/Components/ui/badge';
import { t } from '@/lib/i18n';

/** After login (or from the menu): pick which of your stores to work in. */
export default function ChooseStore({ stores, currentStoreId, isOwner }) {
    const { errors, auth, company } = usePage().props;

    const choose = (id) => router.post(route('store.select'), { store_id: id });

    return (
        <GuestLayout>
            <Head title={t('Choose store')} />
            <div className="mx-auto w-full max-w-md space-y-6 py-10 md:py-16">
                <div className="space-y-1">
                    <h1 className="text-2xl font-bold">{t('Choose a store')}</h1>
                    <p className="text-sm text-muted-foreground">
                        {t('Signed in as {{name}}', { name: [auth.user.name, company?.name].filter(Boolean).join(' · ') })}
                    </p>
                </div>

                {errors.store_id && <p className="rounded-md border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive">{errors.store_id}</p>}

                <div className="divide-y overflow-hidden rounded-lg border bg-background">
                    {stores.length === 0 && (
                        <p className="p-6 text-center text-sm text-muted-foreground">
                            {isOwner ? t('All your stores are closed.') : t('You are not assigned to any open store. Ask your company owner.')}
                        </p>
                    )}
                    {stores.map((s) => (
                        <button
                            key={s.id}
                            type="button"
                            onClick={() => choose(s.id)}
                            className="flex w-full items-center gap-3 px-4 py-4 text-left hover:bg-accent"
                        >
                            <Store className="h-5 w-5 shrink-0 text-muted-foreground" />
                            <span className="min-w-0 flex-1 truncate font-medium">{s.name}</span>
                            {s.id === currentStoreId && <Badge variant="secondary">{t('Current')}</Badge>}
                            <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />
                        </button>
                    ))}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 text-sm">
                    {isOwner ? (
                        <Link href={route('company.show')} className="inline-flex items-center gap-1.5 font-medium underline-offset-4 hover:underline">
                            <Settings className="h-4 w-4" />{t('Settings')}
                        </Link>
                    ) : <span />}
                    <Link href={route('logout')} method="post" as="button" className="inline-flex items-center gap-1.5 text-muted-foreground hover:text-foreground">
                        <LogOut className="h-4 w-4" />{t('Log out')}
                    </Link>
                </div>
            </div>
        </GuestLayout>
    );
}
