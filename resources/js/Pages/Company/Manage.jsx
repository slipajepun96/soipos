import { useState } from 'react';
import { Link, router, useForm, usePage } from '@inertiajs/react';
import { Check, ExternalLink, FileText, Pencil, Plus, QrCode, Trash2, Upload } from 'lucide-react';
import { confirmDialog } from '@/Components/ui/confirm-dialog';
import InventoryPage from '@/Components/inventory/InventoryPage';
import TaxTab from '@/Components/settings/TaxTab';
import SettingsTabs from '@/Components/settings/SettingsTabs';
import AddOns from '@/Components/billing/AddOns';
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

/** The owner's part of Settings: stores, members and the subscription. */
export default function Manage({ tab, account, subscription, stores, staff, invoices, tax, storeQuote, pricing, payTo }) {
    const money = (v) => `${pricing.currency} ${formatMoney(v)}`;

    return (
        <InventoryPage title="Settings" description={isNativeApp ? `Stores, members and tax of ${account.name}.` : `Stores, members, tax and subscription of ${account.name}.`}>
            <SettingsTabs current={tab} />
            {tab === 'stores' && <StoresTab stores={stores} quote={storeQuote} money={money} />}
            {tab === 'staff' && <StaffTab staff={staff} stores={stores} companyName={account.name} />}
            {tab === 'tax' && <TaxTab tax={tax} />}
            {tab === 'billing' && !isNativeApp && (
                <div className="space-y-4">
                    <SubscriptionCard subscription={subscription} money={money} />
                    <BillingTab company={account} subscription={subscription} invoices={invoices} pricing={pricing} payTo={payTo} money={money} />
                </div>
            )}
        </InventoryPage>
    );
}

function SubscriptionCard({ subscription: s, money }) {
    const line = {
        free: s.plan === 'essential' ? 'Essential plan: free for 1 store. No monthly bills.' : 'Your company is on a free plan. No bills.',
        trial: `Free trial: ${s.days_left} day${s.days_left === 1 ? '' : 's'} left (until ${formatDate(s.trial_ends_at)}).`,
        active: `Paid until ${formatDate(s.paid_until)}.`,
        past_due: 'A bill is overdue. Pay it soon to keep using SoiPOS.',
        expired: 'Your subscription has expired. Your stores are locked until the bill is paid. Your data is kept.',
        suspended: 'Your account is suspended. Contact SoiPOS support.',
    }[s.status];

    return (
        <Card>
            <CardContent className="flex flex-wrap items-center justify-between gap-4 p-5">
                <div className="space-y-1">
                    <div className="flex items-center gap-2"><span className="font-semibold">Subscription</span><SubscriptionBadge status={s.status} /></div>
                    <p className="text-sm text-muted-foreground">{line}</p>
                </div>
                <div className="flex items-center gap-6 text-sm">
                    {s.status !== 'free' && <div><p className="text-muted-foreground">Monthly</p><p className="font-semibold tabular-nums">{money(s.monthly_price)}</p></div>}
                    {s.outstanding > 0 && (
                        <div><p className="text-muted-foreground">To pay</p><p className="font-semibold tabular-nums text-destructive">{money(s.outstanding)}</p></div>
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
                <p className="min-w-0 flex-1 basis-72 text-sm text-muted-foreground">All stores share one product list, categories and suppliers. Stock, sales and settings are kept per store.</p>
                {!isNativeApp && <Button onClick={() => setEditing({})} disabled={!quote.allowed}><Plus />Add store</Button>}
            </div>
            {!quote.allowed && !isNativeApp && (quote.limit_reached
                ? <p className="text-sm text-muted-foreground">Your plan allows {quote.limit} open store{quote.limit === 1 ? '' : 's'}. <Link href={route('company.show', { tab: 'billing' })} className="underline underline-offset-4">See plans</Link></p>
                : <p className="text-sm text-destructive">Pay the outstanding bill before adding stores.</p>)}
            <Card>
                <CardContent className="divide-y p-0">
                    {stores.map((s) => (
                        <div key={s.id} className={`flex flex-wrap items-center gap-3 px-5 py-4 ${s.is_active ? '' : 'opacity-60'}`}>
                            <div className="min-w-0 flex-1">
                                <div className="flex flex-wrap items-center gap-2 font-medium">
                                    {s.name}
                                    <Badge variant="outline" className="font-mono">{s.short_code}</Badge>
                                    {!s.is_active && <Badge variant="outline">Closed</Badge>}
                                </div>
                                <p className="text-xs text-muted-foreground">{s.users_count} staff assigned</p>
                            </div>
                            <Button variant="ghost" size="icon" onClick={() => setEditing(s)} aria-label={`Edit ${s.name}`}><Pencil /></Button>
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
                ? <>Free during your trial. Afterwards your monthly bill goes up by <b>{money(quote.monthly_increase)}</b> (new total {money(quote.new_monthly_price)}).</>
                : <>Your monthly bill goes up by <b>{money(quote.monthly_increase)}</b> (new total {money(quote.new_monthly_price)}).
                    {quote.charge_now > 0 && <> For the rest of this month ({quote.remaining_days} of {quote.period_days} days, until {formatDate(quote.paid_until)}) you are billed <b>{money(quote.charge_now)}</b> now.</>}</>}
        </div>
    );

    return (
        <Dialog open={Boolean(store)} onOpenChange={(open) => !open && onClose()}>
            <DialogContent className="sm:max-w-md">
                <form onSubmit={submit} className="space-y-4">
                    <DialogHeader>
                        <DialogTitle>{isNew ? 'Add a store' : `Edit ${store?.name}`}</DialogTitle>
                        <DialogDescription>{isNew ? 'A new store with its own stock, sales and settings. Products are shared.' : 'Rename the store or close it.'}</DialogDescription>
                    </DialogHeader>
                    <div className="space-y-2">
                        <Label htmlFor="store-name">Store name</Label>
                        <Input id="store-name" value={form.data.name} onChange={(e) => form.setData('name', e.target.value)} placeholder="e.g. Kedai Ali Kuantan" autoFocus />
                        {form.errors.name && <p className="text-sm text-destructive">{form.errors.name}</p>}
                    </div>
                    <div className="space-y-2">
                        <Label htmlFor="store-short">Short code <span className="font-normal text-muted-foreground">(optional)</span></Label>
                        <Input
                            id="store-short"
                            value={form.data.short_code}
                            onChange={(e) => form.setData('short_code', e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6))}
                            placeholder="Made from the name if empty"
                            className="font-mono uppercase"
                        />
                        <p className="text-xs text-muted-foreground">Starts document numbers, e.g. <span className="font-mono">{form.data.short_code || 'KTN'}-SIN{String(new Date().getFullYear()).slice(-2)}0000001</span>.</p>
                        {form.errors.short_code && <p className="text-sm text-destructive">{form.errors.short_code}</p>}
                    </div>
                    {!isNew && (
                        <label className="flex items-start gap-2 rounded-md border p-3 text-sm">
                            <input type="checkbox" className="mt-0.5 rounded border-input" checked={form.data.is_active} onChange={(e) => form.setData('is_active', e.target.checked)} />
                            <span>
                                <span className="font-medium">Store is open</span>
                                <span className="block text-xs text-muted-foreground">Closed stores are not charged from the next bill. Staff cannot use them; data is kept.</span>
                            </span>
                        </label>
                    )}
                    {form.errors.is_active && <p className="text-sm text-destructive">{form.errors.is_active}</p>}
                    {costNote}
                    <DialogFooter>
                        <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
                        <Button type="submit" disabled={form.processing}>{isNew ? 'Add store' : 'Save'}</Button>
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
        if (!(await confirmDialog({ title: `Remove ${u.name}?`, description: `${u.email} will no longer be able to sign in.`, confirmLabel: 'Remove' }))) return;
        router.delete(route('company.staff.destroy', u.id), { preserveScroll: true });
    };

    return (
        <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-sm text-muted-foreground">Members log in with their email and the password you set, and scan their code to open the POS. Sales are recorded under whoever scanned.</p>
                <div className="flex gap-2">
                    <Button variant="outline" onClick={() => setCodesFor(staff.filter((u) => u.is_active).map((u) => u.id))}><QrCode />All codes</Button>
                    <Button onClick={() => setEditing({})}><Plus />Add member</Button>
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
                                    {u.is_account_holder && <Badge variant="outline">Account holder</Badge>}
                                    {!u.is_active && <Badge variant="destructive">Blocked</Badge>}
                                    {u.id === me.id && <Badge variant="outline">You</Badge>}
                                </div>
                                <p className="break-all text-sm text-muted-foreground">{u.email}</p>
                                {u.role !== 'owner' && (
                                    <div className="mt-1.5 flex flex-wrap gap-1">
                                        {u.store_ids.length
                                            ? u.store_ids.map((id) => <Badge key={id} variant="outline" className="font-normal">{storeName[id]}</Badge>)
                                            : <span className="text-xs text-destructive">No store assigned: cannot sign in</span>}
                                    </div>
                                )}
                            </div>
                            <div className="ml-auto flex gap-1">
                                <Button variant="outline" size="sm" onClick={() => setCodesFor([u.id])}><QrCode />Code</Button>
                                <Button variant="ghost" size="icon" onClick={() => setEditing(u)} aria-label={`Edit ${u.name}`}><Pencil /></Button>
                                {u.id !== me.id && !u.is_account_holder && (
                                    <Button variant="ghost" size="icon" onClick={() => remove(u)} aria-label={`Remove ${u.name}`}><Trash2 /></Button>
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
                        <DialogTitle>{isNew ? 'Add member' : `Edit ${user?.name}`}</DialogTitle>
                        <DialogDescription>They log in with this email and password.</DialogDescription>
                    </DialogHeader>
                    <div className="grid gap-4 sm:grid-cols-2">
                        <div className="space-y-2">
                            <Label htmlFor="s-name">Name</Label>
                            <Input id="s-name" value={form.data.name} onChange={(e) => form.setData('name', e.target.value)} autoFocus />
                            {form.errors.name && <p className="text-sm text-destructive">{form.errors.name}</p>}
                        </div>
                        <div className="space-y-2">
                            <Label htmlFor="s-email">Email</Label>
                            <Input id="s-email" type="email" value={form.data.email} onChange={(e) => form.setData('email', e.target.value.toLowerCase())} placeholder="name@gmail.com" />
                            {form.errors.email && <p className="text-sm text-destructive">{form.errors.email}</p>}
                        </div>
                    </div>

                    {!locked && (
                        <div className="space-y-2">
                            <Label htmlFor="s-password">{isNew ? 'Password' : 'New password'}</Label>
                            <Input id="s-password" type="text" autoComplete="new-password" value={form.data.password} onChange={(e) => form.setData('password', e.target.value)} placeholder={isNew ? 'At least 8 characters' : 'Leave empty to keep the current password'} />
                            <p className="text-xs text-muted-foreground">{isNew ? 'Give this to them. Managers and owners can change it on their Profile page.' : 'Set a new one if they forgot theirs.'}</p>
                            {form.errors.password && <p className="text-sm text-destructive">{form.errors.password}</p>}
                        </div>
                    )}

                    {!locked && (
                        <div className="space-y-2">
                            <Label>Role</Label>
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
                            <Label>Stores</Label>
                            <div className="max-h-56 space-y-1 overflow-y-auto rounded-md border p-2">
                                {stores.map((s) => (
                                    <label key={s.id} className="flex items-center gap-2 rounded px-2 py-1.5 text-sm hover:bg-accent">
                                        <input type="checkbox" className="rounded border-input" checked={form.data.store_ids.includes(s.id)} onChange={() => toggleStore(s.id)} />
                                        <span className="flex-1">{s.name}</span>
                                        {!s.is_active && <Badge variant="outline" className="font-normal">Closed</Badge>}
                                    </label>
                                ))}
                            </div>
                            {storeError && <p className="text-sm text-destructive">{storeError}</p>}
                        </div>
                    )}

                    {!isNew && !locked && (
                        <label className="flex items-start gap-2 rounded-md border p-3 text-sm">
                            <input type="checkbox" className="mt-0.5 rounded border-input" checked={form.data.is_active} onChange={(e) => form.setData('is_active', e.target.checked)} />
                            <span><span className="font-medium">Can sign in</span><span className="block text-xs text-muted-foreground">Untick to block this person without removing them.</span></span>
                        </label>
                    )}
                    {locked && !isNew && <p className="rounded-md bg-muted p-3 text-xs text-muted-foreground">Your own role, password and the account holder's access cannot be changed here. Change your password on your Profile page.</p>}

                    <DialogFooter>
                        <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
                        <Button type="submit" disabled={form.processing}>{isNew ? 'Add' : 'Save'}</Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}

/* ----------------------------------------------------------------- billing */

function BillingTab({ company, subscription, invoices, pricing, payTo, money }) {
    const unpaid = invoices.filter((i) => i.status === 'unpaid');
    const hasBank = payTo.bank_name && payTo.bank_account_no;
    const nameForm = useForm({ name: company.name, business_type: company.business_type ?? 'retail' });

    return (
        <div className="grid gap-4 lg:grid-cols-3">
            <div className="space-y-4 lg:col-span-2">
                <PlanPicker subscription={subscription} pricing={pricing} upgradeBill={unpaid.find((i) => i.type === 'renewal')} money={money} />
                <Card>
                    <CardHeader className="pb-2"><CardTitle className="text-base">Add-ons</CardTitle></CardHeader>
                    <CardContent><AddOns currency={pricing.currency} /></CardContent>
                </Card>
                <Card>
                    <CardHeader className="pb-2"><CardTitle className="text-base">Bills</CardTitle></CardHeader>
                    <CardContent className="divide-y p-0">
                        {invoices.length === 0 && <p className="px-6 pb-6 text-sm text-muted-foreground">No bills yet.{subscription.status === 'trial' && ' Your first bill comes before the trial ends.'}</p>}
                        {invoices.map((inv) => <InvoiceRow key={inv.id} invoice={inv} money={money} />)}
                    </CardContent>
                </Card>
            </div>

            <div className="space-y-4">
                {unpaid.length > 0 && (
                    <Card>
                        <CardHeader className="pb-2"><CardTitle className="text-base">How to pay</CardTitle></CardHeader>
                        <CardContent className="space-y-3 text-sm">
                            {hasBank ? (
                                <div className="space-y-1 rounded-md bg-muted p-3">
                                    <p>{payTo.bank_name}</p>
                                    <p className="font-mono text-base font-semibold">{payTo.bank_account_no}</p>
                                    {payTo.bank_account_name && <p>{payTo.bank_account_name}</p>}
                                </div>
                            ) : <p className="text-muted-foreground">Payment details will be sent to you by SoiPOS.</p>}
                            {payTo.payment_note && <p className="whitespace-pre-line text-muted-foreground">{payTo.payment_note}</p>}
                            <p className="text-muted-foreground">Put the bill number as the payment reference, then upload the transfer slip on the bill.</p>
                        </CardContent>
                    </Card>
                )}
                <Card>
                    <CardHeader className="pb-2"><CardTitle className="text-base">Company</CardTitle></CardHeader>
                    <CardContent>
                        <form onSubmit={(e) => { e.preventDefault(); nameForm.put(route('company.update'), { preserveScroll: true, onSuccess: () => nameForm.setDefaults() }); }} className="space-y-3">
                            <Input aria-label="Company name" value={nameForm.data.name} onChange={(e) => nameForm.setData('name', e.target.value)} />
                            <select aria-label="Type of business" className="h-9 w-full rounded-md border border-input bg-transparent px-3 text-sm" value={nameForm.data.business_type} onChange={(e) => nameForm.setData('business_type', e.target.value)}>
                                <option value="retail">Mini market or shop</option>
                                <option value="restaurant">Restaurant or cafe (tables)</option>
                            </select>
                            <Button type="submit" variant="outline" disabled={nameForm.processing || !nameForm.isDirty}>Save</Button>
                        </form>
                        <p className="mt-2 text-xs text-muted-foreground">The name is also on member cards. A restaurant gets tables with QR ordering. The name on receipts is in Store details.</p>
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
            title: 'Change to Business?',
            description: pricing.trial_days > 0
                ? `Your ${pricing.trial_days}-day free trial starts now. Afterwards Business is ${money(pricing.base_price)} a month.`
                : `Business is ${money(pricing.base_price)} a month. If you have no paid days left, you get a bill and Business starts when it is paid.`,
            confirmLabel: 'Change to Business',
        }) : await confirmDialog({
            title: waiting ? 'Cancel the upgrade?' : 'Change to Essential?',
            description: waiting
                ? `Bill ${upgradeBill.number} is cancelled and you stay on Essential.`
                : 'Sales history, tax report, invoices, quotations, pre-orders and events close at once. Your data is kept and opens again if you return to Business.',
            confirmLabel: waiting ? 'Cancel upgrade' : 'Change to Essential',
        });
        if (!sure) return;
        router.put(route('company.plan.update'), { plan }, { preserveScroll: true, onStart: () => setSaving(true), onFinish: () => setSaving(false) });
    };

    return (
        <Card>
            <CardHeader className="pb-2"><CardTitle className="text-base">Plan</CardTitle></CardHeader>
            <CardContent className="space-y-3">
                <div className="grid gap-3 sm:grid-cols-2">
                    {planList(pricing).map((plan) => {
                        const current = plan.key === subscription.plan;
                        return (
                            <div key={plan.key} className={`flex flex-col rounded-lg border p-4 text-sm ${current ? 'border-primary' : ''}`}>
                                <p className="flex items-center justify-between gap-2 font-semibold">{plan.name}{current && <Badge>Current</Badge>}</p>
                                <p className="tabular-nums text-muted-foreground">{plan.price > 0 ? `${money(plan.price)} / month` : plan.key === 'essential' ? 'Free' : 'Price not set yet'}</p>
                                {plan.key === 'business' && pricing.extra_store_price > 0 && <p className="text-xs text-muted-foreground">+ {money(pricing.extra_store_price)} / month for each additional store</p>}
                                <ul className="mb-4 mt-3 space-y-1.5">
                                    {plan.points.map((t) => <li key={t} className="flex gap-2"><Check className="mt-0.5 h-4 w-4 shrink-0 text-primary" />{t}</li>)}
                                </ul>
                                {!current && subscription.status !== 'suspended' && (waiting ? (
                                    <div className="mt-auto space-y-2">
                                        <p className="text-muted-foreground">Pay bill {upgradeBill.number} below to start Business.</p>
                                        <Button variant="outline" className="w-full" disabled={saving} onClick={() => change('essential')}>Cancel upgrade</Button>
                                    </div>
                                ) : (
                                    <Button variant={plan.key === 'business' ? 'default' : 'outline'} className="mt-auto w-full" disabled={saving} onClick={() => change(plan.key)}>Change to {plan.name}</Button>
                                ))}
                            </div>
                        );
                    })}
                </div>
                {errors?.plan && <p className="text-sm text-destructive">{errors.plan}</p>}
                {onBusiness && subscription.status !== 'free' && <p className="text-xs text-muted-foreground">Bills are due on their date. After {pricing.grace_days} days unpaid, your stores are locked until paid.</p>}
            </CardContent>
        </Card>
    );
}

function InvoiceRow({ invoice, money }) {
    const [uploading, setUploading] = useState(false);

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
                    {invoice.status === 'unpaid' && invoice.has_proof && <Badge variant="secondary">Slip sent, being checked</Badge>}
                </div>
                <p className="text-sm text-muted-foreground">{invoice.description}</p>
                <p className="text-xs text-muted-foreground">
                    {invoice.status === 'paid' ? `Paid ${formatDate(invoice.paid_at)}` : `Due ${formatDate(invoice.due_date)}`}
                </p>
            </div>
            <span className="font-semibold tabular-nums">{money(invoice.amount)}</span>
            {invoice.status === 'unpaid' && (
                <div className="flex items-center gap-2">
                    {invoice.pay_url && <Button asChild size="sm"><a href={invoice.pay_url}><ExternalLink />Pay online</a></Button>}
                    <Button asChild size="sm" variant={invoice.has_proof ? 'outline' : 'default'} disabled={uploading}>
                        <label className="cursor-pointer">
                            <Upload />{uploading ? 'Uploading…' : invoice.has_proof ? 'Replace slip' : 'Upload slip'}
                            <input type="file" accept="image/*,application/pdf" className="hidden" onChange={(e) => upload(e.target.files?.[0])} />
                        </label>
                    </Button>
                </div>
            )}
            {invoice.has_proof && (
                <a href={route('billing.invoices.proof', invoice.id)} target="_blank" rel="noreferrer" className="text-xs underline underline-offset-4">View slip</a>
            )}
        </div>
    );
}
