import { useEffect, useState } from 'react';
import AccessCodeInput from '@/Components/AccessCodeInput';
import { Button } from '@/Components/ui/button';
import { Label } from '@/Components/ui/label';
import { Textarea } from '@/Components/ui/textarea';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/Components/ui/dialog';
import { formatMoney } from '@/lib/format';
import { voidSale } from '@/lib/posBackend';

/** Void a sale in two steps: the reason, then a store manager approves by scanning their code. */
export default function VoidSaleDialog({ sale, onClose, onVoided }) {
    const [reason, setReason] = useState('');
    const [step, setStep] = useState('reason'); // reason | approve
    const [errors, setErrors] = useState({});
    const [processing, setProcessing] = useState(false);

    useEffect(() => { setReason(''); setErrors({}); setStep('reason'); }, [sale]);

    if (!sale) return null;
    const label = sale.document_type === 'invoice' ? 'invoice' : 'sale';

    const submit = (code) => {
        setProcessing(true);
        setErrors({});
        voidSale(sale, { reason, code }, {
            onSuccess: () => { onVoided?.(); onClose(); },
            onError: (bag) => {
                setErrors(bag);
                if (!bag.manager_code) setStep('reason');
            },
            onFinish: () => setProcessing(false),
        });
    };
    const reasonError = errors.reason || errors.delete || (Object.keys(errors).length > 0 && !errors.manager_code && `Could not void this ${label}.`);

    return (
        <Dialog open onOpenChange={(open) => !open && onClose()}>
            <DialogContent>
                <DialogHeader>
                    <DialogTitle>{step === 'reason' ? `Void ${sale.receipt_no}?` : 'Manager approval'}</DialogTitle>
                    <DialogDescription>
                        {step === 'reason' ? (
                            <>
                                RM {formatMoney(sale.total)} will be cancelled and the items returned to stock.
                                {sale.amount_paid > 0 && ` RM ${formatMoney(sale.amount_paid)} was already paid, so refund the customer separately.`}
                                {' '}The {label} stays in the history as voided.
                            </>
                        ) : `A store manager scans their code to void ${sale.receipt_no} (RM ${formatMoney(sale.total)}). This cannot be undone.`}
                    </DialogDescription>
                </DialogHeader>

                {step === 'reason' ? (
                    <div className="space-y-2">
                        <Label htmlFor="void-reason">Reason</Label>
                        <Textarea
                            id="void-reason"
                            value={reason}
                            maxLength={255}
                            onChange={(e) => setReason(e.target.value)}
                            placeholder="e.g. Wrong item, customer cancelled"
                            autoFocus
                        />
                        {reasonError && <p className="text-xs text-destructive">{reasonError}</p>}
                    </div>
                ) : (
                    <AccessCodeInput label="Manager's code" hint={processing ? 'Voiding…' : `Reason: ${reason}`} error={errors.manager_code} busy={processing} onCode={submit} />
                )}

                <DialogFooter className="gap-2 sm:gap-0">
                    <Button variant="outline" disabled={processing} onClick={step === 'reason' ? onClose : () => setStep('reason')}>Back</Button>
                    {step === 'reason' && (
                        <Button variant="destructive" onClick={() => { setErrors({}); setStep('approve'); }} disabled={!reason.trim()}>
                            Void {label}
                        </Button>
                    )}
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
