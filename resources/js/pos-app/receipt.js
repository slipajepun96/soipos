import { format } from 'date-fns';
import { formatKg, formatMoney, formatQty } from '@/lib/format';
import { percent, taxRows } from '@/lib/tax';
import { DOTS } from './escpos';
import { t } from '@/lib/i18n';

/**
 * Receipt of a sale the server does not have yet, drawn on the phone as a picture. Laid out like
 * resources/views/pdf/receipt.blade.php; it carries the temporary number instead of a barcode.
 */
const FONT = '"Inter Variable", system-ui, sans-serif';

export const receiptImage = (sale, shop, paper) => picture(paper, (pen) => drawReceipt(pen, sale, shop));

/** To see whether a printer works, and has the right paper width. */
export const testPage = ({ name, paper }) => picture(paper, ({ text, row, rule }) => {
    text('SoiPOS', { align: 'center', size: 30, bold: true });
    text(t('Test print'), { align: 'center' });
    rule();
    row(t('Printer'), name);
    row(t('Paper'), t('{{paper}} mm', { paper }));
    row(t('Date'), format(new Date(), 'dd/MM/yyyy HH:mm'));
    rule();
    row(t('LEFT EDGE'), t('RIGHT EDGE'), { bold: true });
    text(t('If both edges are complete, the paper width is right.'), { align: 'center' });
});

async function picture(paper, content) {
    const width = DOTS[paper ?? 80];
    await Promise.all(['400 22px', '700 22px'].map((f) => document.fonts.load(`${f} ${FONT}`)));
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = draw(canvas.getContext('2d'), width, content); // measure first
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    draw(ctx, width, content);
    return new Promise((resolve, reject) => { canvas.toBlob((b) => (b ? resolve(b) : reject(new Error(t('The receipt could not be made.')))), 'image/png'); });
}

function draw(ctx, WIDTH, content) {
    const MARGIN = WIDTH / 24;
    const right = WIDTH - MARGIN;
    let y = MARGIN;
    const font = (size, bold) => { ctx.font = `${bold ? 700 : 400} ${size}px ${FONT}`; };
    const wrap = (text, width) => String(text).split('\n').flatMap((part) => {
        const lines = [''];
        part.split(/\s+/).forEach((word) => {
            const longer = `${lines.at(-1)} ${word}`.trim();
            if (ctx.measureText(longer).width <= width || !lines.at(-1)) lines[lines.length - 1] = longer;
            else lines.push(word);
        });
        return lines;
    });
    const text = (value, { size = 22, bold = false, align = 'left', color = '#000', width = right - MARGIN } = {}) => {
        if (!value) return;
        font(size, bold);
        ctx.fillStyle = color;
        ctx.textAlign = align;
        wrap(value, width).forEach((line) => {
            y += size * 1.35;
            ctx.fillText(line, align === 'center' ? WIDTH / 2 : MARGIN, y);
        });
    };
    const row = (label, value, { size = 22, bold = false, color = '#000' } = {}) => {
        font(size, bold);
        const room = right - MARGIN - ctx.measureText(value).width - 16;
        const top = y;
        text(label, { size, bold, color, width: room });
        ctx.textAlign = 'right';
        ctx.fillText(value, right, top + size * 1.35);
    };
    const rule = () => {
        y += 14;
        ctx.strokeStyle = '#000';
        ctx.setLineDash([6, 6]);
        ctx.beginPath();
        ctx.moveTo(MARGIN, y);
        ctx.lineTo(right, y);
        ctx.stroke();
        y += 6;
    };
    content({ text, row, rule });
    return Math.ceil(y + MARGIN + 10);
}

function drawReceipt({ text, row, rule }, sale, shop) {
    const muted = { color: '#444' };
    const center = { align: 'center' };

    text(shop.store_name, { ...center, size: 30, bold: true });
    text([shop.company_name, shop.company_name && shop.company_reg_no && `(${shop.company_reg_no})`].filter(Boolean).join(' '), center);
    text(shop.address, { ...center, ...muted });
    text(shop.phone && t('Tel: {{phone}}', { phone: shop.phone }), { ...center, ...muted });
    text(shop.email, { ...center, ...muted });
    text(sale.tax_reg_no && t('{{tax}} No: {{number}}', { tax: sale.tax_name, number: sale.tax_reg_no }), { ...center, ...muted });
    rule();
    row(t('Cash sale (temporary no.)'), sale.receipt_no, { bold: true });
    row(t('Date'), format(new Date(sale.created_at), 'dd/MM/yyyy HH:mm'));
    row(t('Cashier'), sale.cashier_name || '-');
    row(t('Customer'), t(sale.customer_name || 'Walk-in customer'));
    rule();
    sale.items.forEach((item) => {
        text(item.name, { bold: true });
        row(`${item.weighed ? `${formatKg(item.quantity)} kg` : formatQty(item.quantity)} x ${formatMoney(item.unit_price)}${item.weighed ? '/kg' : ''}${sale.tax_name && !item.tax_rate ? ` · ${t('No {{tax}}', { tax: sale.tax_name })}` : ''}`,
            formatMoney(item.line_total), muted);
    });
    rule();
    const taxes = taxRows({ taxLines: sale.tax_lines, name: sale.tax_name, inclusive: sale.tax_inclusive });
    row(t('Subtotal'), formatMoney(sale.subtotal));
    if (sale.discount > 0) row(t('Discount'), `-${formatMoney(sale.discount)}`);
    if (sale.service_charge > 0) row(t('Service charge {{service_charge_rate}}', { service_charge_rate: percent(sale.service_charge_rate) }), formatMoney(sale.service_charge));
    if (!sale.tax_inclusive) taxes.forEach((tax) => row(tax.label, formatMoney(tax.amount)));
    if (sale.rounding) row(t('Rounding (cash)'), formatMoney(sale.rounding));
    row(t('TOTAL (RM)'), formatMoney(sale.total), { size: 30, bold: true });
    if (sale.tax_inclusive) taxes.forEach((tax) => row(tax.label, formatMoney(tax.amount), muted));
    rule();
    row(t(sale.payment_method), formatMoney(sale.amount_tendered));
    if (sale.change_due > 0) row(t('Change'), formatMoney(sale.change_due));
    if (sale.payment_reference) row(t('Ref'), sale.payment_reference);
    rule();
    text(shop.receipt_footer, center);
}
