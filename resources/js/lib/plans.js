/** What the two plans include: homepage, sign-up and the Subscription page. Access itself: EnsurePlanAllows.php. */
const stores = (n) => (n === 1 ? '1 store' : `Up to ${n} stores`);

export const planList = (pricing) => [
    {
        key: 'essential',
        name: 'Essential',
        price: 0,
        text: 'For one shop that needs a simple counter.',
        points: ['1 store', 'POS with receipts and barcode scanning', `Up to ${pricing.essential_product_limit} products`, 'Stock in, stock out and stock counts', 'Suppliers'],
    },
    {
        key: 'business',
        name: 'Business',
        price: pricing.base_price,
        text: 'Everything in SoiPOS.',
        points: [stores(pricing.business_store_limit), 'Everything in Essential, unlimited products', 'Sales history, daily totals and tax report', 'Quotations, invoices and payments', 'Pre-order forms', 'Events and joint events'],
    },
];

export const isBusiness = (company) => company?.plan !== 'essential';

/** Has tables: orders stay open until payment. */
export const isRestaurant = (company) => company?.business_type === 'restaurant';

/** Paid extras that are announced but cannot be bought yet. Price per store, per month. */
export const ADD_ONS = [
    { key: 'qr-ordering', name: 'QR Ordering', price: 10, text: 'Customers scan a QR code and order from their own phone.' },
    { key: 'loyalty', name: 'Loyalty Membership', price: 10, text: 'Members collect points and rewards when they buy.' },
];
