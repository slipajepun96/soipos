import { useState } from 'react';
import { Link, router, useForm } from '@inertiajs/react';
import { ArrowLeft, Ban, CheckCircle2, LogIn, Pencil, Plus, Receipt, Store as StoreIcon } from 'lucide-react';
import { confirmDialog } from '@/Components/ui/confirm-dialog';
import AdminLayout from '@/Layouts/AdminLayout';
import { InvoiceBadge, SubscriptionBadge } from '@/Components/billing/SubscriptionBadge';
import { roleLabel } from '@/lib/roles';
import { Badge } from '@/Components/ui/badge';
import { Button } from '@/Components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/Components/ui/card';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/Components/ui/dialog';
import { Input } from '@/Components/ui/input';
import { Label } from '@/Components/ui/label';
import { Textarea } from '@/Components/ui/textarea';
import { formatDate, formatMoney, today } from '@/lib/format';

/** Master admin: one company's subscription, bills, stores and users. */
export default function Company({ company, subscription, monthlyLines, stores, users, productsCount, invoices, chip, currency }) {
    const money = (v) => `${currency} ${formatMoney(v)}`;
    const [paying, setPaying] = useState(null);
    const [newBill, setNewBill] = useState(false);
    const [editingStore, setEditingStore] = useState(null);

    return (
        <AdminLayout
            title={company.name}
            actions={<Button variant="outline" asChild><Link href={route('admin.dashboard')}><ArrowLeft />All companies</Link></Button>}
        >
            <div className="flex flex-wrap items-center gap-3 text-sm text-muted-foreground">
                <Badge variant="outline">{company.plan === 'business' ? 'Business' : 'Essential'}</Badge>
                <SubscriptionBadge status={subscription.status} />
                <span>Since {formatDate(company.created_at)}</span>
                <span>· {company.owner ? `${company.owner.name} (${company.owner.email})` : 'No owner'}</span>
                <span>· {productsCount} products</span>
            </div>

            <div className="grid gap-4 lg:grid-cols-3">
                <div className="space-y-4 lg:col-span-2">
                    <Card>
                        <CardHeader className="flex-row flex-wrap items-center justify-between gap-2 space-y-0 pb-2">
                            <CardTitle className="text-base">Bills</CardTitle>
                            <div className="flex gap-2">
                                <Button size="sm" variant="outline" onClick={() => router.post(route('admin.companies.renew', company.id), {}, { preserveScroll: true })}>
                                    <Receipt />Issue next month
                                </Button>
                                <Button size="sm" onClick={() => setNewBill(true)}><Plus />New bill</Button>
                            </div>
                        </CardHeader>
                        <CardContent className="divide-y p-0">
                            {invoices.length === 0 && <p className="px-6 pb-6 text-sm text-muted-foreground">No bills yet.</p>}
                            {invoices.map((inv) => (
                                <div key={inv.id} className="flex flex-wrap items-center gap-3 px-6 py-3">
                                    <div className="min-w-0 flex-1">
                                        <p className="flex flex-wrap items-center gap-2 text-sm font-medium">
                                            <span className="font-mono">{inv.number}</span>
                                            <InvoiceBadge invoice={inv} />
                                            {inv.has_proof && (
                                                <a href={route('billing.invoices.proof', inv.id)} target="_blank" rel="noreferrer" className="text-xs font-normal underline underline-offset-4">View slip</a>
                                            )}
                                        </p>
                                        <p className="text-sm text-muted-foreground">{inv.description}</p>
                                        <p className="text-xs text-muted-foreground">
                                            {inv.status === 'paid'
                                                ? `Paid ${formatDate(inv.paid_at)}${inv.payment_reference ? ` · ${inv.payment_reference}` : ''}`
                                                : `Due ${formatDate(inv.due_date)}`}
                                        </p>
                                    </div>
                                    <span className="font-semibold tabular-nums">{money(inv.amount)}</span>
                                    {inv.status === 'unpaid' && (
                                        <div className="flex gap-1">
                                            <Button size="sm" onClick={() => setPaying(inv)}><CheckCircle2 />Mark paid</Button>
                                            <Button
                                                size="sm"
                                                variant="ghost"
                                                onClick={async () => {
                                                    if (await confirmDialog({ title: `Void ${inv.number}?`, description: 'The company will no longer owe it.', confirmLabel: 'Void bill' })) {
                                                        router.post(route('admin.invoices.void', inv.id), {}, { preserveScroll: true });
                                                    }
                                                }}
                                                aria-label={`Void ${inv.number}`}
                                            >
                                                <Ban />
                                            </Button>
                                        </div>
                                    )}
                                </div>
                            ))}
                        </CardContent>
                    </Card>

                    <Card>
                        <CardHeader className="flex-row items-center justify-between space-y-0 pb-2">
                            <CardTitle className="text-base">Stores</CardTitle>
                            <Button size="sm" variant="outline" onClick={() => setEditingStore({})}><Plus />Add store</Button>
                        </CardHeader>
                        <CardContent className="divide-y p-0">
                            {stores.map((s) => (
                                <div key={s.id} className={`flex flex-wrap items-center gap-3 px-6 py-3 ${s.is_active ? '' : 'opacity-60'}`}>
                                    <StoreIcon className="h-4 w-4 shrink-0 text-muted-foreground" />
                                    <div className="min-w-0 flex-1">
                                        <p className="flex flex-wrap items-center gap-2 text-sm font-medium">
                                            {s.name}
                                            <Badge variant="outline" className="font-mono">{s.short_code}</Badge>
                                            {!s.is_active && <Badge variant="outline">Closed</Badge>}
                                        </p>
                                        <p className="text-xs text-muted-foreground">{s.users_count} staff · {s.sales_count} sales · {money(s.revenue)}</p>
                                    </div>
                                    <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => setEditingStore(s)} aria-label={`Edit ${s.name}`}><Pencil /></Button>
                                    {s.is_active && (
                                        <Button asChild size="sm" variant="outline">
                                            <Link href={route('admin.stores.enter', s.id)} method="post" as="button"><LogIn />Open</Link>
                                        </Button>
                                    )}
                                </div>
                            ))}
                        </CardContent>
                    </Card>

                    <Card>
                        <CardHeader className="flex-row items-center justify-between space-y-0 pb-2">
                            <CardTitle className="text-base">Users</CardTitle>
                            <Link href={route('admin.users.index', { company: company.id })} className="text-sm underline-offset-4 hover:underline">Manage</Link>
                        </CardHeader>
                        <CardContent className="divide-y p-0">
                            {users.map((u) => (
                                <div key={u.id} className="flex flex-wrap items-center gap-2 px-6 py-2.5 text-sm">
                                    <span className="font-medium">{u.name}</span>
                                    <span className="text-muted-foreground">{u.email}</span>
                                    <Badge variant={u.role === 'owner' ? 'default' : 'secondary'}>{roleLabel(u.role)}</Badge>
                                    {!u.is_active && <Badge variant="destructive">Blocked</Badge>}
                                </div>
                            ))}
                        </CardContent>
                    </Card>
                </div>

                <div className="space-y-4">
                    <Card>
                        <CardHeader className="pb-2"><CardTitle className="text-base">Monthly bill</CardTitle></CardHeader>
                        <CardContent className="space-y-1 text-sm">
                            {subscription.status === 'free' ? <p className="text-muted-foreground">Free: no bills are issued.</p> : (
                                <>
                                    {monthlyLines.map((l) => (
                                        <p key={l.label} className="flex justify-between gap-2"><span className="text-muted-foreground">{l.label}{l.quantity > 1 ? ` × ${l.quantity}` : ''}</span><span className="tabular-nums">{money(l.amount)}</span></p>
                                    ))}
                                    <p className="flex justify-between border-t pt-1 font-semibold"><span>Total</span><span className="tabular-nums">{money(subscription.monthly_price)}</span></p>
                                </>
                            )}
                            {subscription.outstanding > 0 && <p className="pt-2 text-destructive">Unpaid: {money(subscription.outstanding)}</p>}
                        </CardContent>
                    </Card>
                    <SubscriptionForm company={company} users={users} />
                    <ChipForm companyId={company.id} chip={chip} money={money} />
                </div>
            </div>

            <MarkPaidDialog invoice={paying} money={money} onClose={() => setPaying(null)} />
            <NewBillDialog open={newBill} companyId={company.id} onClose={() => setNewBill(false)} />
            <StoreDialog store={editingStore} companyId={company.id} onClose={() => setEditingStore(null)} />
        </AdminLayout>
    );
}

function SubscriptionForm({ company, users }) {
    const form = useForm({
        name: company.name,
        plan: company.plan,
        is_free: company.is_free,
        is_suspended: company.is_suspended,
        suspended_reason: company.suspended_reason ?? '',
        trial_ends_at: company.trial_ends_at ?? '',
        paid_until: company.paid_until ?? '',
        owner_id: company.owner_id ?? '',
        admin_notes: company.admin_notes ?? '',
    });
    const submit = (e) => { e.preventDefault(); form.put(route('admin.companies.update', company.id), { preserveScroll: true }); };

    return (
        <Card>
            <CardHeader className="pb-2"><CardTitle className="text-base">Subscription settings</CardTitle></CardHeader>
            <CardContent>
                <form onSubmit={submit} className="space-y-4">
                    <div className="space-y-2">
                        <Label htmlFor="c-name">Company name</Label>
                        <Input id="c-name" value={form.data.name} onChange={(e) => form.setData('name', e.target.value)} />
                    </div>
                    <div className="space-y-2">
                        <Label htmlFor="c-plan">Plan</Label>
                        <select id="c-plan" className="h-9 w-full rounded-md border border-input bg-transparent px-3 text-sm" value={form.data.plan} onChange={(e) => form.setData('plan', e.target.value)}>
                            <option value="essential">Essential (free)</option>
                            <option value="business">Business</option>
                        </select>
                    </div>
                    <label className="flex items-start gap-2 rounded-md border p-3 text-sm">
                        <input type="checkbox" className="mt-0.5 rounded border-input" checked={form.data.is_free} onChange={(e) => form.setData('is_free', e.target.checked)} />
                        <span><span className="font-medium">Free subscription</span><span className="block text-xs text-muted-foreground">No bills, never locked, stores added free.</span></span>
                    </label>
                    <label className="flex items-start gap-2 rounded-md border p-3 text-sm">
                        <input type="checkbox" className="mt-0.5 rounded border-input" checked={form.data.is_suspended} onChange={(e) => form.setData('is_suspended', e.target.checked)} />
                        <span><span className="font-medium">Suspended</span><span className="block text-xs text-muted-foreground">Locks the company even if paid.</span></span>
                    </label>
                    {form.data.is_suspended && (
                        <Input value={form.data.suspended_reason} onChange={(e) => form.setData('suspended_reason', e.target.value)} placeholder="Reason shown to the company (optional)" />
                    )}
                    <div className="grid grid-cols-2 gap-3">
                        <div className="space-y-2">
                            <Label htmlFor="c-trial">Trial ends</Label>
                            <Input id="c-trial" type="date" value={form.data.trial_ends_at} onChange={(e) => form.setData('trial_ends_at', e.target.value)} />
                        </div>
                        <div className="space-y-2">
                            <Label htmlFor="c-paid">Paid until</Label>
                            <Input id="c-paid" type="date" value={form.data.paid_until} onChange={(e) => form.setData('paid_until', e.target.value)} />
                        </div>
                    </div>
                    <div className="space-y-2">
                        <Label htmlFor="c-owner">Account holder</Label>
                        <select id="c-owner" className="h-9 w-full rounded-md border border-input bg-transparent px-3 text-sm" value={form.data.owner_id} onChange={(e) => form.setData('owner_id', e.target.value)}>
                            <option value="">None</option>
                            {users.map((u) => <option key={u.id} value={u.id}>{u.name} ({u.email})</option>)}
                        </select>
                    </div>
                    <div className="space-y-2">
                        <Label htmlFor="c-notes">Notes (only you see these)</Label>
                        <Textarea id="c-notes" rows={3} value={form.data.admin_notes} onChange={(e) => form.setData('admin_notes', e.target.value)} />
                    </div>
                    {Object.values(form.errors).length > 0 && <p className="text-sm text-destructive">{Object.values(form.errors)[0]}</p>}
                    <Button type="submit" className="w-full" disabled={form.processing}>Save</Button>
                </form>
            </CardContent>
        </Card>
    );
}

/** The merchant's own CHIP account: a DuitNow QR with the exact amount at the POS, confirmed by CHIP. */
function ChipForm({ companyId, chip, money }) {
    const form = useForm({ enabled: chip.enabled, brand_id: chip.brand_id, secret_key: '' });
    const submit = (e) => {
        e.preventDefault();
        form.put(route('admin.companies.chip', companyId), { preserveScroll: true, onSuccess: () => form.setData('secret_key', '') });
    };
    const state = (p) => (p.status === 'paid' && !p.sale_id ? 'paid, sale not saved' : p.status);

    return (
        <Card>
            <CardHeader className="flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-base">DuitNow QR by CHIP</CardTitle>
                <Badge variant={chip.enabled ? 'default' : 'outline'}>{chip.enabled ? 'On' : 'Off'}</Badge>
            </CardHeader>
            <CardContent className="space-y-4">
                <p className="text-xs text-muted-foreground">
                    The POS shows a QR for the exact amount and completes the sale when CHIP confirms it. Money goes to the merchant&apos;s own CHIP account.
                </p>
                <form onSubmit={submit} className="space-y-4">
                    <label className="flex items-center gap-2 rounded-md border p-3 text-sm font-medium">
                        <input type="checkbox" className="rounded border-input" checked={form.data.enabled} onChange={(e) => form.setData('enabled', e.target.checked)} />
                        Take CHIP payments at the POS
                    </label>
                    {form.data.enabled && (
                        <>
                            <div className="space-y-2">
                                <Label htmlFor="chip-brand">Brand ID</Label>
                                <Input id="chip-brand" className="font-mono text-xs" autoComplete="off" value={form.data.brand_id} onChange={(e) => form.setData('brand_id', e.target.value.trim())} />
                                {form.errors.brand_id && <p className="text-sm text-destructive">{form.errors.brand_id}</p>}
                            </div>
                            <div className="space-y-2">
                                <Label htmlFor="chip-key">Secret key</Label>
                                <Input id="chip-key" type="password" autoComplete="new-password" value={form.data.secret_key} onChange={(e) => form.setData('secret_key', e.target.value)} placeholder={chip.has_key ? 'Saved. Leave empty to keep it' : ''} />
                                {form.errors.secret_key && <p className="text-sm text-destructive">{form.errors.secret_key}</p>}
                                <p className="text-xs text-muted-foreground">Both are in the merchant&apos;s CHIP portal, under Developers. A test key takes no real money.</p>
                            </div>
                        </>
                    )}
                    <Button type="submit" className="w-full" disabled={form.processing}>{form.data.enabled ? 'Check with CHIP and save' : 'Save'}</Button>
                </form>
                {chip.payments.length > 0 && (
                    <div className="space-y-1 border-t pt-3 text-xs">
                        <p className="font-medium">Last payments</p>
                        {chip.payments.map((p) => (
                            <div key={p.id}>
                                <p className="flex justify-between gap-2">
                                    <span className="text-muted-foreground">{formatDate(p.created_at)} · {state(p)}{p.is_test ? ' (test)' : ''}</span>
                                    <span className="tabular-nums">{money(p.amount)}</span>
                                </p>
                                {p.error && <p className="text-destructive">{p.error}</p>}
                            </div>
                        ))}
                    </div>
                )}
            </CardContent>
        </Card>
    );
}

function MarkPaidDialog({ invoice, money, onClose }) {
    const form = useForm({ payment_reference: '', paid_at: today() });
    const submit = (e) => {
        e.preventDefault();
        form.post(route('admin.invoices.paid', invoice.id), { preserveScroll: true, onSuccess: () => { form.reset(); onClose(); } });
    };

    return (
        <Dialog open={Boolean(invoice)} onOpenChange={(open) => !open && onClose()}>
            <DialogContent className="sm:max-w-md">
                <form onSubmit={submit} className="space-y-4">
                    <DialogHeader>
                        <DialogTitle>Mark {invoice?.number} paid</DialogTitle>
                        <DialogDescription>{invoice?.description} · {invoice && money(invoice.amount)}</DialogDescription>
                    </DialogHeader>
                    {invoice?.has_proof && (
                        <a href={route('billing.invoices.proof', invoice.id)} target="_blank" rel="noreferrer" className="text-sm underline underline-offset-4">Open the customer's transfer slip</a>
                    )}
                    <div className="space-y-2">
                        <Label htmlFor="p-ref">Payment reference</Label>
                        <Input id="p-ref" value={form.data.payment_reference} onChange={(e) => form.setData('payment_reference', e.target.value)} placeholder="e.g. Maybank transfer 1234" autoFocus />
                    </div>
                    <div className="space-y-2">
                        <Label htmlFor="p-date">Paid on</Label>
                        <Input id="p-date" type="date" value={form.data.paid_at} onChange={(e) => form.setData('paid_at', e.target.value)} />
                    </div>
                    {form.errors.invoice && <p className="text-sm text-destructive">{form.errors.invoice}</p>}
                    <DialogFooter>
                        <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
                        <Button type="submit" disabled={form.processing}>Mark paid</Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}

function NewBillDialog({ open, companyId, onClose }) {
    const form = useForm({ description: '', amount: '', due_date: today() });
    const submit = (e) => {
        e.preventDefault();
        form.post(route('admin.companies.invoices.store', companyId), { preserveScroll: true, onSuccess: () => { form.reset(); onClose(); } });
    };

    return (
        <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
            <DialogContent className="sm:max-w-md">
                <form onSubmit={submit} className="space-y-4">
                    <DialogHeader>
                        <DialogTitle>New bill</DialogTitle>
                        <DialogDescription>A one-off charge, e.g. setup or training. It does not change the paid-until date.</DialogDescription>
                    </DialogHeader>
                    <div className="space-y-2">
                        <Label htmlFor="b-desc">Description</Label>
                        <Input id="b-desc" value={form.data.description} onChange={(e) => form.setData('description', e.target.value)} autoFocus />
                        {form.errors.description && <p className="text-sm text-destructive">{form.errors.description}</p>}
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                        <div className="space-y-2">
                            <Label htmlFor="b-amount">Amount</Label>
                            <Input id="b-amount" type="number" step="0.01" min="0" value={form.data.amount} onChange={(e) => form.setData('amount', e.target.value)} />
                            {form.errors.amount && <p className="text-sm text-destructive">{form.errors.amount}</p>}
                        </div>
                        <div className="space-y-2">
                            <Label htmlFor="b-due">Due</Label>
                            <Input id="b-due" type="date" value={form.data.due_date} onChange={(e) => form.setData('due_date', e.target.value)} />
                        </div>
                    </div>
                    <DialogFooter>
                        <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
                        <Button type="submit" disabled={form.processing}>Issue bill</Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}

function StoreDialog({ store, companyId, onClose }) {
    const isNew = store && !store.id;
    const form = useForm({ name: '', code: '', short_code: '', is_active: true });
    const [loadedFor, setLoadedFor] = useState(null);
    if (store && loadedFor !== store) {
        setLoadedFor(store);
        form.setData({ name: store.name ?? '', code: store.code ?? '', short_code: store.short_code ?? '', is_active: store.is_active ?? true });
        form.clearErrors();
    }
    const submit = (e) => {
        e.preventDefault();
        const options = { preserveScroll: true, onSuccess: () => onClose() };
        isNew ? form.post(route('admin.companies.stores.store', companyId), options) : form.put(route('admin.stores.update', store.id), options);
    };

    return (
        <Dialog open={Boolean(store)} onOpenChange={(open) => !open && onClose()}>
            <DialogContent className="sm:max-w-md">
                <form onSubmit={submit} className="space-y-4">
                    <DialogHeader>
                        <DialogTitle>{isNew ? 'Add store' : `Edit ${store?.name}`}</DialogTitle>
                        <DialogDescription>{isNew ? 'Added by you: not charged for this month, included in the next bill.' : 'Closing or reopening here is not charged pro rata.'}</DialogDescription>
                    </DialogHeader>
                    <div className="space-y-2">
                        <Label htmlFor="st-name">Store name</Label>
                        <Input id="st-name" value={form.data.name} onChange={(e) => form.setData('name', e.target.value)} autoFocus />
                        {form.errors.name && <p className="text-sm text-destructive">{form.errors.name}</p>}
                    </div>
                    <div className="space-y-2">
                        <Label htmlFor="st-short">Short code {isNew && <span className="font-normal text-muted-foreground">(optional)</span>}</Label>
                        <Input id="st-short" value={form.data.short_code} onChange={(e) => form.setData('short_code', e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6))} className="font-mono uppercase" />
                        {form.errors.short_code && <p className="text-sm text-destructive">{form.errors.short_code}</p>}
                    </div>
                    {!isNew && (
                        <>
                            <div className="space-y-2">
                                <Label htmlFor="st-code">Link code</Label>
                                <Input id="st-code" value={form.data.code} onChange={(e) => form.setData('code', e.target.value.toLowerCase())} className="font-mono" />
                                {form.errors.code && <p className="text-sm text-destructive">{form.errors.code}</p>}
                            </div>
                            <label className="flex items-center gap-2 rounded-md border p-3 text-sm">
                                <input type="checkbox" className="rounded border-input" checked={form.data.is_active} onChange={(e) => form.setData('is_active', e.target.checked)} />
                                <span className="font-medium">Store is open</span>
                            </label>
                        </>
                    )}
                    <DialogFooter>
                        <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
                        <Button type="submit" disabled={form.processing}>{isNew ? 'Add store' : 'Save'}</Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}
