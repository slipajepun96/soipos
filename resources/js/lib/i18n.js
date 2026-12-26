import i18next from 'i18next';
import { createElement } from 'react';
import { Trans as Translated, initReactI18next } from 'react-i18next';
import { format } from 'date-fns';
import { ms as msDates } from 'date-fns/locale/ms';
import english from '@/locales/en.json';

/**
 * Languages of the screens. The English text is the key: t('Save'). Malay is in locales/ms.json; en.json only
 * has the singular and plural forms. `npm run lang` lists what is not translated yet. Server texts: lang/ms.json.
 * The language is known before anything is drawn, and changing it loads the page again (lib/language.js),
 * so t() also works outside components.
 */
export const LANGUAGES = [
    { code: 'en', label: 'English', short: 'EN' },
    { code: 'ms', label: 'Bahasa Melayu', short: 'BM' },
];
export const STORED = 'soipos.locale';
const known = (code) => LANGUAGES.find((l) => l.code === String(code ?? '').toLowerCase().split('-')[0])?.code;

// The server says it in <html lang>. The phone app has no server page: the choice on this phone, or the phone's language.
const page = document.documentElement;
export const locale = known(page.lang)
    ?? known(window.localStorage.getItem(STORED))
    ?? navigator.languages?.map(known).find(Boolean)
    ?? 'en';
page.lang = locale;

const malay = locale === 'ms' ? (await import('@/locales/ms.json')).default : null;

i18next.use(initReactI18next).init({
    lng: locale,
    fallbackLng: 'en',
    resources: { en: { translation: english }, ...(malay && { ms: { translation: malay } }) },
    keySeparator: false, // the keys are sentences
    nsSeparator: false,
    initAsync: false,
    returnEmptyString: false,
    interpolation: { escapeValue: false }, // React does it
    react: { useSuspense: false },
});

export const t = i18next.t.bind(i18next);

/** A sentence with a link or bold words in it: <Trans i18nKey="See <a>the plans</a>." components={{ a: <Link … /> }} /> */
export const Trans = (props) => createElement(Translated, { i18n: i18next, defaults: props.i18nKey, ...props });

/** For toLocaleString and friends. */
export const numberLocale = `${locale}-MY`;

/** Names of days and months for the calendar (react-day-picker); undefined = English. */
export const dayNames = malay ? msDates : undefined;

/** date-fns format(), with the names of days and months in the language of the screen. */
export const formatDay = (date, pattern) => format(date, pattern, { locale: dayNames });
