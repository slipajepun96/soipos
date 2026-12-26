import { Languages } from 'lucide-react';
import { LANGUAGES, locale } from '@/lib/i18n';
import { changeLanguage } from '@/lib/language';

const other = LANGUAGES.find((l) => l.code !== locale);

/** Button to the other language, named in that language so its readers find it. `short`: "BM" on phones. */
export default function LanguageSwitch({ className, short = false }) {
    return (
        <button type="button" lang={other.code} title={other.label} aria-label={other.label} onClick={() => changeLanguage(other.code)} className={className}>
            <Languages className="h-4 w-4 shrink-0" aria-hidden="true" />
            {short ? <><span className="sm:hidden">{other.short}</span><span className="hidden sm:inline">{other.label}</span></> : other.label}
        </button>
    );
}
