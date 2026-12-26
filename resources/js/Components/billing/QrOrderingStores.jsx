import { useState } from 'react';
import { router } from '@inertiajs/react';
import { Badge } from '@/Components/ui/badge';
import { Button } from '@/Components/ui/button';
import { confirmDialog } from '@/Components/ui/confirm-dialog';
import { t } from '@/lib/i18n';

/** Subscription page of a restaurant: QR ordering on or off for each open store. */
export default function QrOrderingStores({ stores, money }) {
    const [saving, setSaving] = useState(false);

    const change = async (store) => {
        const sure = await confirmDialog(store.on ? {
            title: t('Turn off QR ordering for {{name}}?', { name: store.name }),
            description: [t('Customers can no longer order with the QR codes on the tables. Waiters still take orders on the POS.'), store.price > 0 && t('It is not on your next monthly bill. Days already charged are not refunded.')].filter(Boolean).join(' '),
            confirmLabel: t('Turn off'),
        } : {
            title: t('Turn on QR ordering for {{name}}?', { name: store.name }),
            description: store.price > 0
                ? [
                    t('{{price}} a month is added to your subscription.', { price: money(store.price) }),
                    store.charge_now > 0
                        ? t('You get a bill of {{amount}} now, for the {{days}} days left in this month.', { amount: money(store.charge_now), days: store.remaining_days })
                        : t('There is nothing to pay now.'),
                ].join(' ')
                : t('It is free for this store.'),
            confirmLabel: t('Turn on'),
            destructive: false,
        });
        if (!sure) return;
        router.put(route('company.stores.qr', store.id), { enabled: !store.on }, { preserveScroll: true, onStart: () => setSaving(true), onFinish: () => setSaving(false) });
    };

    return (
        <div className="mt-4">
            <p className="text-sm font-semibold">{t('QR Ordering in your stores')}</p>
            <ul className="divide-y">
                {stores.map((s) => (
                    <li key={s.id} className="flex flex-wrap items-center gap-3 py-3 text-sm">
                        <div className="min-w-0 flex-1">
                            <p className="flex flex-wrap items-center gap-2 font-medium">{s.name}{s.on && <Badge>{t('On')}</Badge>}</p>
                            {!s.on && s.problem ? <p className="text-muted-foreground">{s.problem}</p> : s.price === 0 && <p className="text-muted-foreground">{t('Free for this store')}</p>}
                        </div>
                        <Button size="sm" variant={s.on ? 'outline' : 'default'} disabled={saving || (!s.on && Boolean(s.problem))} onClick={() => change(s)}>{s.on ? t('Turn off') : t('Turn on')}</Button>
                    </li>
                ))}
            </ul>
        </div>
    );
}
