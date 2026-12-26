import { useMemo, useState } from 'react';
import { router, useForm, usePage } from '@inertiajs/react';
import { Pencil, Plus, ShieldCheck, Trash2 } from 'lucide-react';
import { confirmDialog } from '@/Components/ui/confirm-dialog';
import AdminLayout from '@/Layouts/AdminLayout';
import { Badge } from '@/Components/ui/badge';
import { Button } from '@/Components/ui/button';
import { Card, CardContent } from '@/Components/ui/card';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/Components/ui/dialog';
import { Input } from '@/Components/ui/input';
import { Label } from '@/Components/ui/label';
import { ROLES, roleLabel } from '@/lib/roles';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/Components/ui/select';
import { t } from '@/lib/i18n';

const ALL = 'all';

export default function Users({ users, companies, stores }) {
    const me = usePage().props.auth.user;
    const [editing, setEditing] = useState(null);
    const [companyFilter, setCompanyFilter] = useState(() => {
        const id = new URLSearchParams(window.location.search).get('company');
        return companies.some((c) => c.id === id) ? id : ALL;
    });

    const shown = useMemo(
        () => (companyFilter === ALL ? users : users.filter((u) => u.company_id === companyFilter)),
        [users, companyFilter],
    );

    const remove = async (user) => {
        if (!(await confirmDialog({ title: t('Remove {{name}}?', { name: user.name }), description: t('{{email}} will no longer be able to sign in.', { email: user.email }), confirmLabel: t('Remove') }))) return;
        router.delete(route('admin.users.destroy', user.id), { preserveScroll: true });
    };

    return (
        <AdminLayout title={t('Users')} actions={<Button onClick={() => setEditing({})}><Plus />{t('Add user')}</Button>}>
            <div className="flex flex-wrap items-center gap-3">
                <Select value={companyFilter} onValueChange={setCompanyFilter}>
                    <SelectTrigger className="w-64"><SelectValue /></SelectTrigger>
                    <SelectContent>
                        <SelectItem value={ALL}>{t('All companies')}</SelectItem>
                        {companies.map((c) => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}
                    </SelectContent>
                </Select>
                <span className="text-sm text-muted-foreground">{t('{{count}} users', { count: shown.length })}</span>
            </div>

            <Card>
                <CardContent className="divide-y p-0">
                    {shown.length === 0 && <p className="p-8 text-center text-sm text-muted-foreground">{t('No users.')}</p>}
                    {shown.map((u) => (
                        <div key={u.id} className="flex flex-wrap items-center gap-3 px-5 py-4">
                            {u.avatar
                                ? <img src={u.avatar} alt="" className="h-9 w-9 shrink-0 rounded-full" referrerPolicy="no-referrer" />
                                : <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-muted text-sm font-semibold">{u.name.charAt(0).toUpperCase()}</span>}
                            <div className="min-w-0 flex-1">
                                <p className="flex flex-wrap items-center gap-2 font-medium">
                                    {u.name}
                                    {u.is_master_admin && <Badge variant="secondary" className="gap-1"><ShieldCheck className="h-3 w-3" />{t('Master admin')}</Badge>}
                                    {u.company_id && <Badge variant={u.role === 'owner' ? 'default' : 'outline'}>{roleLabel(u.role)} · {u.company_name}</Badge>}
                                    {!u.is_active && <Badge variant="destructive">{t('Blocked')}</Badge>}
                                    {u.id === me.id && <Badge variant="outline">{t('You')}</Badge>}
                                </p>
                                <p className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
                                    {u.email}
                                    {u.is_master_admin && <span className="text-xs">{u.google_linked ? t('· signed in with Google') : t('· has not signed in yet')}</span>}
                                </p>
                                <div className="mt-1.5 flex flex-wrap gap-1">
                                    {u.role === 'owner' && u.company_id
                                        ? <span className="text-xs text-muted-foreground">{t('All stores of the company')}</span>
                                        : u.store_names.length
                                            ? u.store_names.map((n) => <Badge key={n} variant="outline" className="font-normal">{n}</Badge>)
                                            : u.is_master_admin
                                                ? <span className="text-xs text-muted-foreground">{t('Admin area only')}</span>
                                                : <span className="text-xs text-destructive">{t('No store assigned: cannot log in to the POS')}</span>}
                                </div>
                            </div>
                            <div className="flex gap-1">
                                <Button variant="ghost" size="icon" onClick={() => setEditing(u)} aria-label={t('Edit {{name}}', { name: u.name })}><Pencil /></Button>
                                {u.id !== me.id && (
                                    <Button variant="ghost" size="icon" onClick={() => remove(u)} aria-label={t('Delete {{name}}', { name: u.name })}><Trash2 /></Button>
                                )}
                            </div>
                        </div>
                    ))}
                </CardContent>
            </Card>

            <UserDialog user={editing} companies={companies} stores={stores} isSelf={editing?.id === me.id} defaultCompany={companyFilter === ALL ? '' : companyFilter} onClose={() => setEditing(null)} />
        </AdminLayout>
    );
}

function UserDialog({ user, companies, stores: allStores, isSelf, defaultCompany, onClose }) {
    const isNew = user && !user.id;
    const form = useForm({ name: '', email: '', password: '', company_id: '', role: 'cashier', store_ids: [], is_master_admin: false, is_active: true });
    const stores = allStores.filter((s) => s.company_id === form.data.company_id);

    const [loadedFor, setLoadedFor] = useState(null);
    if (user && loadedFor !== user) {
        setLoadedFor(user);
        form.setData({
            name: user.name ?? '',
            email: user.email ?? '',
            password: '',
            company_id: user.company_id ?? defaultCompany ?? '',
            role: user.role ?? 'cashier',
            store_ids: user.store_ids ?? [],
            is_master_admin: user.is_master_admin ?? false,
            is_active: user.is_active ?? true,
        });
        form.clearErrors();
    }

    const toggleStore = (id) => form.setData('store_ids', form.data.store_ids.includes(id)
        ? form.data.store_ids.filter((x) => x !== id)
        : [...form.data.store_ids, id]);

    const submit = (e) => {
        e.preventDefault();
        const options = { preserveScroll: true, onSuccess: () => { onClose(); form.reset(); } };
        isNew ? form.post(route('admin.users.store'), options) : form.put(route('admin.users.update', user.id), options);
    };

    const storeError = form.errors.store_ids || Object.entries(form.errors).find(([k]) => k.startsWith('store_ids.'))?.[1];

    return (
        <Dialog open={Boolean(user)} onOpenChange={(open) => !open && onClose()}>
            <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-lg">
                <form onSubmit={submit} className="space-y-4">
                    <DialogHeader>
                        <DialogTitle>{isNew ? t('Add user') : t('Edit {{name}}', { name: user?.name })}</DialogTitle>
                        <DialogDescription>{t('Company users log in with email and password. Master admins sign in with Google at the admin login.')}</DialogDescription>
                    </DialogHeader>

                    <div className="grid gap-4 sm:grid-cols-2">
                        <div className="space-y-2">
                            <Label htmlFor="u-name">{t('Name')}</Label>
                            <Input id="u-name" value={form.data.name} onChange={(e) => form.setData('name', e.target.value)} autoFocus />
                            {form.errors.name && <p className="text-sm text-destructive">{form.errors.name}</p>}
                        </div>
                        <div className="space-y-2">
                            <Label htmlFor="u-email">{t('Email')}</Label>
                            <Input id="u-email" type="email" value={form.data.email} onChange={(e) => form.setData('email', e.target.value.toLowerCase())} placeholder="name@gmail.com" />
                            {form.errors.email && <p className="text-sm text-destructive">{form.errors.email}</p>}
                        </div>
                    </div>

                    <div className="grid gap-4 sm:grid-cols-2">
                        <div className="space-y-2">
                            <Label htmlFor="u-company">{t('Company')}</Label>
                            <select
                                id="u-company"
                                className="h-9 w-full rounded-md border border-input bg-transparent px-3 text-sm"
                                value={form.data.company_id}
                                onChange={(e) => form.setData((d) => ({ ...d, company_id: e.target.value, store_ids: [] }))}
                            >
                                <option value="">{t('None (admin only)')}</option>
                                {companies.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                            </select>
                            {form.errors.company_id && <p className="text-sm text-destructive">{form.errors.company_id}</p>}
                        </div>
                        {form.data.company_id && (
                            <div className="space-y-2">
                                <Label htmlFor="u-role">{t('Role')}</Label>
                                <select id="u-role" className="h-9 w-full rounded-md border border-input bg-transparent px-3 text-sm" value={form.data.role} onChange={(e) => form.setData('role', e.target.value)}>
                                    {ROLES.map((r) => <option key={r.value} value={r.value}>{r.label} ({r.hint})</option>)}
                                </select>
                            </div>
                        )}
                    </div>

                    {form.data.company_id && (
                        <div className="space-y-2">
                            <Label htmlFor="u-password">{isNew ? t('Password') : t('New password')}</Label>
                            <Input id="u-password" type="text" autoComplete="new-password" value={form.data.password} onChange={(e) => form.setData('password', e.target.value)} placeholder={isNew ? t('At least 8 characters') : t('Leave empty to keep the current password')} />
                            {form.errors.password && <p className="text-sm text-destructive">{form.errors.password}</p>}
                        </div>
                    )}

                    {form.data.company_id && form.data.role !== 'owner' && (
                    <div className="space-y-2">
                        <Label>{t('Stores this user can log in to')}</Label>
                        <div className="max-h-56 space-y-1 overflow-y-auto rounded-md border p-2">
                            {stores.length === 0 && <p className="p-2 text-sm text-muted-foreground">{t('This company has no stores.')}</p>}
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

                    {isSelf ? (
                        <p className="rounded-md bg-muted p-3 text-xs text-muted-foreground">{t('You cannot remove your own master admin access or block yourself.')}</p>
                    ) : (
                        <div className="space-y-2">
                            <label className="flex items-start gap-2 rounded-md border p-3 text-sm">
                                <input type="checkbox" className="mt-0.5 rounded border-input" checked={form.data.is_master_admin} onChange={(e) => form.setData('is_master_admin', e.target.checked)} />
                                <span><span className="font-medium">{t('Master admin')}</span><span className="block text-xs text-muted-foreground">{t('Manages every company, pricing and users from the admin login.')}</span></span>
                            </label>
                            {!isNew && (
                                <label className="flex items-start gap-2 rounded-md border p-3 text-sm">
                                    <input type="checkbox" className="mt-0.5 rounded border-input" checked={form.data.is_active} onChange={(e) => form.setData('is_active', e.target.checked)} />
                                    <span><span className="font-medium">{t('Approved')}</span><span className="block text-xs text-muted-foreground">{t('Untick to block this Google account from signing in anywhere.')}</span></span>
                                </label>
                            )}
                        </div>
                    )}

                    <DialogFooter>
                        <Button type="button" variant="outline" onClick={onClose}>{t('Cancel')}</Button>
                        <Button type="submit" disabled={form.processing}>{isNew ? t('Add') : t('Save')}</Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}
