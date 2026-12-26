import { useEffect, useState } from 'react';
import { router } from '@inertiajs/react';
import { Loader2, Printer, RefreshCw } from 'lucide-react';
import { toast } from 'sonner';
import { confirmDialog } from '@/Components/ui/confirm-dialog';
import { Button } from '@/Components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/Components/ui/dialog';
import { accessCards, printCards } from '@/lib/accessCard';
import { t } from '@/lib/i18n';

/** Code cards of one or more members: preview and print; one member's code can be replaced. */
export default function AccessCodeDialog({ members, companyName, onClose }) {
    const [cards, setCards] = useState(null);
    const [busy, setBusy] = useState(false);
    const one = members?.length === 1 ? members[0] : null;
    const codes = members?.map((m) => `${m.access_code}${m.name}${m.role}`).join('|');

    useEffect(() => {
        if (!members) return undefined;
        let current = true;
        setCards(null);
        accessCards(members, companyName).then((c) => current && setCards(c))
            .catch(() => current && toast.error(t('Could not make the codes'), { description: t('Refresh the page and try again.') }));
        return () => { current = false; };
    }, [codes, companyName]);

    if (!members) return null;

    const print = () => { if (!printCards(cards)) toast.error(t('Printing was blocked'), { description: t('Allow pop-ups for this site, then try again.') }); };
    const renew = async () => {
        if (!(await confirmDialog({ title: t('Make a new code for {{name}}?', { name: one.name }), description: t('Their old card stops working at once.'), confirmLabel: t('Make new code') }))) return;
        router.post(route('company.staff.code', one.id), {}, {
            preserveScroll: true, preserveState: true, onStart: () => setBusy(true), onFinish: () => setBusy(false),
        });
    };

    return (
        <Dialog open onOpenChange={(open) => !open && onClose()}>
            <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-lg">
                <DialogHeader>
                    <DialogTitle>{one ? t("{{name}}'s code", { name: one.name }) : t('Codes for all members')}</DialogTitle>
                    <DialogDescription>
                        {!one || one.role !== 'cashier' ? t('It opens the POS, and approves voids for managers and owners. Keep it private, like a key.') : t('It opens the POS. Keep it private, like a key.')}
                    </DialogDescription>
                </DialogHeader>
                {cards ? (
                    <div className="flex flex-col items-center gap-3 overflow-x-auto" dangerouslySetInnerHTML={{ __html: cards.join('') }} />
                ) : <Loader2 className="mx-auto my-12 h-5 w-5 animate-spin text-muted-foreground" aria-label={t('Loading')} />}
                <DialogFooter className="gap-2 sm:justify-between">
                    {one ? <Button variant="ghost" onClick={renew} disabled={busy}><RefreshCw />{t('New code')}</Button> : <span />}
                    <Button onClick={print} disabled={!cards || busy}><Printer />{t('Print')}</Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
