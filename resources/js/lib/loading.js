/**
 * The loading logo over the page while something loads (the same one as at start-up, resources/loading.html,
 * which is in the HTML of the website and of the phone app's own pages).
 */
const running = new Set();
const show = () => document.body.classList.toggle('is-loading', running.size > 0);

/** Shows the logo unless it is stopped within `delay` ms. Returns the function that stops it. */
export function startLoading({ delay = 250, atMost } = {}) {
    const id = {};
    const start = setTimeout(() => { running.add(id); show(); }, delay);
    const stop = () => {
        clearTimeout(start);
        clearTimeout(end);
        running.delete(id);
        show();
    };
    const end = atMost ? setTimeout(stop, atMost) : undefined;
    return stop;
}

export async function withLoading(promise) {
    const stop = startLoading();
    try { return await promise; } finally { stop(); }
}

/** The window is on its way to another page, which brings its own logo. Never locks the page if that fails. */
export const leavePage = () => startLoading({ delay: 100, atMost: 30000 });

/** Website: while a page opens or a form is sent. Filters on the same page only show the line at the top. */
export function showPageLoading(router) {
    const covers = ({ url, method, prefetch, async }) => !prefetch && !async && (method !== 'get' || url.pathname !== window.location.pathname);
    let stop = null;
    router.on('start', ({ detail: { visit } }) => { if (covers(visit)) { stop?.(); stop = startLoading(); } });
    // The address may have changed by now, so do not ask covers() again.
    router.on('finish', ({ detail: { visit } }) => { if (!visit.prefetch && !visit.async) { stop?.(); stop = null; } });
}

// Going back can show the page exactly as it was left.
window.addEventListener('pageshow', (event) => { if (event.persisted) { running.clear(); show(); } });
