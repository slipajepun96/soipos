import { useState } from 'react';
import { Link, router, useForm, usePage } from '@inertiajs/react';
import { Check, CreditCard, ExternalLink, FileText, Pencil, Plus, QrCode, Trash2, Upload } from 'lucide-react';
import { confirmDialog } from '@/Components/ui/confirm-dialog';
import InventoryPage from '@/Components/inventory/InventoryPage';
import TaxTab from '@/Components/settings/TaxTab';
import SettingsTabs from '@/Components/settings/SettingsTabs';
import AddOns from '@/Components/billing/AddOns';
import QrOrderingStores from '@/Components/billing/QrOrderingStores';
import { InvoiceBadge, SubscriptionBadge } from '@/Components/billing/SubscriptionBadge';
import { Badge } from '@/Components/ui/badge';
import { Button } from '@/Components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/Components/ui/card';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/Components/ui/dialog';
import { Input } from '@/Components/ui/input';
import { Label } from '@/Components/ui/label';
import AccessCodeDialog from '@/Components/company/AccessCodeDialog';
import { formatDate, formatMoney } from '@/lib/format';
import { isNativeApp } from '@/lib/native';
import { planList } from '@/lib/plans';
import { ROLES, roleLabel } from '@/lib/roles';
import { Trans, t } from '@/lib/i18n';

/** The owner's part of Settings: stores, members and the subscription. */
export default function Manage({ tab, account, subscription, stores, staff, invoices, tax, storeQuote, pricing, payTo, payOnline, savedCard, qrOrdering }) {
    const money = (v) => `${pricing.currency} ${formatMoney(v)}`;

    return (
        <InventoryPage title={t('Settings')} description={isNativeApp ? t('Stores, members and tax of {{name}}.', { name: account.name }) : t('Stores, members, tax and subscription of {{name}}.', { name: account.name })}>
            <SettingsTabs current={tab} />
            {tab === 'stores' && <StoresTab stores={stores} quote={storeQuote} money={money} />}
            {tab === 'staff' && <StaffTab staff={staff} stores={stores} companyName={account.name} />}
            {tab === 'tax' && <TaxTab tax={tax} />}
            {tab === 'billing' && !isNativeApp && (
                <div className="space-y-4">
                    <SubscriptionCard subscription={subscription} money={money} />
                    <BillingTab company={account} subscription={subscription} invoices={invoices} pricing={pricing} payTo={payTo} payOnline={payOnline} savedCard={savedCard} qrOrdering={qrOrdering} money={money} />
                </div>
            )}
        </InventoryPage>
    );
}

function SubscriptionCard({ subscription: s, money }) {
    const line = {
        free: s.plan === 'essential' ? t('Essential plan: free for 1 store. No monthly bills.') : t('Your company is on a free plan. No bills.'),
        trial: t('Free trial: {{count}} days left (until {{trial_ends_at}}).', { count: s.days_left, trial_ends_at: formatDate(s.trial_ends_at) }),
        active: t('Paid until {{paid_until}}.', { paid_until: formatDate(s.paid_until) }),
        past_due: t('A bill is overdue. Pay it soon to keep using SoiPOS.'),
        expired: t('Your subscription has expired. Your stores are locked until the bill is paid. Your data is kept.'),
        suspended: t('Your account is suspended. Contact SoiPOS support.'),
    }[s.status];

    return (
        <Card>
            <CardContent className="flex flex-wrap items-center justify-between gap-4 p-5">
                <div className="space-y-1">
                    <div className="flex items-center gap-2"><span className="font-semibold">{t('Subscription')}</span><SubscriptionBadge status={s.status} /></div>
                    <p className="text-sm text-muted-foreground">{line}</p>
                </div>
                <div className="flex items-center gap-6 text-sm">
                    {s.status !== 'free' && <div><p className="text-muted-foreground">{t('Monthly')}</p><p className="font-semibold tabular-nums">{money(s.monthly_price)}</p></div>}
                    {s.outstanding > 0 && (
                        <div><p className="text-muted-foreground">{t('To pay')}</p><p className="font-semibold tabular-nums text-destructive">{money(s.outstanding)}</p></div>
                    )}
                </div>
            </CardContent>
        </Card>
    );
}

/* ------------------------------------------------------------------ stores */

function StoresTab({ stores, quote, money }) {
    const [editing, setEditing] = useState(null);

    return (
        <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="min-w-0 flex-1 basis-72 text-sm text-muted-foreground">{t('All stores share one product list, categories and suppliers. Stock, sales and settings are kept per store.')}</p>
                {!isNativeApp && <Button onClick={() => setEditing({})} disabled={!quote.allowed}><Plus />{t('Add store')}</Button>}
            </div>
            {!quote.allowed && !isNativeApp && (quote.limit_reached
                ? <p className="text-sm text-muted-foreground">{t('Your plan allows {{count}} open stores.', { count: quote.limit })} <Link href={route('company.show', { tab: 'billing' })} className="underline underline-offset-4">{t('See plans')}</Link></p>
                : <p className="text-sm text-destructive">{t('Pay the outstanding bill before adding stores.')}</p>)}
            <Card>
                <CardContent className="divide-y p-0">
                    {stores.map((s) => (
                        <div key={s.id} className={`flex flex-wrap items-center gap-3 px-5 py-4 ${s.is_active ? '' : 'opacity-60'}`}>
                            <div className="min-w-0 flex-1">
                                <div className="flex flex-wrap items-center gap-2 font-medium">
                                    {s.name}
                                    <Badge variant="outline" className="font-mono">{s.short_code}</Badge>
                                    {!s.is_active && <Badge variant="outline">{t('Closed')}</Badge>}
                                </div>
                                <p className="text-xs text-muted-foreground">{t('{{users_count}} staff assigned', { users_count: s.users_count })}</p>
                            </div>
                            <Button variant="ghost" size="icon" onClick={() => setEditing(s)} aria-label={t('Edit {{name}}', { name: s.name })}><Pencil /></Button>
                        </div>
                    ))}
                </CardContent>
            </Card>
            <StoreDialog store={editing} quote={quote} money={money} onClose={() => setEditing(null)} />
        </div>
    );
}

function StoreDialog({ store, quote, money, onClose }) {
    const isNew = store && !store.id;
    const form = useForm({ name: '', short_code: '', is_active: true });
    const [loadedFor, setLoadedFor] = useState(null);
    if (store && loadedFor !== store) {
        setLoadedFor(store);
        form.setData({ name: store.name ?? '', short_code: store.short_code ?? '', is_active: store.is_active ?? true });
        form.clearErrors();
    }

    const submit = (e) => {
        e.preventDefault();
        const options = { preserveScroll: true, onSuccess: () => onClose() };
        isNew ? form.post(route('company.stores.store'), options) : form.put(route('company.stores.update', store.id), options);
    };

    const reopening = store?.id && !store.is_active && form.data.is_active;
    const costNote = !isNativeApp && (isNew || reopening) && quote.monthly_increase > 0 && (
        <div className="rounded-md bg-muted p-3 text-sm">
            {quote.status === 'trial'
                ? <Trans i18nKey="Free during your trial. Afterwards your monthly bill goes up by <b>{{increase}}</b> (new total {{total}})." values={{ increase: money(quote.monthly_increase), total: money(quote.new_monthly_price) }} components={{ b: <b /> }} />
                : <><Trans i18nKey="Your monthly bill goes up by <b>{{increase}}</b> (new total {{total}})." values={{ increase: money(quote.monthly_increase), total: money(quote.new_monthly_price) }} components={{ b: <b /> }} />{' '}
                    {quote.charge_now > 0 && <Trans i18nKey="For the rest of this month ({{left}} of {{days}} days, until {{date}}) you are billed <b>{{amount}}</b> now." values={{ left: quote.remaining_days, days: quote.period_days, date: formatDate(quote.paid_until), amount: money(quote.charge_now) }} components={{ b: <b /> }} />}</>}
        </div>
    );

    return (
        <Dialog open={Boolean(store)} onOpenChange={(open) => !open && onClose()}>
            <DialogContent className="sm:max-w-md">
                <form onSubmit={submit} className="space-y-4">
                    <DialogHeader>
                        <DialogTitle>{isNew ? t('Add a store') : t('Edit {{name}}', { name: store?.name })}</DialogTitle>
                        <DialogDescription>{isNew ? t('A new store with its own stock, sales and settings. Products are shared.') : t('Rename the store or close it.')}</DialogDescription>
                    </DialogHeader>
                    <div className="space-y-2">
                        <Label htmlFor="store-name">{t('Store name')}</Label>
                        <Input id="store-name" value={form.data.name} onChange={(e) => form.setData('name', e.target.value)} placeholder={t('e.g. Kedai Ali Kuantan')} autoFocus />
                        {form.errors.name && <p className="text-sm text-destructive">{form.errors.name}</p>}
                    </div>
                    <div className="space-y-2">
                        <Label htmlFor="store-short">{t('Short code')} <span className="font-normal text-muted-foreground">({t('optional')})</span></Label>
                        <Input
                            id="store-short"
                            value={form.data.short_code}
                            onChange={(e) => form.setData('short_code', e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6))}
                            placeholder={t('Made from the name if empty')}
                            className="font-mono uppercase"
                        />
                        <p className="text-xs text-muted-foreground">{t('Starts document numbers, e.g.')} <span className="font-mono">{form.data.short_code || 'KTN'}-SIN{String(new Date().getFullYear()).slice(-2)}0000001</span>.</p>
                        {form.errors.short_code && <p className="text-sm text-destructive">{form.errors.short_code}</p>}
                    </div>
                    {!isNew && (
                        <label className="flex items-start gap-2 rounded-md border p-3 text-sm">
                            <input type="checkbox" className="mt-0.5 rounded border-input" checked={form.data.is_active} onChange={(e) => form.setData('is_active', e.target.checked)} />
                            <span>
                                <span className="font-medium">{t('Store is open')}</span>
                                <span className="block text-xs text-muted-foreground">{t('Closed stores are not charged from the next bill. Staff cannot use them; data is kept.')}</span>
                            </span>
                        </label>
                    )}
                    {form.errors.is_active && <p className="text-sm text-destructive">{form.errors.is_active}</p>}
                    {costNote}
                    <DialogFooter>
                        <Button type="button" variant="outline" onClick={onClose}>{t('Cancel')}</Button>
                        <Button type="submit" disabled={form.processing}>{isNew ? t('Add store') : t('Save')}</Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}

/* ------------------------------------------------------------------- staff */

function StaffTab({ staff, stores, companyName }) {
    const me = usePage().props.auth.user;
    const [editing, setEditing] = useState(null);
    const [codesFor, setCodesFor] = useState(null); // member ids whose cards are open
    const storeName = Object.fromEntries(stores.map((s) => [s.id, s.name]));

    const remove = async (u) => {
        if (!(await confirmDialog({ title: t('Remove {{name}}?', { name: u.name }), description: t('{{email}} will no longer be able to sign in.', { email: u.email }), confirmLabel: t('Remove') }))) return;
        router.delete(route('company.staff.destroy', u.id), { preserveScroll: true });
    };

    return (
        <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-sm text-muted-foreground">{t('Members log in with their email and the password you set, and scan their code to open the POS. Sales are recorded under whoever scanned.')}</p>
                <div className="flex gap-2">
                    <Button variant="outline" onClick={() => setCodesFor(staff.filter((u) => u.is_active).map((u) => u.id))}><QrCode />{t('All codes')}</Button>
                    <Button onClick={() => setEditing({})}><Plus />{t('Add member')}</Button>
                </div>
            </div>
            <Card>
                <CardContent className="divide-y p-0">
                    {staff.map((u) => (
                        <div key={u.id} className="flex flex-wrap items-center gap-3 px-5 py-4">
                            {u.avatar
                                ? <img src={u.avatar} alt="" className="h-9 w-9 shrink-0 rounded-full" referrerPolicy="no-referrer" />
                                : <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-muted text-sm font-semibold">{u.name.charAt(0).toUpperCase()}</span>}
                            <div className="min-w-0 grow basis-[calc(100%-3rem)] sm:flex-1">
                                <div className="flex flex-wrap items-center gap-2 font-medium">
                                    {u.name}
                                    <Badge variant={u.role === 'owner' ? 'default' : 'secondary'}>{roleLabel(u.role)}</Badge>
                                    {u.is_account_holder && <Badge variant="outline">{t('Account holder')}</Badge>}
                                    {!u.is_active && <Badge variant="destructive">{t('Blocked')}</Badge>}
                                    {u.id === me.id && <Badge variant="outline">{t('You')}</Badge>}
                                </div>
                                <p className="break-all text-sm text-muted-foreground">{u.email}</p>
                                {u.role !== 'owner' && (
                                    <div className="mt-1.5 flex flex-wrap gap-1">
                                        {u.store_ids.length
                                            ? u.store_ids.map((id) => <Badge key={id} variant="outline" className="font-normal">{storeName[id]}</Badge>)
                                            : <span className="text-xs text-destructive">{t('No store assigned: cannot sign in')}</span>}
                                    </div>
                                )}
                            </div>
                            <div className="ml-auto flex gap-1">
                                <Button variant="outline" size="sm" onClick={() => setCodesFor([u.id])}><QrCode />{t('Code')}</Button>
                                <Button variant="ghost" size="icon" onClick={() => setEditing(u)} aria-label={t('Edit {{name}}', { name: u.name })}><Pencil /></Button>
                                {u.id !== me.id && !u.is_account_holder && (
                                    <Button variant="ghost" size="icon" onClick={() => remove(u)} aria-label={t('Remove {{name}}', { name: u.name })}><Trash2 /></Button>
                                )}
                            </div>
                        </div>
                    ))}
                </CardContent>
            </Card>
            <AccessCodeDialog members={codesFor && staff.filter((u) => codesFor.includes(u.id))} companyName={companyName} onClose={() => setCodesFor(null)} />
            <StaffDialog user={editing} stores={stores} locked={editing && (editing.id === me.id || editing.is_account_holder)} onClose={() => setEditing(null)} />
        </div>
    );
}

function StaffDialog({ user, stores, locked, onClose }) {
    const isNew = user && !user.id;
    const form = useForm({ name: '', email: '', password: '', role: 'cashier', is_active: true, store_ids: [] });
    const [loadedFor, setLoadedFor] = useState(null);
    if (user && loadedFor !== user) {
        setLoadedFor(user);
        const open = stores.filter((s) => s.is_active);
        form.setData({
            name: user.name ?? '', email: user.email ?? '', password: '', role: user.role ?? 'cashier', is_active: user.is_active ?? true,
            store_ids: user.store_ids ?? (open.length === 1 ? [open[0].id] : []),
        });
        form.clearErrors();
    }

    const toggleStore = (id) => form.setData('store_ids', form.data.store_ids.includes(id) ? form.data.store_ids.filter((x) => x !== id) : [...form.data.store_ids, id]);
    const submit = (e) => {
        e.preventDefault();
        const options = { preserveScroll: true, onSuccess: () => onClose() };
        isNew ? form.post(route('company.staff.store'), options) : form.put(route('company.staff.update', user.id), options);
    };
    const storeError = form.errors.store_ids || Object.entries(form.errors).find(([k]) => k.startsWith('store_ids.'))?.[1];

    return (
        <Dialog open={Boolean(user)} onOpenChange={(open) => !open && onClose()}>
            <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-lg">
                <form onSubmit={submit} className="space-y-4">
                    <DialogHeader>
                        <DialogTitle>{isNew ? t('Add member') : t('Edit {{name}}', { name: user?.name })}</DialogTitle>
                        <DialogDescription>{t('They log in with this email and password.')}</DialogDescription>
                    </DialogHeader>
                    <div className="grid gap-4 sm:grid-cols-2">
                        <div className="space-y-2">
                            <Label htmlFor="s-name">{t('Name')}</Label>
                            <Input id="s-name" value={form.data.name} onChange={(e) => form.setData('name', e.target.value)} autoFocus />
                            {form.errors.name && <p className="text-sm text-destructive">{form.errors.name}</p>}
                        </div>
                        <div className="space-y-2">
                            <Label htmlFor="s-email">{t('Email')}</Label>
                            <Input id="s-email" type="email" value={form.data.email} onChange={(e) => form.setData('email', e.target.value.toLowerCase())} placeholder="name@gmail.com" />
                            {form.errors.email && <p className="text-sm text-destructive">{form.errors.email}</p>}
                        </div>
                    </div>

                    {!locked && (
                        <div className="space-y-2">
                            <Label htmlFor="s-password">{isNew ? t('Password') : t('New password')}</Label>
                            <Input id="s-password" type="text" autoComplete="new-password" value={form.data.password} onChange={(e) => form.setData('password', e.target.value)} placeholder={isNew ? t('At least 8 characters') : t('Leave empty to keep the current password')} />
                            <p className="text-xs text-muted-foreground">{isNew ? t('Give this to them. Managers and owners can change it on their Profile page.') : t('Set a new one if they forgot theirs.')}</p>
                            {form.errors.password && <p className="text-sm text-destructive">{form.errors.password}</p>}
                        </div>
                    )}

                    {!locked && (
                        <div className="space-y-2">
                            <Label>{t('Role')}</Label>
                            <div className="grid gap-2 sm:grid-cols-3">
                                {ROLES.map(({ value, label, hint }) => (
                                    <label key={value} className={`cursor-pointer rounded-md border p-3 text-sm ${form.data.role === value ? 'border-primary ring-1 ring-primary' : ''}`}>
                                        <input type="radio" name="role" value={value} className="sr-only" checked={form.data.role === value} onChange={() => form.setData('role', value)} />
                                        <span className="font-medium">{label}</span>
                                        <span className="block text-xs text-muted-foreground">{hint}</span>
                                    </label>
                                ))}
                            </div>
                        </div>
                    )}

                    {form.data.role !== 'owner' && (
                        <div className="space-y-2">
                            <Label>{t('Stores')}</Label>
                            <div className="max-h-56 space-y-1 overflow-y-auto rounded-md border p-2">
                                {stores.map((s) => (
                                    <label key={s.id} className="flex items-center gap-2 rounded px-2 py-1.5 text-sm hover:bg-accent">
                                        <input type="checkbox" className="rounded border-input" checked={form.data.store_ids.includes(s.id)} onChange={() => toggleStore(s.id)} />
                                        <span className="flex-1">{s.name}</span>
                                        {!s.is_active && <Badge variant="outline" className="font-normal">{t('Closed')}</Badge>}
                                    </label>
                                ))}
                            </div>
                            {storeError && <p className="text-sm text-destructive">{storeError}</p>}
                        </div>
                    )}

                    {!isNew && !locked && (
                        <label className="flex items-start gap-2 rounded-md border p-3 text-sm">
                            <input type="checkbox" className="mt-0.5 rounded border-input" checked={form.data.is_active} onChange={(e) => form.setData('is_active', e.target.checked)} />
                            <span><span className="font-medium">{t('Can sign in')}</span><span className="block text-xs text-muted-foreground">{t('Untick to block this person without removing them.')}</span></span>
                        </label>
                    )}
                    {locked && !isNew && <p className="rounded-md bg-muted p-3 text-xs text-muted-foreground">{t("Your own role, password and the account holder's access cannot be changed here. Change your password on your Profile page.")}</p>}

                    <DialogFooter>
                        <Button type="button" variant="outline" onClick={onClose}>{t('Cancel')}</Button>
                        <Button type="submit" disabled={form.processing}>{isNew ? t('Add') : t('Save')}</Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}

/* ----------------------------------------------------------------- billing */

function BillingTab({ company, subscription, invoices, pricing, payTo, payOnline, savedCard, qrOrdering, money }) {
    const [saveCard, setSaveCard] = useState(false);
    const unpaid = invoices.filter((i) => i.status === 'unpaid');
    const hasBank = payTo.bank_name && payTo.bank_account_no;
    const nameForm = useForm({ name: company.name, business_type: company.business_type ?? 'retail' });

    return (
        <div className="grid gap-4 lg:grid-cols-3">
            <div className="space-y-4 lg:col-span-2">
                <PlanPicker subscription={subscription} pricing={pricing} upgradeBill={unpaid.find((i) => i.type === 'renewal')} money={money} />
                <Card>
                    <CardHeader className="pb-2"><CardTitle className="text-base">{t('Add-ons')}</CardTitle></CardHeader>
                    <CardContent>
                        <AddOns pricing={pricing} />
                        {qrOrdering.length > 0
                            ? <QrOrderingStores stores={qrOrdering} money={money} />
                            : company.business_type !== 'restaurant' && <p className="mt-3 text-sm text-muted-foreground">{t('QR Ordering is for restaurants. To use it, change the type of business under Company.')}</p>}
                    </CardContent>
                </Card>
                <Card>
                    <CardHeader className="pb-2"><CardTitle className="text-base">{t('Bills')}</CardTitle></CardHeader>
                    <CardContent className="divide-y p-0">
                        {invoices.length === 0 && <p className="px-6 pb-6 text-sm text-muted-foreground">{subscription.status === 'trial' ? t('No bills yet. Your first bill comes before the trial ends.') : t('No bills yet.')}</p>}
                        {invoices.map((inv) => <InvoiceRow key={inv.id} invoice={inv} money={money} saveCard={saveCard} savedCard={savedCard} />)}
                    </CardContent>
                </Card>
            </div>

            <div className="space-y-4">
                {savedCard && <SavedCard card={savedCard} />}
                {unpaid.some((i) => i.can_pay_online) && (
                    <Card>
                        <CardHeader className="pb-2"><CardTitle className="text-base">{t('Pay online')}</CardTitle></CardHeader>
                        <CardContent className="space-y-3 text-sm">
                            <p className="text-muted-foreground">{t("Press Pay online on the bill. You pay on Stripe's secure page, and the bill is marked paid by itself.")}</p>
                            {!savedCard && (
                                <label className="flex cursor-pointer items-start gap-2">
                                    <input type="checkbox" className="mt-0.5 rounded border-input text-primary" checked={saveCard} onChange={(e) => setSaveCard(e.target.checked)} />
                                    <span>{t('Save my card and pay my subscription bills with it on their due date. I can remove it here any time. (Cards only, not FPX.)')}</span>
                                </label>
                            )}
                        </CardContent>
                    </Card>
                )}
                {unpaid.length > 0 && (!payOnline || hasBank) && (
                    <Card>
                        <CardHeader className="pb-2"><CardTitle className="text-base">{payOnline ? t('Or pay by bank transfer') : t('How to pay')}</CardTitle></CardHeader>
                        <CardContent className="space-y-3 text-sm">
                            {hasBank ? (
                                <div className="space-y-1 rounded-md bg-muted p-3">
                                    <p>{payTo.bank_name}</p>
                                    <p className="font-mono text-base font-semibold">{payTo.bank_account_no}</p>
                                    {payTo.bank_account_name && <p>{payTo.bank_account_name}</p>}
                                </div>
                            ) : <p className="text-muted-foreground">{t('Payment details will be sent to you by SoiPOS.')}</p>}
                            {payTo.payment_note && <p className="whitespace-pre-line text-muted-foreground">{payTo.payment_note}</p>}
                            <p className="text-muted-foreground">{t('Put the bill number as the payment reference, then upload the transfer slip on the bill.')}</p>
                        </CardContent>
                    </Card>
                )}
                <Card>
                    <CardHeader className="pb-2"><CardTitle className="text-base">{t('Company')}</CardTitle></CardHeader>
                    <CardContent>
                        <form onSubmit={(e) => { e.preventDefault(); nameForm.put(route('company.update'), { preserveScroll: true, onSuccess: () => nameForm.setDefaults() }); }} className="space-y-3">
                            <Input aria-label={t('Company name')} value={nameForm.data.name} onChange={(e) => nameForm.setData('name', e.target.value)} />
                            <select aria-label={t('Type of business')} className="h-9 w-full rounded-md border border-input bg-transparent px-3 text-sm" value={nameForm.data.business_type} onChange={(e) => nameForm.setData('business_type', e.target.value)}>
                                <option value="retail">{t('Mini market or shop')}</option>
                                <option value="restaurant">{t('Restaurant or cafe (tables)')}</option>
                            </select>
                            <Button type="submit" variant="outline" disabled={nameForm.processing || !nameForm.isDirty}>{t('Save')}</Button>
                        </form>
                        <p className="mt-2 text-xs text-muted-foreground">{t('The name is also on member cards. A restaurant gets tables. The name on receipts is in Store details.')}</p>
                        {nameForm.errors.name && <p className="mt-1 text-sm text-destructive">{nameForm.errors.name}</p>}
                    </CardContent>
                </Card>
            </div>
        </div>
    );
}

function PlanPicker({ subscription, pricing, upgradeBill, money }) {
    const [saving, setSaving] = useState(false);
    const { errors } = usePage().props;
    const onBusiness = subscription.plan === 'business';
    const waiting = !onBusiness && upgradeBill; // Business starts when this bill is paid

    const change = async (plan) => {
        const sure = plan === 'business' ? await confirmDialog({
            title: t('Change to Business?'),
            description: pricing.trial_days > 0
                ? t('Your {{trial_days}}-day free trial starts now. Afterwards Business is {{base_price}} a month.', { trial_days: pricing.trial_days, base_price: money(pricing.base_price) })
                : t('Business is {{base_price}} a month. If you have no paid days left, you get a bill and Business starts when it is paid.', { base_price: money(pricing.base_price) }),
            confirmLabel: t('Change to Business'),
        }) : await confirmDialog({
            title: waiting ? t('Cancel the upgrade?') : t('Change to Essential?'),
            description: waiting
                ? t('Bill {{number}} is cancelled and you stay on Essential.', { number: upgradeBill.number })
                : t('Sales history, tax report, invoices, quotations, pre-orders, events and QR ordering close at once. Your data is kept and opens again if you return to Business.'),
            confirmLabel: waiting ? t('Cancel upgrade') : t('Change to Essential'),
        });
        if (!sure) return;
        router.put(route('company.plan.update'), { plan }, { preserveScroll: true, onStart: () => setSaving(true), onFinish: () => setSaving(false) });
    };

    return (
        <Card>
            <CardHeader className="pb-2"><CardTitle className="text-base">{t('Plan')}</CardTitle></CardHeader>
            <CardContent className="space-y-3">
                <div className="grid gap-3 sm:grid-cols-2">
                    {planList(pricing).map((plan) => {
                        const current = plan.key === subscription.plan;
                        return (
                            <div key={plan.key} className={`flex flex-col rounded-lg border p-4 text-sm ${current ? 'border-primary' : ''}`}>
                                <p className="flex items-center justify-between gap-2 font-semibold">{plan.name}{current && <Badge>{t('Current')}</Badge>}</p>
                                <p className="tabular-nums text-muted-foreground">{plan.price > 0 ? t('{{price}} / month', { price: money(plan.price) }) : plan.key === 'essential' ? t('Free') : t('Price not set yet')}</p>
                                {plan.key === 'business' && pricing.extra_store_price > 0 && <p className="text-xs text-muted-foreground">{t('+ {{extra_store_price}} / month for each additional store', { extra_store_price: money(pricing.extra_store_price) })}</p>}
                                <ul className="mb-4 mt-3 space-y-1.5">
                                    {plan.points.map((t) => <li key={t} className="flex gap-2"><Check className="mt-0.5 h-4 w-4 shrink-0 text-primary" />{t}</li>)}
                                </ul>
                                {!current && subscription.status !== 'suspended' && (waiting ? (
                                    <div className="mt-auto space-y-2">
                                        <p className="text-muted-foreground">{t('Pay bill {{number}} below to start Business.', { number: upgradeBill.number })}</p>
                                        <Button variant="outline" className="w-full" disabled={saving} onClick={() => change('essential')}>{t('Cancel upgrade')}</Button>
                                    </div>
                                ) : (
                                    <Button variant={plan.key === 'business' ? 'default' : 'outline'} className="mt-auto w-full" disabled={saving} onClick={() => change(plan.key)}>{t('Change to {{name}}', { name: plan.name })}</Button>
                                ))}
                            </div>
                        );
                    })}
                </div>
                {errors?.plan && <p className="text-sm text-destructive">{errors.plan}</p>}
                {onBusiness && subscription.status !== 'free' && <p className="text-xs text-muted-foreground">{t('Bills are due on their date. After {{grace_days}} days unpaid, your stores are locked until paid.', { grace_days: pricing.grace_days })}</p>}
            </CardContent>
        </Card>
    );
}

function SavedCard({ card }) {
    const remove = async () => {
        if (await confirmDialog({ title: t('Remove {{card}}?', { card }), description: t('Your bills are no longer paid by themselves. You pay each one yourself.'), confirmLabel: t('Remove card') })) {
            router.delete(route('company.billing.card.destroy'), { preserveScroll: true });
        }
    };

    return (
        <Card>
            <CardHeader className="pb-2"><CardTitle className="text-base">{t('Automatic payment')}</CardTitle></CardHeader>
            <CardContent className="space-y-3 text-sm">
                <p className="flex items-center gap-2 font-medium"><CreditCard className="h-4 w-4 text-muted-foreground" />{card}</p>
                <p className="text-muted-foreground">{t('Pays your subscription bills on their due date.')}</p>
                <Button size="sm" variant="outline" onClick={remove}>{t('Remove card')}</Button>
            </CardContent>
        </Card>
    );
}

function InvoiceRow({ invoice, money, saveCard, savedCard }) {
    const [uploading, setUploading] = useState(false);
    const [paying, setPaying] = useState(false);

    // Stays busy when it works: the window is then on its way to the payment page.
    const pay = () => {
        setPaying(true);
        router.post(route('company.invoices.pay', invoice.id), { save_card: saveCard }, { preserveScroll: true, preserveState: true, onError: () => setPaying(false), onSuccess: () => setPaying(false) });
    };

    const upload = (file) => {
        if (!file) return;
        setUploading(true);
        router.post(route('company.invoices.proof.store', invoice.id), { proof: file }, {
            forceFormData: true, preserveScroll: true, onFinish: () => setUploading(false),
        });
    };

    return (
        <div className="flex flex-wrap items-center gap-3 px-6 py-4">
            <FileText className="h-5 w-5 shrink-0 text-muted-foreground" />
            <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2 font-medium">
                    <span className="font-mono text-sm">{invoice.number}</span>
                    <InvoiceBadge invoice={invoice} />
                    {invoice.status === 'unpaid' && invoice.has_proof && <Badge variant="secondary">{t('Slip sent, being checked')}</Badge>}
                </div>
                <p className="text-sm text-muted-foreground">{invoice.description}</p>
                <p className="text-xs text-muted-foreground">
                    {invoice.status === 'paid' ? t('Paid {{paid_at}}', { paid_at: formatDate(invoice.paid_at) }) : t('Due {{due_date}}', { due_date: formatDate(invoice.due_date) })}
                </p>
                {invoice.status === 'unpaid' && savedCard && invoice.auto_pay_error && <p className="text-xs text-destructive">{t('{{savedCard}} could not pay this bill: {{auto_pay_error}}', { savedCard, auto_pay_error: invoice.auto_pay_error })}</p>}
            </div>
            <span className="font-semibold tabular-nums">{money(invoice.amount)}</span>
            {invoice.status === 'unpaid' && (
                <div className="flex items-center gap-2">
                    {invoice.can_pay_online && <Button size="sm" disabled={paying} onClick={pay}><ExternalLink />{paying ? t('Opening…') : t('Pay online')}</Button>}
                    <Button asChild size="sm" variant={invoice.has_proof || invoice.can_pay_online ? 'outline' : 'default'} disabled={uploading}>
                        <label className="cursor-pointer">
                            <Upload />{uploading ? t('Uploading…') : invoice.has_proof ? t('Replace slip') : t('Upload slip')}
                            <input type="file" accept="image/*,application/pdf" className="hidden" onChange={(e) => upload(e.target.files?.[0])} />
                        </label>
                    </Button>
                </div>
            )}
            {invoice.has_proof && (
                <a href={route('billing.invoices.proof', invoice.id)} target="_blank" rel="noreferrer" className="text-xs underline underline-offset-4">{t('View slip')}</a>
            )}
        </div>
    );
}
