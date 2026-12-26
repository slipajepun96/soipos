import { useState } from 'react';
import { Capacitor } from '@capacitor/core';
import { Bluetooth, Loader2, Printer, Search } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/Components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/Components/ui/dialog';
import { cn } from '@/lib/utils';
import { findPrinters, openBluetoothSettings, printFile, printerError, setPrinter, usePrinter } from './printer';
import { testPage } from './receipt';
import { t } from '@/lib/i18n';

const isAndroid = Capacitor.getPlatform() === 'android';
const PAPERS = [58, 80];

/** Which Bluetooth printer this device uses, with the dialog to choose it. */
export function PrinterChoice({ className }) {
    const printer = usePrinter();
    const [open, setOpen] = useState(false);

    return (
        <>
            <button type="button" onClick={() => setOpen(true)} className={cn('inline-flex min-w-0 items-center justify-center gap-1.5 text-sm text-muted-foreground hover:text-foreground', className)}>
                <Bluetooth className="h-4 w-4 shrink-0" />
                <span className="truncate underline underline-offset-4">{printer ? t('{{name}} · {{paper}} mm', { name: printer.name, paper: printer.paper }) : t('Set up Bluetooth printer')}</span>
            </button>
            <Dialog open={open} onOpenChange={setOpen}>
                <DialogContent className="flex max-h-[90dvh] flex-col sm:max-w-md">
                    <DialogHeader>
                        <DialogTitle>{t('Bluetooth printer')}</DialogTitle>
                        <DialogDescription>{t('Cash sales then print straight away on this device.')}</DialogDescription>
                    </DialogHeader>
                    <Setup printer={printer} />
                </DialogContent>
            </Dialog>
        </>
    );
}

function Setup({ printer }) {
    const [devices, setDevices] = useState(null);
    const [busy, setBusy] = useState('');
    const [error, setError] = useState('');

    const run = async (what, action) => {
        setBusy(what);
        setError('');
        try { await action(); } catch (e) { setError(printerError(e)); } finally { setBusy(''); }
    };
    const search = () => run('search', async () => setDevices(await findPrinters()));
    const test = () => run('test', async () => {
        await printFile(await testPage(printer), printer);
        toast.success(t('Test sent to the printer'));
    });

    return (
        <div className="min-h-0 space-y-5 overflow-y-auto">
            {printer && (
                <div className="space-y-4 rounded-lg border p-4">
                    <div className="flex items-center gap-3">
                        <Printer className="h-5 w-5 shrink-0" />
                        <p className="min-w-0 flex-1 truncate font-medium">{printer.name}</p>
                        <button type="button" onClick={() => setPrinter(null)} className="text-sm text-muted-foreground underline underline-offset-4">{t('Remove')}</button>
                    </div>
                    <div className="space-y-2" role="group" aria-label={t('Paper width')}>
                        <p className="text-sm text-muted-foreground">{t('Paper width')}</p>
                        <div className="grid grid-cols-2 gap-2">
                            {PAPERS.map((paper) => (
                                <Button key={paper} type="button" variant={printer.paper === paper ? 'default' : 'outline'} aria-pressed={printer.paper === paper} onClick={() => setPrinter({ ...printer, paper })}>{paper} mm</Button>
                            ))}
                        </div>
                    </div>
                    <Button type="button" variant="outline" className="w-full" disabled={Boolean(busy)} onClick={test}>
                        {busy === 'test' ? <Loader2 className="animate-spin" /> : <Printer />}{t('Print a test')}
                    </Button>
                </div>
            )}

            {error && <p className="text-sm text-destructive" role="alert">{error}</p>}

            {devices?.length > 0 && (
                <ul className="divide-y rounded-lg border">
                    {devices.map((d) => (
                        <li key={d.id}>
                            <button type="button" className="flex min-h-11 w-full items-center gap-3 px-4 py-2 text-left text-sm hover:bg-accent" onClick={() => { setPrinter({ id: d.id, name: d.name, paper: printer?.paper ?? 58 }); setDevices(null); }}>
                                {d.printer ? <Printer className="h-4 w-4 shrink-0" /> : <Bluetooth className="h-4 w-4 shrink-0 text-muted-foreground" />}
                                <span className={cn('min-w-0 flex-1 truncate', d.printer && 'font-medium')}>{d.name}</span>
                            </button>
                        </li>
                    ))}
                </ul>
            )}
            {devices?.length === 0 && <p className="text-sm text-muted-foreground">{isAndroid ? t('No paired devices yet. Pair the printer in Bluetooth settings first.') : t('No printer found. Turn it on and hold it near this device. iPhone and iPad need a Bluetooth LE (BLE) printer.')}</p>}

            <div className="grid gap-2">
                <Button type="button" variant={printer ? 'outline' : 'default'} disabled={Boolean(busy)} onClick={search}>
                    {busy === 'search' ? <Loader2 className="animate-spin" /> : <Search />}
                    {busy === 'search' ? t('Searching…') : isAndroid ? t('Show paired printers') : t('Search for printers')}
                </Button>
                {isAndroid && <Button type="button" variant="outline" onClick={openBluetoothSettings}><Bluetooth />{t('Bluetooth settings')}</Button>}
            </div>
        </div>
    );
}
