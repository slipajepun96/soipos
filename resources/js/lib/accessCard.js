import { isNativeApp, openBlob } from '@/lib/native';
import { roleLabel } from '@/lib/roles';
import { toast } from 'sonner';
import { t } from '@/lib/i18n';

const escapeHtml = (value) => String(value ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/** QR code as an SVG string (for cameras and 2D scanners). */
function qrSvg({ QRCodeWriter, BarcodeFormat }, text) {
    const matrix = new QRCodeWriter().encode(text, BarcodeFormat.QR_CODE, 0, 0, new Map());
    const size = matrix.getWidth();
    let path = '';
    for (let y = 0; y < size; y++) {
        for (let x = 0; x < size; x++) if (matrix.get(x, y)) path += `M${x} ${y}h1v1h-1z`;
    }
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}" shape-rendering="crispEdges" style="display:block;width:100%"><path fill="#000" d="${path}"/></svg>`;
}

/** Code 128 (set B) as an SVG string, for ordinary barcode scanners. */
function barcodeSvg({ Code128Reader }, text) {
    const START_B = 104;
    const STOP = 106;
    const values = [...text].map((c) => c.charCodeAt(0) - 32);
    const check = values.reduce((sum, v, i) => sum + v * (i + 1), START_B) % 103;
    const widths = [START_B, ...values, check, STOP].flatMap((v) => Array.from(Code128Reader.CODE_PATTERNS[v]));
    let x = 10; // quiet zone
    let bars = '';
    widths.forEach((w, i) => {
        if (i % 2 === 0) bars += `<rect x="${x}" width="${w}" height="40"/>`;
        x += w;
    });
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${x + 10} 40" preserveAspectRatio="none" shape-rendering="crispEdges" style="display:block;width:100%;height:11mm">${bars}</svg>`;
}

/** Cards (one HTML string each) for the preview and for printing. */
export async function accessCards(members, companyName) {
    const zxing = await import('@zxing/library');
    return members.map((m) => `
        <div style="box-sizing:border-box;width:86mm;padding:5mm;border:1px solid #000;border-radius:3mm;background:#fff;color:#000;font-family:Inter Variable,Inter,system-ui,sans-serif;break-inside:avoid">
            <div style="display:flex;gap:4mm;align-items:center">
                <div style="width:27mm;flex:none">${qrSvg(zxing, m.access_code)}</div>
                <div style="min-width:0;overflow-wrap:anywhere">
                    <div style="font-size:12pt;font-weight:700;line-height:1.2">${escapeHtml(m.name)}</div>
                    <div style="font-size:9pt;margin-top:1mm">${escapeHtml(roleLabel(m.role))}</div>
                    <div style="font-size:8pt;margin-top:1mm;color:#444">${escapeHtml(companyName)}</div>
                </div>
            </div>
            <div style="margin-top:4mm">${barcodeSvg(zxing, m.access_code)}</div>
            <div style="margin-top:1.5mm;text-align:center;font:9pt ui-monospace,Menlo,Consolas,monospace">${escapeHtml(m.access_code)}</div>
        </div>`);
}

/** The app cannot print a page: the cards open as a picture in the phone's viewer, which can. */
async function openCardsPicture(cards) {
    const { toBlob } = await import('html-to-image');
    const sheet = document.createElement('div');
    sheet.style.cssText = 'box-sizing:border-box;width:98mm;padding:6mm;display:grid;gap:6mm;background:#fff';
    sheet.innerHTML = cards.join('');
    const holder = document.createElement('div');
    holder.style.cssText = 'position:fixed;left:-10000px;top:0';
    holder.append(sheet);
    document.body.append(holder);
    try {
        await openBlob(await toBlob(sheet, { pixelRatio: 3, backgroundColor: '#ffffff' }), 'SoiPOS-member-codes.png');
    } finally {
        holder.remove();
    }
}

/** Open a print page with the cards. Call it straight from a click, or the browser blocks the window. */
export function printCards(cards) {
    if (isNativeApp) {
        openCardsPicture(cards).catch((e) => toast.error(t('Could not open the cards'), { description: e?.message }));
        return true;
    }
    const page = window.open('', '_blank');
    if (!page) return false;
    page.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>Member codes</title>
        <style>@page{margin:10mm}body{margin:0;display:flex;flex-wrap:wrap;gap:6mm;align-content:flex-start}</style></head><body>${cards.join('')}</body></html>`);
    page.document.close();
    page.focus();
    page.print();
    return true;
}
