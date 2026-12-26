import { useState } from 'react';
import { useForm } from '@inertiajs/react';
import { addDays, format } from 'date-fns';
import { Alert, AlertDescription } from '@/Components/ui/alert';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/Components/ui/card';
import { Input } from '@/Components/ui/input';
import { Textarea } from '@/Components/ui/textarea';
import DatePicker from '@/Components/inventory/DatePicker';
import DocumentForm from '@/Components/inventory/DocumentForm';
import FormField from '@/Components/inventory/FormField';
import LineItemsEditor, { emptyLine } from '@/Components/inventory/LineItemsEditor';
import { formatDate, formatMoney, today } from '@/lib/format';
import { cashRounding, cashTotal, percent, quote, taxRows } from '@/lib/tax';
import { cn } from '@/lib/utils';
import { t } from '@/lib/i18n';

const TERMS = [
    { days: 0, label: t('Due on receipt') },
    { days: 7, label: t('7 days') },
    { days: 14, label: t('14 days') },
    { days: 30, label: t('30 days') },
    { days: 60, label: t('60 days') },
];

const PAYMENT_OPTIONS = [
    { key: 'later', label: t('Pay later'), hint: t('Customer pays by the due date') },
    { key: 'deposit', label: t('Deposit'), hint: t('Part paid now, rest later') },
    { key: 'full', label: t('Paid in full'), hint: t('Customer pays the whole amount now') },
];

const plusDays = (date, days) => format(addDays(new Date(`${date}T00:00:00`), days), 'yyyy-MM-dd');
const selectClass = 'h-9 w-full rounded-md border border-input bg-background px-3 text-sm shadow-sm focus:border-input focus:ring-1 focus:ring-ring';

/**
 * New invoice, or new / edited quotation (type). An invoice can start from a quotation;
 * `invoice` is an issued one being amended.
 * For a quotation, sale_date is its date and due_date the last day it is valid.
 */
export default function InvoiceForm({ type = 'invoice', quotation = null, invoice = null, products = [], availableStock = {}, paymentMethods = [], events = [], tax = {} }) {
    const isQuote = type === 'quotation';
    const amending = !!invoice;
    const editing = amending || (isQuote && !!quotation);
    const source = invoice ?? quotation;
    // Products removed since the quotation was made cannot be sold any more.
    const quoted = source?.items ?? [];
    const gone = quoted.filter((i) => !products.some((p) => p.id === i.product_id));
    const [lines, setLines] = useState(() => {
        const kept = quoted.filter((i) => !gone.includes(i));
        return kept.length ? kept.map((i) => ({ ...emptyLine(), product_id: i.product_id, quantity: i.quantity, sales_unit_price: i.unit_price })) : [emptyLine()];
    });
    const [terms, setTerms] = useState(editing ? null : 30);
    const [payment, setPayment] = useState('later');
    const form = useForm({
        customer_name: source?.customer_name ?? '',
        customer_company: source?.customer_company ?? '',
        customer_phone: source?.customer_phone ?? '',
        customer_email: source?.customer_email ?? '',
        customer_address: source?.customer_address ?? '',
        sale_date: amending ? invoice.sale_date : editing ? quotation.quote_date : today(),
        due_date: amending ? invoice.due_date ?? invoice.sale_date : editing ? quotation.valid_until : plusDays(today(), 30),
        notes: source?.notes ?? '',
        quotation_id: isQuote ? null : quotation?.id ?? null,
        sales_event_id: '',
        discount: source?.discount || '',
        service_charge: source?.service_charge > 0,
        version: source?.version,
        reason: '',
        payment_method: paymentMethods[0] || 'Cash',
        payment_amount: '',
        payment_reference: '',
    });
    const { data, setData, errors } = form;

    const taxPercent = Object.fromEntries(products.map((p) => [p.id, p.tax_percent]));
    const round2 = (n) => Math.round((Number(n) + Number.EPSILON) * 100) / 100;
    const sums = quote(
        lines.filter((l) => l.product_id).map((l) => ({
            amount: round2(Number(l.quantity || 0) * round2(l.sales_unit_price || 0)),
            rate: taxPercent[l.product_id] ?? tax.rate,
        })),
        { discount: data.discount, serviceCharge: data.service_charge, settings: tax },
    );
    const { subtotal } = sums;
    const cashInFull = !amending && payment === 'full' && data.payment_method === 'Cash';
    // An amended invoice keeps the rounding of cash already taken, unless its total changes.
    const keptRounding = amending && Math.abs(sums.total - (invoice.total - invoice.rounding)) < 0.005 ? invoice.rounding : 0;
    const rounding = cashInFull ? cashRounding(sums.total) : keptRounding;
    const total = cashInFull ? cashTotal(sums.total) : round2(sums.total + keptRounding);
    const taxes = taxRows({ taxLines: sums.taxLines, name: tax.name, inclusive: tax.inclusive });
    const paidNow = amending ? invoice.amount_paid : payment === 'full' ? total : payment === 'deposit' ? Number(data.payment_amount || 0) : 0;
    const belowPaid = amending && paidNow - total > 0.004;
    const unstocked = new Set(products.filter((p) => (p.track_stock === false && !p.is_bundle) || availableStock[p.id] === null).map((p) => p.id));
    const overdrawn = !isQuote && !amending && lines.some((l) => l.product_id && !unstocked.has(l.product_id)
        && Number(l.quantity || 0) > Number(availableStock[l.product_id] || 0));

    const setDate = (value) => {
        setData((d) => ({ ...d, sale_date: value, due_date: terms === null ? d.due_date : plusDays(value, terms) }));
    };
    const setTermDays = (days) => {
        setTerms(days);
        if (days !== null) setData('due_date', plusDays(data.sale_date, days));
    };

    const submit = (e) => {
        e.preventDefault();
        form.transform((d) => ({
            ...d,
            discount: d.discount || 0,
            expected_total: Number(d.discount || 0) > subtotal ? null : total, // too big a discount gets its own message
            sales_event_id: d.sales_event_id || null,
            pay_later: payment === 'later',
            payment_method: payment === 'later' ? null : d.payment_method,
            payment_amount: payment === 'deposit' ? d.payment_amount || 0 : null,
            items: lines
                .filter((l) => l.product_id)
                .map((l) => ({ product_id: l.product_id, quantity: l.quantity, unit_price: l.sales_unit_price || 0 })),
        }));
        const options = { preserveScroll: true };
        if (amending) form.put(route('sales.invoices.update', invoice.id), options);
        else if (editing) form.put(route('sales.quotations.update', quotation.id), options);
        else form.post(route(isQuote ? 'sales.quotations.store' : 'sales.invoices.store'), options);
    };

    // LineItemsEditor reports item errors as items.N.sales_unit_price; the server uses unit_price.
    const itemErrors = Object.fromEntries(Object.entries(errors).map(([k, v]) => [k.replace(/\.unit_price$/, '.sales_unit_price'), v]));

    return (
        <DocumentForm
            title={amending ? t('Amend {{receipt_no}}', { receipt_no: invoice.receipt_no }) : editing ? t('Edit {{quote_no}}', { quote_no: quotation.quote_no }) : isQuote ? t('New Quotation') : quotation ? t('Invoice from {{quote_no}}', { quote_no: quotation.quote_no }) : t('New Invoice')}
            description={amending ? t('The invoice keeps its number, date and payments. Stock is corrected, and the version before this change is kept.') : editing ? t('Saving makes a new revision. The version before this change is kept.') : isQuote ? t('Offer prices to a customer. No stock is taken until you create the invoice.') : t('Bill a customer. Stock is deducted now; payment can follow later.')}
            backHref={route(isQuote || quotation ? 'sales.quotations.index' : 'sales.invoices.index')}
            onSubmit={submit}
            processing={form.processing}
            canSubmit={lines.some((l) => l.product_id) && !overdrawn && !!data.customer_name.trim() && !(amending && (!data.reason.trim() || belowPaid))}
            submitLabel={editing ? t('Save revision {{number}}', { number: source.version + 1 }) : isQuote ? t('Save quotation') : payment === 'later' ? t('Issue invoice') : payment === 'full' ? t('Issue paid invoice') : t('Issue invoice with deposit')}
            details={(
                <>
                    {(gone.length > 0 || errors.quotation_id || errors.quotation || errors.version) && (
                        <Alert variant="destructive" className="md:col-span-2">
                            <AlertDescription>
                                {errors.quotation_id || errors.quotation || errors.version || t('No longer sold, so left out: {{gone}}.', { gone: gone.map((i) => i.product_name).join(', ') })}
                            </AlertDescription>
                        </Alert>
                    )}
                    <FormField label={t('Customer name')} htmlFor="customer_name" required error={errors.customer_name}>
                        <Input id="customer_name" value={data.customer_name} onChange={(e) => setData('customer_name', e.target.value)} placeholder={t('Contact person')} />
                    </FormField>
                    <FormField label={t('Company')} htmlFor="customer_company" error={errors.customer_company} hint={t('Optional — shown as the bill-to name')}>
                        <Input id="customer_company" value={data.customer_company} onChange={(e) => setData('customer_company', e.target.value)} />
                    </FormField>
                    <FormField label={t('Phone')} htmlFor="customer_phone" error={errors.customer_phone}>
                        <Input id="customer_phone" type="tel" value={data.customer_phone} onChange={(e) => setData('customer_phone', e.target.value)} />
                    </FormField>
                    <FormField label={t('Email')} htmlFor="customer_email" error={errors.customer_email}>
                        <Input id="customer_email" type="email" value={data.customer_email} onChange={(e) => setData('customer_email', e.target.value)} />
                    </FormField>
                    <FormField label={t('Billing address')} htmlFor="customer_address" error={errors.customer_address} className="md:col-span-2">
                        <Textarea id="customer_address" rows={2} value={data.customer_address} onChange={(e) => setData('customer_address', e.target.value)} />
                    </FormField>
                    <FormField label={isQuote ? t('Quotation date') : t('Invoice date')} htmlFor="sale_date" required error={errors.sale_date}>
                        {amending
                            ? <Input id="sale_date" value={formatDate(data.sale_date)} disabled />
                            : <DatePicker id="sale_date" value={data.sale_date} onChange={(v) => v && setDate(v)} />}
                    </FormField>
                    <div className="grid grid-cols-2 gap-3">
                        <FormField label={isQuote ? t('Valid for') : t('Terms')} htmlFor="terms">
                            <select
                                id="terms"
                                className={selectClass}
                                value={terms ?? 'custom'}
                                onChange={(e) => setTermDays(e.target.value === 'custom' ? null : Number(e.target.value))}
                            >
                                {TERMS.filter((t) => !isQuote || t.days > 0).map((t) => <option key={t.days} value={t.days}>{t.label}</option>)}
                                <option value="custom">{t('Custom')}</option>
                            </select>
                        </FormField>
                        <FormField label={isQuote ? t('Valid until') : t('Due date')} htmlFor="due_date" error={errors.due_date}>
                            <DatePicker id="due_date" value={data.due_date} onChange={(v) => { if (v) { setTerms(null); setData('due_date', v); } }} />
                        </FormField>
                    </div>
                    {events.length > 0 && (
                        <FormField label={t('Event')} htmlFor="sales_event_id" error={errors.sales_event_id} hint={t('Optional — include this invoice in an event report')} className="md:col-span-2">
                            <select id="sales_event_id" className={selectClass} value={data.sales_event_id} onChange={(e) => setData('sales_event_id', e.target.value)}>
                                <option value="">{t('Not part of an event')}</option>
                                {events.map((ev) => <option key={ev.id} value={ev.id}>{ev.name}</option>)}
                            </select>
                        </FormField>
                    )}
                    <FormField label={t('Notes')} htmlFor="notes" error={errors.notes} className="md:col-span-2" hint={t('Printed on the {{type}}, e.g. delivery terms', { type: isQuote ? t('quotation') : t('invoice') })}>
                        <Textarea id="notes" rows={2} value={data.notes} onChange={(e) => setData('notes', e.target.value)} />
                    </FormField>
                </>
            )}
            items={(
                <LineItemsEditor
                    mode={isQuote || amending ? 'quote' : 'out'}
                    products={products}
                    available={isQuote || amending ? undefined : availableStock}
                    lines={lines}
                    onChange={setLines}
                    showSalesPrice
                    errors={itemErrors}
                />
            )}
            extra={(
                <Card>
                    <CardHeader>
                        <CardTitle>{isQuote || amending ? t('Total') : t('Total & payment')}</CardTitle>
                        {!isQuote && !amending && <CardDescription>{t('Record a payment now, or leave it unpaid and record payments from the Invoices page.')}</CardDescription>}
                    </CardHeader>
                    <CardContent className="grid gap-6 md:grid-cols-2">
                        {editing && (
                            <FormField
                                label={t('Reason for the change')} htmlFor="reason" required={amending} error={errors.reason}
                                hint={amending ? t('Kept in the invoice history. Not printed.') : t('Optional. Kept in the quotation history, not printed.')}
                            >
                                <Textarea id="reason" rows={3} maxLength={255} value={data.reason} onChange={(e) => setData('reason', e.target.value)} />
                            </FormField>
                        )}
                        {!isQuote && !amending && <div className="space-y-4">
                            <div className="grid grid-cols-3 gap-2">
                                {PAYMENT_OPTIONS.map((o) => (
                                    <button
                                        key={o.key}
                                        type="button"
                                        onClick={() => setPayment(o.key)}
                                        className={cn(
                                            'rounded-md border px-3 py-2 text-left text-sm transition-colors',
                                            payment === o.key ? 'border-primary bg-primary text-primary-foreground' : 'hover:bg-accent',
                                        )}
                                    >
                                        <div className="font-medium">{o.label}</div>
                                        <div className={cn('text-xs', payment === o.key ? 'opacity-80' : 'text-muted-foreground')}>{o.hint}</div>
                                    </button>
                                ))}
                            </div>
                            {payment !== 'later' && (
                                <div className="grid gap-3 sm:grid-cols-2">
                                    <FormField label={t('Method')} htmlFor="payment_method" error={errors.payment_method}>
                                        <select id="payment_method" className={selectClass} value={data.payment_method} onChange={(e) => setData('payment_method', e.target.value)}>
                                            {paymentMethods.map((m) => <option key={m} value={m}>{t(m)}</option>)}
                                        </select>
                                    </FormField>
                                    {payment === 'deposit' && (
                                        <FormField label={t('Deposit (RM)')} htmlFor="payment_amount" required error={errors.payment_amount}>
                                            <Input
                                                id="payment_amount" type="number" min="0" step="0.01"
                                                value={data.payment_amount}
                                                onChange={(e) => setData('payment_amount', e.target.value)}
                                                className="text-right tabular-nums"
                                            />
                                        </FormField>
                                    )}
                                    <FormField label={t('Reference')} htmlFor="payment_reference" error={errors.payment_reference} className={payment === 'deposit' ? 'sm:col-span-2' : ''}>
                                        <Input id="payment_reference" value={data.payment_reference} onChange={(e) => setData('payment_reference', e.target.value)} placeholder={t('Optional')} />
                                    </FormField>
                                </div>
                            )}
                        </div>}

                        <dl className="space-y-2 rounded-lg border p-4 text-sm md:col-start-2">
                            <div className="flex justify-between">
                                <dt className="text-muted-foreground">{t('Subtotal')}</dt>
                                <dd className="tabular-nums">{formatMoney(subtotal)}</dd>
                            </div>
                            <div className="flex items-center justify-between gap-2">
                                <dt className="text-muted-foreground">{t('Discount (RM)')}</dt>
                                <dd>
                                    <Input
                                        type="number" min="0" step="0.01"
                                        value={data.discount}
                                        onChange={(e) => setData('discount', e.target.value)}
                                        placeholder="0.00"
                                        className="h-8 w-28 text-right tabular-nums"
                                    />
                                </dd>
                            </div>
                            {errors.discount && <p className="text-right text-xs text-destructive">{errors.discount}</p>}
                            {tax.service_charge_enabled && (
                                <div className="flex items-center justify-between gap-2">
                                    <dt>
                                        <label className="flex items-center gap-2 text-muted-foreground">
                                            <input type="checkbox" className="rounded border-input" checked={data.service_charge} onChange={(e) => setData('service_charge', e.target.checked)} />
                                            {t('Service charge {{service_charge_rate}}', { service_charge_rate: percent(tax.service_charge_rate) })}
                                        </label>
                                    </dt>
                                    <dd className="tabular-nums">{formatMoney(sums.serviceCharge)}</dd>
                                </div>
                            )}
                            {!tax.inclusive && taxes.map((r) => (
                                <div key={r.key} className="flex justify-between"><dt className="text-muted-foreground">{r.label}</dt><dd className="tabular-nums">{formatMoney(r.amount)}</dd></div>
                            ))}
                            {rounding !== 0 && (
                                <div className="flex justify-between"><dt className="text-muted-foreground">{t('Rounding (cash)')}</dt><dd className="tabular-nums">{formatMoney(rounding)}</dd></div>
                            )}
                            <div className="flex justify-between border-t pt-2 text-base font-semibold">
                                <dt>{t('Total')}</dt>
                                <dd className="tabular-nums">RM {formatMoney(total)}</dd>
                            </div>
                            {tax.inclusive && taxes.map((r) => (
                                <div key={r.key} className="flex justify-between text-xs text-muted-foreground"><dt>{r.label}</dt><dd className="tabular-nums">{formatMoney(r.amount)}</dd></div>
                            ))}
                            {errors.expected_total && <p className="text-right text-xs text-destructive">{errors.expected_total}</p>}
                            {!isQuote && <><div className="flex justify-between">
                                <dt className="text-muted-foreground">{amending ? t('Already paid') : t('Paid now')}</dt>
                                <dd className="tabular-nums">{formatMoney(paidNow)}</dd>
                            </div>
                            <div className="flex justify-between font-semibold">
                                <dt>{t('Balance due')}</dt>
                                <dd className={cn('tabular-nums', paidNow > total && 'text-destructive')}>RM {formatMoney(Math.max(0, total - paidNow))}</dd>
                            </div></>}
                            {belowPaid && <p className="text-right text-xs text-destructive">{t('More than this is already paid. Refund the customer and remove the payment first.')}</p>}
                        </dl>
                    </CardContent>
                </Card>
            )}
        />
    );
}
