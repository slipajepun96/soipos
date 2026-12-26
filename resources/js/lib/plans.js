import { t } from '@/lib/i18n';

/** What the two plans include: homepage, sign-up and the Subscription page. Access itself: EnsurePlanAllows.php. */
const stores = (n) => (n === 1 ? t('1 store') : t('Up to {{n}} stores', { n }));

export const planList = (pricing) => [
    {
        key: 'essential',
        name: 'Essential',
        price: 0,
        text: t('For one shop that needs a simple counter.'),
        points: [t('1 store'), t('POS with receipts and barcode scanning'), t('Up to {{essential_product_limit}} products', { essential_product_limit: pricing.essential_product_limit }), t('Stock in, stock out and stock counts'), t('Suppliers')],
    },
    {
        key: 'business',
        name: 'Business',
        price: pricing.base_price,
        text: t('Everything in SoiPOS.'),
        points: [stores(pricing.business_store_limit), t('Everything in Essential, unlimited products'), t('Sales history, daily totals and tax report'), t('Quotations, invoices and payments'), t('Pre-order forms'), t('Events and joint events')],
    },
];

export const isBusiness = (company) => company?.plan !== 'essential';

/** Has tables: orders stay open until payment. */
export const isRestaurant = (company) => company?.business_type === 'restaurant';

/** Paid extras on top of Business. Price per store, per month. */
export const addOnList = (pricing) => [
    { key: 'qr-ordering', name: t('QR Ordering'), price: pricing.qr_ordering_price, available: true, text: t('For restaurants: customers scan the QR code on their table and order from their own phone.') },
    { key: 'loyalty', name: t('Loyalty Membership'), price: 10, available: false, text: t('Members collect points and rewards when they buy.') },
];
