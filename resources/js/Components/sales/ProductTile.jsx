import { useState } from 'react';
import { Badge } from '@/Components/ui/badge';
import { formatKg, formatMoney, formatQty, isWeighed, productLabel } from '@/lib/format';
import { cn } from '@/lib/utils';
import { t } from '@/lib/i18n';

/** A product on the POS screen (also shown in the setup guide). */
export default function ProductTile({ product, stock, inCart, onAdd, storeCode = null }) {
    const out = stock <= 0;
    const [noPicture, setNoPicture] = useState(false); // not loaded, e.g. without a connection
    const initials = product.product_name.split(/\s+/).slice(0, 2).map((w) => w[0]).join('').toUpperCase();

    return (
        <button
            type="button"
            onClick={onAdd}
            disabled={out}
            className={cn(
                'group relative flex flex-col overflow-hidden rounded-xl border bg-card text-left shadow-sm transition-all',
                'hover:border-foreground/40 hover:shadow-md active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:shadow-sm',
            )}
        >
            <div className="relative flex aspect-[4/3] w-full items-center justify-center overflow-hidden bg-muted">
                {product.product_img_address && !noPicture ? (
                    <img src={product.product_img_address} alt="" className="absolute inset-0 h-full w-full object-cover" loading="lazy" onError={() => setNoPicture(true)} />
                ) : (
                    <span className="text-xl font-semibold text-muted-foreground sm:text-2xl">{initials}</span>
                )}
            </div>
            {inCart > 0 && (
                <Badge className="absolute right-2 top-2 tabular-nums">{formatQty(inCart)}</Badge>
            )}
            {storeCode && (
                <Badge variant="secondary" className="absolute left-2 top-2 max-w-[70%] truncate">{storeCode}</Badge>
            )}
            <div className="flex flex-1 flex-col gap-1 p-2.5 sm:p-3">
                <p className="line-clamp-2 text-[13px] font-medium leading-snug sm:text-sm">{productLabel(product)}</p>
                <div className="mt-auto flex flex-col gap-0.5 pt-1 sm:flex-row sm:items-end sm:justify-between sm:gap-2">
                    <p className="whitespace-nowrap font-semibold tabular-nums">RM {formatMoney(product.product_price)}{isWeighed(product) && <span className="text-xs font-normal text-muted-foreground">/kg</span>}</p>
                    <p className={cn('text-[11px] tabular-nums sm:text-xs', out ? 'font-medium text-destructive' : 'text-muted-foreground')}>
                        {out ? t('Out of stock') : stock === Infinity ? t('No stock kept') : isWeighed(product) ? t('{{stock}} kg left', { stock: formatKg(stock) }) : t('{{stock}} left', { stock: formatQty(stock) })}
                    </p>
                </div>
            </div>
        </button>
    );
}
