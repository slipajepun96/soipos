import { Link } from '@inertiajs/react';
import { Boxes, Package, Truck } from 'lucide-react';
import { cn } from '@/lib/utils';
import { t } from '@/lib/i18n';

const TABS = [
    { label: t('Stock'), route: 'inventory.index', match: ['inventory.*'], icon: Boxes },
    { label: t('Products'), route: 'product.index', match: ['product.*', 'productCategories.*'], icon: Package },
    { label: t('Suppliers'), route: 'supplier.index', match: ['supplier.*'], icon: Truck },
];

/** Switches between the three parts of Inventory: stock, products and suppliers. */
export default function InventoryTabs({ className }) {
    return (
        <nav className={cn('inline-flex rounded-lg border bg-muted p-1', className)} aria-label={t('Inventory')}>
            {TABS.map(({ icon: Icon, ...tab }) => {
                const active = tab.match.some((pattern) => route().current(pattern));
                return (
                    <Link
                        key={tab.route}
                        href={route(tab.route)}
                        aria-current={active ? 'page' : undefined}
                        className={cn(
                            'flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium transition-colors',
                            active ? 'bg-background text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground',
                        )}
                    >
                        <Icon className="h-4 w-4" />{tab.label}
                    </Link>
                );
            })}
        </nav>
    );
}
