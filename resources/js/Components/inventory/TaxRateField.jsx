import { useState } from 'react';
import { usePage } from '@inertiajs/react';
import InputError from '@/Components/InputError';
import InputLabel from '@/Components/InputLabel';
import { Input } from '@/Components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/Components/ui/select';
import { percent } from '@/lib/tax';
import { t } from '@/lib/i18n';

/** Tax rate of a product or category. '' = follow the category / company, 0 = not taxed. `inherit`: wording of the default, %s = the company rate. */
export default function TaxRateField({ value, onChange, error, inherit }) {
    const { tax } = usePage().props;
    const [mode, setMode] = useState(value === '' || value === null || value === undefined ? 'default' : Number(value) === 0 ? 'none' : 'custom');
    if (!tax?.enabled) return null;

    const pick = (next) => {
        setMode(next);
        onChange(next === 'none' ? '0' : '');
    };

    return (
        <div>
            <InputLabel htmlFor="tax_mode" value={tax.name} />
            <div className="mt-1 flex gap-2">
                <Select value={mode} onValueChange={pick}>
                    <SelectTrigger id="tax_mode" className="w-full"><SelectValue /></SelectTrigger>
                    <SelectContent>
                        <SelectItem value="default">{inherit.replace('%s', () => percent(tax.rate))}</SelectItem>
                        <SelectItem value="none">{t('No {{name}}', { name: tax.name })}</SelectItem>
                        <SelectItem value="custom">{t('Another rate')}</SelectItem>
                    </SelectContent>
                </Select>
                {mode === 'custom' && (
                    <div className="relative w-28 shrink-0">
                        <Input
                            type="number" min="0.01" max="100" step="0.01" required
                            value={value} onChange={(e) => onChange(e.target.value)}
                            className="pr-7 text-right tabular-nums" aria-label={t('{{name}} rate', { name: tax.name })}
                        />
                        <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-sm text-muted-foreground">%</span>
                    </div>
                )}
            </div>
            <InputError message={error} className="mt-2" />
        </div>
    );
}
