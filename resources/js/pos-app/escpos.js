/**
 * Receipts as commands for a receipt printer (ESC/POS, which nearly all of them understand). They are sent as a
 * picture, so every printer prints the same letters, logo and barcode as the PDF receipt.
 */
export const DOTS_PER_MM = 8; // 203 dpi
/** Paper width in mm -> dots the printer can reach. */
export const DOTS = { 58: 384, 80: 576 };
const DARK = 150; // greys become black: thermal paper has no grey
const BAND = 128; // rows per command; small printers cannot take a long receipt at once

/** images: anything drawImage takes, printed below each other. */
export function escpos(images, paper) {
    const dots = DOTS[paper];
    const parts = [[0x1b, 0x40]]; // start fresh
    images.forEach((image) => {
        const { rows, bytes } = blackAndWhite(image, dots);
        const width = dots / 8;
        for (let y = 0; y < rows; y += BAND) {
            const height = Math.min(BAND, rows - y);
            parts.push([0x1d, 0x76, 0x30, 0, width, 0, height, 0], bytes.subarray(y * width, (y + height) * width)); // GS v 0
        }
    });
    parts.push([0x1b, 0x64, paper === 80 ? 4 : 3]); // feed past the tear bar
    if (paper === 80) parts.push([0x1d, 0x56, 0x42, 0]); // cut; 58 mm printers have no cutter

    const all = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
    parts.reduce((at, p) => { all.set(p, at); return at + p.length; }, 0);
    return all;
}

/** Without its empty borders; in the middle of the paper, and only made smaller if it does not fit. */
function blackAndWhite(image, dots) {
    const source = toPixels(image, image.width, image.height, 0, 0, image.width, image.height);
    const box = inkBox(source);
    if (!box) return { rows: 0, bytes: new Uint8Array() };
    const scale = Math.min(1, dots / box.width);
    const width = Math.round(box.width * scale);
    const rows = Math.round(box.height * scale);
    const pixels = scale === 1 ? null : toPixels(image, width, rows, box.x, box.y, box.width, box.height);
    const left = Math.floor((dots - width) / 2);
    const bytes = new Uint8Array((dots / 8) * rows);
    for (let y = 0; y < rows; y += 1) {
        for (let x = 0; x < width; x += 1) {
            const dark = pixels ? isDark(pixels, x, y) : isDark(source, box.x + x, box.y + y);
            if (dark) bytes[y * (dots / 8) + ((left + x) >> 3)] |= 0x80 >> ((left + x) & 7);
        }
    }
    return { rows, bytes };
}

function toPixels(image, width, height, sx, sy, sw, sh) {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, width, height);
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(image, sx, sy, sw, sh, 0, 0, width, height);
    return ctx.getImageData(0, 0, width, height);
}

const isDark = ({ data, width }, x, y) => {
    const i = (y * width + x) * 4;
    return data[i] * 0.3 + data[i + 1] * 0.59 + data[i + 2] * 0.11 < DARK;
};

function inkBox(pixels) {
    let [left, right, top, bottom] = [pixels.width, -1, -1, -1];
    for (let y = 0; y < pixels.height; y += 1) {
        for (let x = 0; x < pixels.width; x += 1) {
            if (isDark(pixels, x, y)) {
                if (x < left) left = x;
                if (x > right) right = x;
                if (top < 0) top = y;
                bottom = y;
            }
        }
    }
    return right < 0 ? null : { x: left, y: top, width: right - left + 1, height: bottom - top + 1 };
}
