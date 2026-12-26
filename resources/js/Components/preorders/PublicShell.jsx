import { Head } from '@inertiajs/react';
import { CalendarDays, Clock, MapPin } from 'lucide-react';
import { format } from 'date-fns';
import LanguageSwitch from '@/Components/LanguageSwitch';
import { formatDay, t } from '@/lib/i18n';

export const pickupDate = (value) => (value ? formatDay(new Date(`${value}T00:00:00`), 'EEEE, d MMMM yyyy') : null);

/** Plain layout for customer-facing pages (no login, no app navigation). */
export function PublicShell({ title, shop, children, footer }) {
    return (
        <div className="min-h-[100dvh] bg-muted/40">
            <Head title={title} />
            <header className="pt-safe border-b bg-background">
                <div className="mx-auto flex max-w-xl items-center justify-between gap-3 px-4 py-3">
                    <span className="font-semibold tracking-tight">{shop?.name || t('Pre-order')}</span>
                    <div className="flex shrink-0 items-center gap-3 text-sm text-muted-foreground">
                        {shop?.phone && <a href={`tel:${shop.phone}`} className="hover:underline">{shop.phone}</a>}
                        <LanguageSwitch short className="flex items-center gap-1 rounded-md px-1.5 py-1 hover:bg-accent hover:text-foreground" />
                    </div>
                </div>
            </header>
            <main className="mx-auto max-w-xl space-y-4 px-4 pt-5 pb-safe">{children}</main>
            {footer}
        </div>
    );
}

export function PickupInfo({ session }) {
    return (
        <div className="space-y-2 text-sm">
            {session.pickup_date && (
                <p className="flex items-start gap-2"><CalendarDays className="mt-0.5 h-4 w-4 shrink-0" /><span><span className="font-medium">{pickupDate(session.pickup_date)}</span>{session.pickup_time && <span className="text-muted-foreground"> · {session.pickup_time}</span>}</span></p>
            )}
            {session.pickup_location && (
                <p className="flex items-start gap-2"><MapPin className="mt-0.5 h-4 w-4 shrink-0" />{session.pickup_location}</p>
            )}
            {session.closes_at && (
                <p className="flex items-start gap-2 text-muted-foreground">
                    <Clock className="mt-0.5 h-4 w-4 shrink-0" />
                    {t('Order by {{date}}', { date: formatDay(new Date(session.closes_at), "d MMM yyyy, h:mm a") })}
                </p>
            )}
        </div>
    );
}
