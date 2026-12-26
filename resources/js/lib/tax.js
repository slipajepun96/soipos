import { t } from '@/lib/i18n';

/** Sale totals with tax and service charge. Same rules and rounding as app/Support/Tax.php. */

const sen = (rm) => Math.round((Number(rm || 0) + Number.EPSILON) * 100);
const divide = (number, by) => (by === 0 ? 0 : Math.floor((2 * number + by) / (2 * by))); // rounds halves up

/** What to add to a total paid in cash so it ends in 0 or 5 sen. */
export const cashRounding = (total) => (divide(sen(total), 5) * 5 - sen(total)) / 100;

/** Total to pay in cash, rounded to the nearest 5 sen. */
export const cashTotal = (total) => (divide(sen(total), 5) * 5) / 100;

export const percent = (rate) => `${Number(Number(rate || 0).toFixed(2))}%`;

/** lines: [{ amount, rate }] in RM and percent. */
export function quote(lines, { discount = 0, serviceCharge = false, settings = {} } = {}) {
    const groups = new Map();
    lines.forEach((l) => {
        const bp = settings.enabled ? Math.round(Number(l.rate || 0) * 100) : 0;
        groups.set(bp, (groups.get(bp) || 0) + sen(l.amount));
    });
    const subtotal = [...groups.values()].reduce((s, v) => s + v, 0);
    const off = Math.min(subtotal, sen(discount));
    const inclusive = settings.inclusive !== false;

    const taxLines = [];
    let tax = 0;
    let before = 0;
    let given = 0;
    [...groups.entries()].sort((a, b) => b[0] - a[0]).forEach(([bp, gross]) => {
        const share = divide(off * (before + gross), subtotal) - given;
        before += gross;
        given += share;
        const amount = gross - share;
        const groupTax = divide(amount * bp, inclusive ? 10000 + bp : 10000);
        tax += groupTax;
        taxLines.push({ rate: bp / 100, taxable: (inclusive ? amount - groupTax : amount) / 100, tax: groupTax / 100 });
    });

    const beforeTax = subtotal - off - (inclusive ? tax : 0);
    const charge = serviceCharge && settings.service_charge_enabled
        ? divide(beforeTax * Math.round(Number(settings.service_charge_rate || 0) * 100), 10000) : 0;

    return {
        subtotal: subtotal / 100,
        discount: off / 100,
        serviceCharge: charge / 100,
        tax: tax / 100,
        total: (beforeTax + tax + charge) / 100,
        taxLines: settings.enabled ? taxLines : [],
    };
}

/** One quote for several stores' parts of a joint sale. */
export function addQuotes(quotes) {
    const sum = (key) => Math.round(quotes.reduce((s, q) => s + q[key], 0) * 100) / 100;
    const rates = {};
    quotes.flatMap((q) => q.taxLines).forEach((l) => {
        const r = (rates[l.rate] ??= { rate: l.rate, taxable: 0, tax: 0 });
        r.taxable = Math.round((r.taxable + l.taxable) * 100) / 100;
        r.tax = Math.round((r.tax + l.tax) * 100) / 100;
    });
    return {
        subtotal: sum('subtotal'), discount: sum('discount'), serviceCharge: sum('serviceCharge'), tax: sum('tax'), total: sum('total'),
        taxLines: Object.values(rates).sort((a, b) => b.rate - a.rate),
    };
}

/** Rows to show for the tax, e.g. "SST 6% on 94.34". Pass a saved sale's fields or a quote's. */
export function taxRows({ taxLines, name, inclusive }) {
    return (taxLines || []).filter((l) => l.rate > 0 && l.taxable > 0).map((l) => ({
        key: l.rate,
        label: t(inclusive ? 'Includes {{name}} {{rate}} on {{amount}}' : '{{name}} {{rate}} on {{amount}}', { name, rate: percent(l.rate), amount: l.taxable.toFixed(2) }),
        amount: l.tax,
    }));
}
