import { Head, Link, router, usePage } from '@inertiajs/react';
import {
    ArrowRight, Boxes, CalendarDays, ClipboardList, FileText, Receipt, Settings, ShoppingCart,
} from 'lucide-react';
import AuthenticatedLayout from '@/Layouts/AuthenticatedLayout';
import { Button } from '@/Components/ui/button';
import { formatMoney } from '@/lib/format';
import { isNativeApp } from '@/lib/native';
import { isBusiness } from '@/lib/plans';
import { cn } from '@/lib/utils';
import { numberLocale, t } from '@/lib/i18n';

function sections(s, isOwner, business) {
    return [
        {
            title: t('POS'), route: 'sales.pos', icon: ShoppingCart, primary: true,
            description: t('Sell, scan barcodes and take payment.'),
            stat: business && t('Today: RM {{total}} · {{count}} sales', { total: formatMoney(s.today_total), count: s.today_count }),
        },
        ...(business ? [{
            title: t('Sales'), route: 'sales.index', icon: Receipt,
            description: t('Cash sales and invoices, reprint or void.'),
            stat: t('{{count}} sales recorded', { count: s.sales_count }),
        },
        {
            title: t('Pre-orders'), route: 'preorders.index', icon: ClipboardList,
            description: t('Order forms, packing slips and pickups.'),
            stat: `${t('{{number}} to collect', { number: s.pending_preorders })} · ${t('{{count}} open forms', { count: s.open_preorder_forms })}`,
            alert: s.pending_preorders > 0,
        },
        {
            title: t('Quotes & Invoices'), route: 'sales.invoices.index', icon: FileText,
            description: t('Credit sales and payments received.'),
            stat: s.unpaid_invoices ? t('{{number}} unpaid · RM {{total}}', { number: s.unpaid_invoices, total: formatMoney(s.unpaid_total) }) : t('All paid'),
            alert: s.unpaid_invoices > 0,
        },
        {
            title: t('Events'), route: 'sales.events.index', icon: CalendarDays,
            description: t('Booths and bazaars with their own report.'),
            stat: s.open_events ? t('{{count}} events open', { count: s.open_events }) : t('No open events'),
        }] : []),
        {
            title: t('Inventory'), route: 'inventory.index', icon: Boxes,
            description: t('Stock, products and suppliers.'),
            stat: [t('{{count}} products', { count: s.products }), t('{{count}} suppliers', { count: s.suppliers }), s.low_stock && t('{{number}} low on stock', { number: s.low_stock })].filter(Boolean).join(' · '),
            alert: s.low_stock > 0,
        },
        {
            title: t('Settings'), route: 'settings.edit', icon: Settings,
            description: isOwner ? (isNativeApp ? t('Store details, stores, members and tax.') : t('Store details, stores, members, tax and subscription.')) : t('Store details printed on receipts.'),
        },
    ];
}

export default function Home({ stats }) {
    const { auth: { user }, store, company } = usePage().props;
    const hour = new Date().getHours();
    const greeting = hour < 12 ? t('Good morning') : hour < 18 ? t('Good afternoon') : t('Good evening');

    return (
        <AuthenticatedLayout>
            <Head title={t('Home')} />
            <div className="mx-auto max-w-7xl space-y-6 px-4 pt-6 sm:px-6 lg:px-8">
                <div>
                    <p className="text-sm text-muted-foreground">
                        {new Date().toLocaleDateString(numberLocale, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}
                    </p>
                    <h1 className="text-2xl font-semibold tracking-tight">{greeting}, {user.name.split(' ')[0]}</h1>
                    {store && <p className="text-sm text-muted-foreground">{store.name}</p>}
                </div>

                {company?.is_owner && !company.setup_done && (
                    <div className="flex flex-col gap-4 rounded-xl border bg-card p-5 shadow-sm sm:flex-row sm:items-center sm:justify-between">
                        <div>
                            <p className="font-semibold">{t('Finish setting up your store')}</p>
                            <p className="text-sm text-muted-foreground">{t('Add a category and a product, then practise a sale.')}</p>
                        </div>
                        <div className="flex gap-2">
                            <Button asChild><Link href={route('setup.show')}>{t('Continue setup')}</Link></Button>
                            <Button variant="ghost" onClick={() => router.post(route('setup.complete'), { next: 'home' })}>{t('Dismiss')}</Button>
                        </div>
                    </div>
                )}

                <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-4">
                    {sections(stats, company?.is_owner, isBusiness(company)).map((item) => <SectionCard key={item.route} item={item} />)}
                </div>
            </div>
        </AuthenticatedLayout>
    );
}

function SectionCard({ item }) {
    const Icon = item.icon;

    return (
        <Link
            href={route(item.route)}
            className={cn(
                'group flex min-w-0 flex-col gap-3 rounded-xl border p-4 shadow-sm transition-all md:p-5 hover:-translate-y-0.5 hover:shadow-md active:translate-y-0',
                item.primary ? 'border-primary bg-primary text-primary-foreground' : 'bg-card text-card-foreground hover:border-foreground/30',
            )}
        >
            <div className="flex items-start justify-between gap-3">
                <span className={cn('flex h-11 w-11 shrink-0 items-center justify-center rounded-lg', item.primary ? 'bg-primary-foreground/15' : 'bg-muted')}>
                    <Icon className="h-5 w-5" aria-hidden="true" />
                </span>
                <ArrowRight className={cn('h-4 w-4 transition-transform group-hover:translate-x-0.5', item.primary ? 'text-primary-foreground/70' : 'text-muted-foreground')} aria-hidden="true" />
            </div>
            <div className="min-w-0">
                <p className="font-semibold leading-snug md:text-lg">{item.title}</p>
                <p className={cn('text-sm', item.primary ? 'text-primary-foreground/85' : 'text-muted-foreground')}>{item.description}</p>
            </div>
            {item.stat && (
                <p className={cn('mt-auto flex items-start gap-2 border-t pt-3 text-xs font-medium tabular-nums md:text-sm', item.primary && 'border-primary-foreground/20')}>
                    {item.alert && <span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-destructive md:mt-1.5" aria-hidden="true" />}
                    <span className="min-w-0">{item.stat}</span>
                </p>
            )}
        </Link>
    );
}
