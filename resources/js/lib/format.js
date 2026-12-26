import { format } from 'date-fns';
import { t } from '@/lib/i18n';

export const today = () => format(new Date(), 'yyyy-MM-dd');

export function formatDate(value) {
    if (!value) return '—';
    const [year, month, day] = String(value).slice(0, 10).split('-');
    if (!year || !month || !day) return value;
    return `${day}/${month}/${year}`;
}

export function formatMoney(value) {
    return Number(value || 0).toLocaleString('en-MY', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
    });
}

export function formatQty(value) {
    return Number(value || 0).toLocaleString('en-MY', {
        minimumFractionDigits: 0,
        maximumFractionDigits: 4,
    });
}

/** Document type metadata shared across inventory pages. */
export const DOC_TYPES = {
    GRN: { label: t('Goods Received Note'), short: 'GRN', party: t('Supplier') },
    'Opening Stock': { label: t('Opening Stock'), short: t('Opening'), party: t('Supplier') },
    SOD: { label: t('Stock Out Document'), short: 'SOD', party: t('Recipient') },
    'Sales Invoice': { label: t('Sales Invoice'), short: t('Invoice'), party: t('Customer') },
    'Stock Adjustment': { label: t('Stock Adjustment'), short: t('Adjustment'), party: t('Source') },
    'Item Disposal Note': { label: t('Item Disposal Note'), short: t('Disposal'), party: t('Source') },
};

/** Sold by weight: priced per kg, quantities in kg. */
export const isWeighed = (product) => product?.sold_by === 'weight';

/** Weight in kg with up to 3 decimals: "0.735", "2". */
export function formatKg(value) {
    return Number(value || 0).toLocaleString('en-MY', { minimumFractionDigits: 0, maximumFractionDigits: 3 });
}

/** Stock is counted in whole units ("12 units"), or in kg for products sold by weight ("2.4 kg"). */
export function formatUnits(value, product = null) {
    const n = Number(value || 0);
    if (isWeighed(product)) return `${formatKg(n)} kg`;
    return t('{{quantity}} units', { quantity: formatQty(n), count: n });
}

/** A product's size is only a description of one unit, e.g. "500 Milliliter" (none when sold by weight). */
export function productSize(product) {
    if (isWeighed(product)) return '';
    return [product?.product_num_of_measure, product?.product_unit && t(product.product_unit)].filter(Boolean).join(' ');
}

/** Whole-unit quantity from an input value (never negative). */
export function wholeUnits(value) {
    return Math.max(0, Math.floor(Number(value) || 0));
}

/** Product name followed by its size and unit, e.g. "Spritzer Mineral Water 500 Milliliter". */
export function productLabel(product) {
    return [product?.product_name, productSize(product)].filter(Boolean).join(' ');
}
