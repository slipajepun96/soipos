import { useEffect, useRef, useState } from 'react';
import axios from 'axios';
import { AlertCircle, Loader2, QrCode } from 'lucide-react';
import { Badge } from '@/Components/ui/badge';
import { Button } from '@/Components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/Components/ui/dialog';
import { formatMoney } from '@/lib/format';
import { errorMessage } from '@/lib/notifications';
import { closePayWindow, showPayWindow } from '@/lib/payWindow';
import { t } from '@/lib/i18n';

const EVERY = 3000;
const TIMEOUT = 20000;

/**
 * Waits for CHIP to confirm a DuitNow QR payment. Nobody can mark it paid by hand.
 *
 * onPaid(sale): paid, and the sale is saved. onEnd(): there is no sale, back to the cart.
 */
export default function ChipPayDialog({ payment: first, onPaid, onEnd }) {
    const [payment, setPayment] = useState(first);
    const [problem, setProblem] = useState('');
    const [cancelling, setCancelling] = useState(false);
    const [cancelFailed, setCancelFailed] = useState(false);
    const finished = useRef(false);
    const callbacks = useRef({});
    callbacks.current = { onPaid, onEnd };

    const take = ({ payment: next, problem: trouble }) => {
        if (finished.current) return;
        setPayment(next);
        setProblem(trouble || '');
        if (next.status !== 'pending') closePayWindow();
        if (next.sale) {
            finished.current = true;
            callbacks.current.onPaid(next.sale);
        }
    };

    const waiting = payment.status === 'pending';
    const unsaved = payment.status === 'paid' && !payment.sale;

    useEffect(() => {
        if (!waiting && !unsaved) return undefined;
        let timer;
        let stopped = false;
        const ask = async () => {
            try {
                const { data } = await axios.get(route('pos.chip.show', payment.id), { timeout: TIMEOUT });
                if (!stopped) take(data);
            } catch (error) {
                if (stopped) return;
                if (error.response?.status === 404) { finished.current = true; callbacks.current.onEnd(); return; }
                setProblem(errorMessage(error));
            }
            if (!stopped && !finished.current) timer = setTimeout(ask, EVERY);
        };
        timer = setTimeout(ask, EVERY);
        // Phones pause timers behind the in-app browser: ask at once when the POS is back in front.
        const onShow = () => { if (!document.hidden) { clearTimeout(timer); ask(); } };
        document.addEventListener('visibilitychange', onShow);
        return () => { stopped = true; clearTimeout(timer); document.removeEventListener('visibilitychange', onShow); };
    }, [payment.id, waiting, unsaved]);

    const cancel = async () => {
        if (cancelling) return;
        setCancelling(true);
        try {
            const { data } = await axios.post(route('pos.chip.cancel', payment.id), {}, { timeout: TIMEOUT * 2 });
            take(data);
            if (data.payment.status === 'pending') setCancelFailed(true);
            else if (data.payment.status !== 'paid') leave();
        } catch (error) {
            setProblem(errorMessage(error));
            setCancelFailed(true);
        } finally {
            setCancelling(false);
        }
    };

    const leave = () => {
        finished.current = true;
        closePayWindow();
        callbacks.current.onEnd();
    };

    return (
        <Dialog open onOpenChange={(open) => { if (!open) (waiting ? cancel : leave)(); }}>
            <DialogContent className="max-w-sm" onInteractOutside={(e) => e.preventDefault()} onEscapeKeyDown={(e) => e.preventDefault()}>
                <DialogHeader className="items-center text-center">
                    {waiting ? <Loader2 className="h-10 w-10 animate-spin text-primary" /> : <AlertCircle className="h-10 w-10 text-destructive" />}
                    <DialogTitle className="text-xl">
                        {waiting ? t('Waiting for payment') : unsaved ? t('Paid, but the sale is not saved yet') : t('No payment received')}
                    </DialogTitle>
                    <DialogDescription>
                        {waiting ? t('Show the customer the DuitNow QR. The sale completes by itself when CHIP confirms the payment.')
                            : unsaved ? t('The customer has paid: do not charge them again. SoiPOS keeps trying to save the sale.')
                                : payment.status === 'expired' ? t('The QR ran out of time. Press Charge again for a new one.') : t('The payment was cancelled.')}
                    </DialogDescription>
                </DialogHeader>
                <div className="rounded-lg border p-4 text-center">
                    <p className="text-3xl font-bold tabular-nums">RM {formatMoney(payment.amount)}</p>
                    {payment.is_test && <Badge variant="outline" className="mt-2">{t('CHIP test mode: no real money')}</Badge>}
                </div>
                {(problem || (unsaved && payment.error)) && <p role="status" className="text-center text-sm text-destructive">{problem || payment.error}</p>}
                {cancelFailed && waiting && (
                    <p className="text-center text-sm text-muted-foreground">
                        {t('It could not be cancelled, so the customer can still pay this QR for a few minutes. If they do, the sale is saved by itself.')}
                    </p>
                )}
                {waiting ? (
                    <div className="grid gap-2">
                        <Button className="h-12 text-base" onClick={() => showPayWindow(payment.checkout_url)}><QrCode />{t('Show DuitNow QR')}</Button>
                        <Button variant="outline" onClick={cancelFailed ? leave : cancel} disabled={cancelling}>
                            {cancelling && <Loader2 className="animate-spin" />}{cancelFailed ? t('Leave anyway') : t('Cancel payment')}
                        </Button>
                    </div>
                ) : <Button onClick={leave}>{unsaved ? t('Close') : t('Back to the cart')}</Button>}
            </DialogContent>
        </Dialog>
    );
}
