import { Link } from '@inertiajs/react';
import { ClipboardCheck, Trash } from 'lucide-react';
import { Button } from '@/Components/ui/button';
import InventoryPage from '@/Components/inventory/InventoryPage';
import DocumentTable from '@/Components/inventory/DocumentTable';
import { t } from '@/lib/i18n';

export default function AdjustmentIndex({ stock_docs = [] }) {
    return (
        <InventoryPage
            title={t('Adjustment & Dispose')}
            description={t('Correct stock after a physical count, or write off damaged and expired items.')}
            backHref={route('inventory.index')}
            actions={(
                <>
                    <Button variant="outline" asChild>
                        <Link href={route('inventory.adjustment.dispose')}>
                            <Trash />
                            {t('Dispose items')}
                        </Link>
                    </Button>
                    <Button asChild>
                        <Link href={route('inventory.adjustment.create')}>
                            <ClipboardCheck />
                            {t('Stock count')}
                        </Link>
                    </Button>
                </>
            )}
        >
            <DocumentTable
                docs={stock_docs}
                types={['Stock Adjustment', 'Item Disposal Note']}
                deleteRoute="inventory.adjustment.delete"
                partyLabel={t('Reason')}
            />
        </InventoryPage>
    );
}
