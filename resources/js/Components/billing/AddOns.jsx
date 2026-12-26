import { Gift, QrCode } from 'lucide-react';
import { Badge } from '@/Components/ui/badge';
import { formatMoney } from '@/lib/format';
import { addOnList } from '@/lib/plans';
import { cn } from '@/lib/utils';
import { t } from '@/lib/i18n';

const ICONS = { 'qr-ordering': QrCode, loyalty: Gift };

/** Add-on modules; grayed out until they are released. */
export default function AddOns({ pricing }) {
    return (
        <ul className="grid gap-3 sm:grid-cols-2">
            {addOnList(pricing).map(({ key, name, price, text, available }) => {
                const Icon = ICONS[key];
                return (
                    <li key={key} className={cn('flex gap-3 rounded-lg border p-4 text-sm', !available && 'border-dashed bg-muted/60 text-muted-foreground')}>
                        <Icon className={cn('mt-0.5 h-5 w-5 shrink-0', available ? 'text-primary' : 'opacity-60')} aria-hidden="true" />
                        <div className="min-w-0 flex-1">
                            <p className="flex flex-wrap items-center justify-between gap-2 font-semibold">{name}{!available && <Badge variant="outline" className="text-muted-foreground">{t('Coming Soon')}</Badge>}</p>
                            <p className="tabular-nums text-muted-foreground">{price > 0 ? t('{{currency}} {{price}} / month per store', { currency: pricing.currency, price: formatMoney(price) }) : t('Included in Business')}</p>
                            <p className="mt-1">{text}</p>
                        </div>
                    </li>
                );
            })}
        </ul>
    );
}
