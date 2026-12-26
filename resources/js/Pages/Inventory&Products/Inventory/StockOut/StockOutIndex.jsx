import { Link, usePage } from '@inertiajs/react';
import { Plus } from 'lucide-react';
import { Button } from '@/Components/ui/button';
import InventoryPage from '@/Components/inventory/InventoryPage';
import DocumentTable from '@/Components/inventory/DocumentTable';
import { isBusiness } from '@/lib/plans';
import { t } from '@/lib/i18n';

export default function StockOutIndex({ stock_docs = [] }) {
    const { company } = usePage().props;

    return (
        <InventoryPage
            title={t('Stock Out')}
            description={t('Stock issued for internal use and sold to customers.')}
            backHref={route('inventory.index')}
            actions={(
                <>
                    <Button variant="outline" asChild>
                        <Link href={route('inventory.stockOut.create', { type: 'sod' })}>
                            <Plus />
                            {t('Stock out (SOD)')}
                        </Link>
                    </Button>
                    {isBusiness(company) && (
                        <Button asChild>
                            <Link href={route('sales.invoices.create')}>
                                <Plus />
                                {t('Sales invoice')}
                            </Link>
                        </Button>
                    )}
                </>
            )}
        >
            <DocumentTable
                docs={stock_docs}
                types={['SOD', 'Sales Invoice']}
                deleteRoute="inventory.stockOut.delete"
                partyLabel={t('Recipient / Customer')}
                showSales
            />
        </InventoryPage>
    );
}
