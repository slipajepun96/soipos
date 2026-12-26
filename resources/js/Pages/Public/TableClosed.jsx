import { PublicShell } from '@/Components/preorders/PublicShell';
import { t } from '@/lib/i18n';

/** Behind a table's QR code while the restaurant does not take orders that way. */
export default function TableClosed({ shop, table }) {
    return (
        <PublicShell title={shop.name} shop={shop}>
            <div className="space-y-2 py-16 text-center">
                <h1 className="text-xl font-semibold">{t('Table {{table}}', { table })}</h1>
                <p className="text-muted-foreground">{t('Please order with our staff.')}</p>
            </div>
        </PublicShell>
    );
}
