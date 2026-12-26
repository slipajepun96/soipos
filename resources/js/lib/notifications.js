import { router } from '@inertiajs/react';
import { toast } from 'sonner';
import { t } from '@/lib/i18n';

/**
 * One place that tells the user whether an action worked:
 * - flash message from the server  -> success / error toast
 * - validation errors              -> "Not saved" toast with the first problem
 * - server error / expired page    -> error toast with the server's specific reason
 * - no connection                  -> error toast
 */
let lastFlash = null;
let lastMethod = 'get';

export function showFlash(flash) {
    // Partial reloads keep the previous flash object; only show a new one.
    if (!flash || flash === lastFlash) return;
    lastFlash = flash;
    if (!flash.message) return;
    if (flash.type === 'error') toast.error(flash.message);
    else toast.success(flash.message);
}

/** The specific reason a request failed (validation, server message, status or network). */
export function errorMessage(error) {
    const response = error?.response;
    const bag = response?.data?.errors;
    if (bag) return [...new Set(Object.values(bag).flat())].join(' ');
    if (typeof response?.data?.message === 'string' && response.data.message) return response.data.message;
    if (response) return statusMessage(response.status);
    if (error?.request) return t('Could not reach the server. Check your internet connection and try again.');
    return error?.message || t('Unknown error.');
}

function statusMessage(status) {
    return {
        401: t('You are signed out. Sign in again and retry.'),
        403: t('You are not allowed to do that.'),
        404: t('Not found. It may have been deleted or the link is wrong.'),
        413: t('The upload is too large. Use a smaller file.'),
        419: t('Your session expired. Refresh the page and try again.'),
        429: t('Too many attempts. Please wait a minute and try again.'),
        500: t('Server error (500). Nothing was saved. Check storage/logs/laravel.log for the cause.'),
        502: t('The server is not responding (502). Try again shortly.'),
        503: t('The system is under maintenance (503). Try again in a few minutes.'),
        504: t('The server took too long to respond (504). Try again.'),
    }[status] || t('Request failed (error {{status}}).', { status });
}

export function registerNotifications(initialPage) {
    showFlash(initialPage?.props?.flash);

    router.on('success', (event) => showFlash(event.detail.page.props.flash));

    router.on('start', (event) => { lastMethod = event.detail.visit.method; });

    router.on('error', (event) => {
        const messages = [...new Set(Object.values(event.detail.errors || {}).flat().filter(Boolean))];
        toast.error(lastMethod === 'get' ? t('Could not load') : t('Not saved'), {
            description: messages.length
                ? [...messages.slice(0, 4), messages.length > 4 && t('(+{{number}} more, see the form)', { number: messages.length - 4 })].filter(Boolean).join(' ')
                : t('Please check the form and try again.'),
        });
    });

    router.on('invalid', (event) => {
        const response = event.detail.response;
        const data = response?.data;
        const specific = typeof data === 'object' && typeof data?.message === 'string' && data.message;
        toast.error(lastMethod === 'get' ? t('Could not load') : t('Not saved'), {
            description: specific || statusMessage(response?.status),
        });
        // Our server sends a JSON reason; anything else (e.g. Laravel's debug page) is kept in development.
        if (specific || !import.meta.env.DEV) event.preventDefault();
    });

    router.on('exception', (event) => {
        toast.error(lastMethod === 'get' ? t('Could not load') : t('Not saved'), {
            description: errorMessage(event.detail.exception),
        });
    });
}
