import { leavePage } from '@/lib/loading';

/** Addresses in the app: index.html is logging in and the POS, pages.html every other screen. */
export const SERVER = __SOIPOS_URL__.replace(/\/$/, '');
export const API = `${SERVER}/api/pos`;
export const POS_PAGE = '/index.html?pos';
export const LOGIN_PAGE = '/index.html?login';

/** The app's own address of a screen, given its path on the website. */
export const pageUrl = (path) => `/pages.html?to=${encodeURIComponent(path)}`;

export function openPage(path) {
    leavePage();
    window.location.replace(pageUrl(path));
}
