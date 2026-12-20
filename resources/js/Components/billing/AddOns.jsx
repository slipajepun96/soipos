import { Gift, QrCode } from 'lucide-react';
import { Badge } from '@/Components/ui/badge';
import { formatMoney } from '@/lib/format';
import { ADD_ONS } from '@/lib/plans';

const ICONS = { 'qr-ordering': QrCode, loyalty: Gift };

/** Add-on modules, grayed out until they are released. */
export default function AddOns({ currency }) {
    return (
        <ul className="grid gap-3 sm:grid-cols-2">
            {ADD_ONS.map(({ key, name, price, text }) => {
                const Icon = ICONS[key];
                return (
                    <li key={key} className="flex gap-3 rounded-lg border border-dashed bg-muted/60 p-4 text-sm text-muted-foreground">
                        <Icon className="mt-0.5 h-5 w-5 shrink-0 opacity-60" aria-hidden="true" />
                        <div className="min-w-0 flex-1">
                            <p className="flex flex-wrap items-center justify-between gap-2 font-semibold">{name}<Badge variant="outline" className="text-muted-foreground">Coming Soon</Badge></p>
                            <p className="tabular-nums">{currency} {formatMoney(price)} / month per store</p>
                            <p className="mt-1">{text}</p>
                        </div>
                    </li>
                );
            })}
        </ul>
    );
}
