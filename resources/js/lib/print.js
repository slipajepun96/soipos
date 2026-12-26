import axios from 'axios';
import { t } from '@/lib/i18n';

const FRAME_ID = 'print-frame';

/** Phones and tablets cannot print a PDF from a hidden frame; they open it instead. */
const canPrintInPage = () => navigator.pdfViewerEnabled !== false
    && !/Android|iPhone|iPad|iPod/i.test(navigator.userAgent)
    && !(navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1); // iPad posing as a Mac

/**
 * Load a PDF and go straight to the print dialog, without leaving the page. Where the browser
 * cannot do that, the PDF opens in a new tab. Throws when the PDF cannot be loaded.
 */
export async function printPdf(url) {
    const openTab = () => window.open(url, '_blank', 'noopener');
    if (!canPrintInPage()) {
        openTab();
        return;
    }

    const { data } = await axios.get(url, { responseType: 'blob' });
    const src = URL.createObjectURL(new Blob([data], { type: 'application/pdf' }));

    // The frame must stay while the print dialog is open, so the previous one is removed here.
    const previous = document.getElementById(FRAME_ID);
    if (previous) {
        URL.revokeObjectURL(previous.src);
        previous.remove();
    }
    const frame = document.createElement('iframe');
    frame.id = FRAME_ID;
    frame.title = t('Print');
    frame.setAttribute('aria-hidden', 'true');
    frame.style.cssText = 'position:fixed;right:0;bottom:0;width:1px;height:1px;border:0;opacity:0;pointer-events:none';
    const loaded = new Promise((resolve) => { frame.onload = resolve; });
    frame.src = src;
    document.body.appendChild(frame);
    await loaded;

    try {
        frame.contentWindow.focus();
        frame.contentWindow.print();
    } catch {
        openTab(); // the browser's PDF viewer does not allow printing from here
    }
}
