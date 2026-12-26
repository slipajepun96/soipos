import { changeLanguage } from '@/lib/language';
import { LANGUAGES, locale, t } from '@/lib/i18n';

export default function LanguageForm({ className = '' }) {
    return (
        <section className={className}>
            <header>
                <h2 className="text-lg font-medium text-gray-900">{t('Language')}</h2>
                <p className="mt-1 text-sm text-gray-600">{t('Used on every device where you log in.')}</p>
            </header>

            <div className="mt-6 space-y-3">
                {LANGUAGES.map(({ code, label }) => (
                    <label key={code} className="flex items-center gap-2 text-sm">
                        <input type="radio" name="language" className="border-input" checked={code === locale} onChange={() => changeLanguage(code)} />
                        <span lang={code}>{label}</span>
                    </label>
                ))}
            </div>
        </section>
    );
}
