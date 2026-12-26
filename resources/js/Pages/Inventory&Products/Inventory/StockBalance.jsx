import InventoryPage from '@/Components/inventory/InventoryPage';
import BalanceTable from '@/Components/inventory/BalanceTable';
import { t } from '@/lib/i18n';

export default function StockBalance({ balance = [] }) {
    return (
        <InventoryPage
            title={t('Stock Balance')}
            description={t('Quantity on hand and value for every active product.')}
            backHref={route('inventory.index')}
        >
            <BalanceTable balance={balance} />
        </InventoryPage>
    );
}
