import { cn } from '@/lib/utils';
import { t } from '@/lib/i18n';

// The stores' own badges: their rules do not allow changing them. Google's picture has a wide empty edge.
const STORES = {
    apple: { src: '/img/app-store-badge.svg', name: t('Download on the App Store'), img: 'h-11 w-auto' },
    google: { src: '/img/google-play-badge.png', name: t('Get it on Google Play'), img: '-m-[11px] h-[66px] w-auto max-w-none' },
};

/** One store's button. Without a link yet it cannot be pressed and says "Coming soon". */
export function StoreBadge({ store, url }) {
    const { src, name, img } = STORES[store];
    const badge = <img src={src} alt={url ? name : t('{{name}}: coming soon', { name })} className={cn('block', img)} />;

    return url
        ? <a href={url} target="_blank" rel="noopener" className="inline-block rounded-md focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4">{badge}</a>
        : (
            <span className="inline-flex flex-col items-center gap-1.5">
                {badge}
                <span className="text-xs font-medium text-muted-foreground" aria-hidden="true">{t('Coming soon')}</span>
            </span>
        );
}

export default function StoreBadges({ apps, className }) {
    return (
        <div className={cn('flex flex-wrap items-start gap-4', className)}>
            <StoreBadge store="apple" url={apps.apple} />
            <StoreBadge store="google" url={apps.google} />
        </div>
    );
}
