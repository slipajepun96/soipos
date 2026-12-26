import { Link } from '@inertiajs/react';
import { cn } from '@/lib/utils';
import { t } from '@/lib/i18n';

/** Tabs that are pages of their own. tabs: [{ value, label, href }] */
export default function LinkTabs({ label, tabs, current }) {
    return (
        <nav aria-label={label} className="max-w-full overflow-x-auto">
            <div className="inline-flex h-9 items-center rounded-lg bg-muted p-1 text-muted-foreground">
                {tabs.map((t) => (
                    <Link
                        key={t.value}
                        href={t.href}
                        aria-current={t.value === current ? 'page' : undefined}
                        className={cn(
                            'whitespace-nowrap rounded-md px-3 py-1 text-sm font-medium transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                            t.value === current ? 'bg-background text-foreground shadow' : 'hover:text-foreground',
                        )}
                    >
                        {t.label}
                    </Link>
                ))}
            </div>
        </nav>
    );
}

/** Quotations and invoices share one module. */
export function QuoteInvoiceTabs({ current }) {
    return (
        <LinkTabs
            label={t('Quotes and invoices')}
            current={current}
            tabs={[
                { value: 'invoices', label: t('Invoices'), href: route('sales.invoices.index') },
                { value: 'quotations', label: t('Quotations'), href: route('sales.quotations.index') },
            ]}
        />
    );
}
