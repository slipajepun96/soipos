import { Link, useForm, usePage } from '@inertiajs/react';
import { Button } from '@/Components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/Components/ui/card';
import { Input } from '@/Components/ui/input';
import FormField from '@/Components/inventory/FormField';
import { formatMoney } from '@/lib/format';
import { percent, quote, taxRows } from '@/lib/tax';
import { cn } from '@/lib/utils';

const EXAMPLE = 100;

/** Owner: sales tax (SST) and the optional service charge, for every store of the company. */
export default function TaxTab({ tax }) {
    const { store } = usePage().props;
    const form = useForm({
        enabled: tax.enabled,
        name: tax.name ?? 'SST',
        reg_no: tax.reg_no ?? '',
        rate: tax.rate || '',
        inclusive: tax.inclusive,
        service_charge_enabled: tax.service_charge_enabled,
        service_charge_rate: tax.service_charge_rate || '',
    });
    const { data, setData, errors } = form;

    const submit = (e) => {
        e.preventDefault();
        form.put(route('company.tax.update'), { preserveScroll: true, onSuccess: () => form.setDefaults() });
    };

    const example = quote([{ amount: EXAMPLE, rate: data.rate }], { serviceCharge: true, settings: data });
    const rows = taxRows({ taxLines: example.taxLines, name: data.name || 'Tax', inclusive: data.inclusive });

    return (
        <form onSubmit={submit} className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
            <div className="space-y-6">
                <Card>
                    <CardHeader>
                        <CardTitle>Sales tax</CardTitle>
                        <CardDescription>Only charge tax if your business is registered for it. Applies to all your stores.</CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-5">
                        <Toggle checked={data.enabled} onChange={(v) => setData('enabled', v)} label="Charge tax on sales" />
                        {data.enabled && (
                            <>
                                <div className="grid gap-4 md:grid-cols-4">
                                    <FormField label="Tax name" htmlFor="tax_name" required error={errors.name} hint="Shown on receipts">
                                        <Input id="tax_name" maxLength={20} value={data.name} onChange={(e) => setData('name', e.target.value)} />
                                    </FormField>
                                    <FormField label="Standard rate (%)" htmlFor="tax_rate" required error={errors.rate}>
                                        <Input id="tax_rate" type="number" min="0.01" max="100" step="0.01" value={data.rate} onChange={(e) => setData('rate', e.target.value)} placeholder="e.g. 6" />
                                    </FormField>
                                    <FormField label="Registration no." htmlFor="tax_reg_no" required error={errors.reg_no} hint="Printed on receipts and invoices" className="md:col-span-2">
                                        <Input id="tax_reg_no" maxLength={50} value={data.reg_no} onChange={(e) => setData('reg_no', e.target.value)} placeholder="e.g. W10-1808-32000001" />
                                    </FormField>
                                </div>
                                <fieldset>
                                    <legend className="mb-2 text-sm font-medium">Your product prices</legend>
                                    <div className="grid gap-2 sm:grid-cols-2">
                                        {[
                                            [true, 'Already include tax', 'The customer pays the price shown.'],
                                            [false, 'Do not include tax', 'Tax is added to the bill at checkout.'],
                                        ].map(([value, label, hint]) => (
                                            <label key={label} className={cn('cursor-pointer rounded-md border p-3 text-sm focus-within:ring-2 focus-within:ring-ring', data.inclusive === value && 'border-primary ring-1 ring-primary')}>
                                                <input type="radio" name="inclusive" className="sr-only" checked={data.inclusive === value} onChange={() => setData('inclusive', value)} />
                                                <span className="font-medium">{label}</span>
                                                <span className="block text-xs text-muted-foreground">{hint}</span>
                                            </label>
                                        ))}
                                    </div>
                                </fieldset>
                                <p className="text-xs text-muted-foreground">
                                    Some products not taxed, or at another rate? Set it on the product or its category{store ? <> in <Link href={route('product.index')} className="font-medium text-foreground underline underline-offset-4">Products</Link></> : ' in Inventory'}, after saving this.
                                </p>
                            </>
                        )}
                    </CardContent>
                </Card>

                <Card>
                    <CardHeader>
                        <CardTitle>Service charge</CardTitle>
                        <CardDescription>Optional. This is your own charge, not a government tax.</CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-5">
                        <Toggle
                            checked={data.service_charge_enabled} onChange={(v) => setData('service_charge_enabled', v)}
                            label="Add a service charge" hint="Added to every POS sale. The cashier can switch it off for one sale, e.g. a takeaway."
                        />
                        {data.service_charge_enabled && (
                            <FormField label="Service charge (%)" htmlFor="service_charge_rate" required error={errors.service_charge_rate} hint="Worked out on the price before tax. Tax is not charged on it." className="max-w-xs">
                                <Input id="service_charge_rate" type="number" min="0.01" max="100" step="0.01" value={data.service_charge_rate} onChange={(e) => setData('service_charge_rate', e.target.value)} placeholder="e.g. 10" />
                            </FormField>
                        )}
                    </CardContent>
                </Card>

                <div className="flex items-center justify-end gap-3">
                    {form.recentlySuccessful && <span className="text-sm text-muted-foreground">Saved.</span>}
                    <Button type="submit" disabled={!form.isDirty || form.processing}>{form.processing ? 'Saving…' : 'Save'}</Button>
                </div>
            </div>

            <Card className="lg:sticky lg:top-6 lg:self-start">
                <CardHeader className="pb-3"><CardTitle className="text-base">Example: RM {formatMoney(EXAMPLE)} sale</CardTitle></CardHeader>
                <CardContent className="space-y-2 text-sm">
                    <Row label="Subtotal" value={EXAMPLE} />
                    {example.serviceCharge > 0 && <Row label={`Service charge ${percent(data.service_charge_rate)}`} value={example.serviceCharge} />}
                    {!data.inclusive && rows.map((r) => <Row key={r.key} label={r.label} value={r.amount} />)}
                    <Row label="Customer pays" value={example.total} strong />
                    {data.inclusive && rows.map((r) => <Row key={r.key} label={r.label} value={r.amount} muted />)}
                </CardContent>
            </Card>
        </form>
    );
}

function Toggle({ checked, onChange, label, hint }) {
    return (
        <label className="flex items-start gap-3 text-sm">
            <input type="checkbox" className="mt-0.5 rounded border-input" checked={checked} onChange={(e) => onChange(e.target.checked)} />
            <span>
                <span className="font-medium">{label}</span>
                {hint && <span className="block text-xs text-muted-foreground">{hint}</span>}
            </span>
        </label>
    );
}

function Row({ label, value, strong, muted }) {
    return (
        <div className={cn('flex justify-between gap-3', strong && 'border-t pt-2 font-semibold', muted && 'text-xs text-muted-foreground')}>
            <span>{label}</span><span className="tabular-nums">{formatMoney(value)}</span>
        </div>
    );
}
