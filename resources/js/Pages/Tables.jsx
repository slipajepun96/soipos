import { useState } from 'react';
import { router, useForm } from '@inertiajs/react';
import { Eye, Pencil, Plus, Printer, RefreshCw, Trash2 } from 'lucide-react';
import InventoryPage from '@/Components/inventory/InventoryPage';
import SettingsTabs from '@/Components/settings/SettingsTabs';
import { Badge } from '@/Components/ui/badge';
import { Button } from '@/Components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/Components/ui/card';
import { confirmDialog } from '@/Components/ui/confirm-dialog';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/Components/ui/dialog';
import { Input } from '@/Components/ui/input';
import { Label } from '@/Components/ui/label';

const stay = { preserveScroll: true, preserveState: true };
const openPdf = (id) => window.open(route('tables.qr', id ? { table: id } : {}), '_blank', 'noopener');

/** Settings > Tables: restaurant tables and the QR code customers scan on each of them. */
export default function Tables({ tables }) {
    const [renaming, setRenaming] = useState(null);
    const renew = async (t) => {
        if (await confirmDialog({ title: `New QR code for table ${t.name}?`, description: 'The printed code on the table stops working. Print the new one and replace it.', confirmLabel: 'Make a new code' })) router.post(route('tables.code', t.id), {}, stay);
    };
    const remove = async (t) => {
        if (await confirmDialog({ title: `Delete table ${t.name}?`, description: 'Its QR code stops working. Past sales are kept.', confirmLabel: 'Delete' })) router.delete(route('tables.destroy', t.id), stay);
    };

    return (
        <InventoryPage
            title="Settings"
            description="Customers scan the QR code on their table to order and to see their bill. Waiters take orders from Tables on the POS."
            actions={tables.length > 0 && <Button onClick={() => openPdf()}><Printer />Print all QR codes (A5)</Button>}
        >
            <SettingsTabs current="tables" />
            <AddTables empty={tables.length === 0} />
            {tables.length > 0 && (
                <Card>
                    <CardContent className="divide-y p-0">
                        {tables.map((t) => (
                            <div key={t.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3 sm:px-6">
                                <p className="flex min-w-24 flex-1 items-center gap-2 text-lg font-semibold">
                                    {t.name}
                                    {t.busy && <Badge>Open order</Badge>}
                                </p>
                                <div className="flex gap-1">
                                    <Button size="sm" variant="outline" onClick={() => openPdf(t.id)}><Printer />QR code</Button>
                                    <Button size="icon" variant="ghost" className="h-8 w-8" asChild><a href={t.url} target="_blank" rel="noopener" aria-label={`See the order page of table ${t.name}`} title="See what customers see"><Eye /></a></Button>
                                    <Button size="icon" variant="ghost" className="h-8 w-8" onClick={() => setRenaming(t)} aria-label={`Rename table ${t.name}`} title="Rename"><Pencil /></Button>
                                    <Button size="icon" variant="ghost" className="h-8 w-8" onClick={() => renew(t)} aria-label={`New QR code for table ${t.name}`} title="New QR code"><RefreshCw /></Button>
                                    <Button size="icon" variant="ghost" className="h-8 w-8" onClick={() => remove(t)} aria-label={`Delete table ${t.name}`} title="Delete"><Trash2 /></Button>
                                </div>
                            </div>
                        ))}
                    </CardContent>
                </Card>
            )}
            {renaming && <RenameDialog key={renaming.id} table={renaming} onClose={() => setRenaming(null)} />}
        </InventoryPage>
    );
}

function AddTables({ empty }) {
    const many = useForm({ count: empty ? '10' : '1' });
    const one = useForm({ name: '' });

    return (
        <Card>
            <CardHeader className="pb-3"><CardTitle className="text-base">Add tables</CardTitle></CardHeader>
            <CardContent className="grid gap-5 sm:grid-cols-2">
                <form onSubmit={(e) => { e.preventDefault(); many.post(route('tables.store'), stay); }} className="space-y-2">
                    <Label htmlFor="count">How many, with the next numbers</Label>
                    <div className="flex gap-2">
                        <Input id="count" type="number" min="1" max="100" value={many.data.count} onChange={(e) => many.setData('count', e.target.value)} />
                        <Button type="submit" variant={empty ? 'default' : 'outline'} disabled={many.processing || !many.data.count}><Plus />Add</Button>
                    </div>
                    {many.errors.count && <p className="text-sm text-destructive">{many.errors.count}</p>}
                </form>
                <form onSubmit={(e) => { e.preventDefault(); one.post(route('tables.store'), { ...stay, onSuccess: () => one.reset() }); }} className="space-y-2">
                    <Label htmlFor="name">Or one with its own name</Label>
                    <div className="flex gap-2">
                        <Input id="name" maxLength={20} placeholder="A1, Garden 2" value={one.data.name} onChange={(e) => one.setData('name', e.target.value)} />
                        <Button type="submit" variant="outline" disabled={one.processing || !one.data.name.trim()}><Plus />Add</Button>
                    </div>
                    {one.errors.name && <p className="text-sm text-destructive">{one.errors.name}</p>}
                </form>
            </CardContent>
        </Card>
    );
}

function RenameDialog({ table, onClose }) {
    const form = useForm({ name: table.name });

    return (
        <Dialog open onOpenChange={(o) => !o && onClose()}>
            <DialogContent className="sm:max-w-sm">
                <form onSubmit={(e) => { e.preventDefault(); form.put(route('tables.update', table.id), { ...stay, onSuccess: onClose }); }} className="space-y-4">
                    <DialogHeader>
                        <DialogTitle>Rename table {table.name}</DialogTitle>
                        <DialogDescription>The printed QR code keeps working, but shows the old number until you print it again.</DialogDescription>
                    </DialogHeader>
                    <div className="space-y-2">
                        <Label htmlFor="new-name">Table number or name</Label>
                        <Input id="new-name" autoFocus maxLength={20} value={form.data.name} onChange={(e) => form.setData('name', e.target.value)} />
                        {form.errors.name && <p className="text-sm text-destructive">{form.errors.name}</p>}
                    </div>
                    <DialogFooter>
                        <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
                        <Button type="submit" disabled={form.processing}>Save</Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}
