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
import { t } from '@/lib/i18n';

/** Void a sale in two steps: the reason, then a store manager approves by scanning their code. */
export default function VoidSaleDialog({ sale, onClose, onVoided }) {
    const [reason, setReason] = useState('');
    const [step, setStep] = useState('reason'); // reason | approve
    const [errors, setErrors] = useState({});
    const [processing, setProcessing] = useState(false);

    useEffect(() => { setReason(''); setErrors({}); setStep('reason'); }, [sale]);

    if (!sale) return null;
    const isInvoice = sale.document_type === 'invoice';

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
    const reasonError = errors.reason || errors.delete || (Object.keys(errors).length > 0 && !errors.manager_code && (isInvoice ? t('Could not void this invoice.') : t('Could not void this sale.')));

    return (
        <Dialog open onOpenChange={(open) => !open && onClose()}>
            <DialogContent>
                <DialogHeader>
                    <DialogTitle>{step === 'reason' ? t('Void {{receipt_no}}?', { receipt_no: sale.receipt_no }) : t('Manager approval')}</DialogTitle>
                    <DialogDescription>
                        {step === 'reason' ? (
                            <>
                                {[
                                    t('RM {{total}} will be cancelled and the items returned to stock.', { total: formatMoney(sale.total) }),
                                    sale.amount_paid > 0 && t('RM {{paid}} was already paid, so refund the customer separately.', { paid: formatMoney(sale.amount_paid) }),
                                    isInvoice ? t('The invoice stays in the history as voided.') : t('The sale stays in the history as voided.'),
                                ].filter(Boolean).join(' ')}
                            </>
                        ) : t('A store manager scans their code to void {{receipt_no}} (RM {{total}}). This cannot be undone.', { receipt_no: sale.receipt_no, total: formatMoney(sale.total) })}
                    </DialogDescription>
                </DialogHeader>

                {step === 'reason' ? (
                    <div className="space-y-2">
                        <Label htmlFor="void-reason">{t('Reason')}</Label>
                        <Textarea
                            id="void-reason"
                            value={reason}
                            maxLength={255}
                            onChange={(e) => setReason(e.target.value)}
                            placeholder={t('e.g. Wrong item, customer cancelled')}
                            autoFocus
                        />
                        {reasonError && <p className="text-xs text-destructive">{reasonError}</p>}
                    </div>
                ) : (
                    <AccessCodeInput label={t("Manager's code")} hint={processing ? t('Voiding…') : t('Reason: {{reason}}', { reason })} error={errors.manager_code} busy={processing} onCode={submit} />
                )}

                <DialogFooter className="gap-2 sm:gap-0">
                    <Button variant="outline" disabled={processing} onClick={step === 'reason' ? onClose : () => setStep('reason')}>{t('Back')}</Button>
                    {step === 'reason' && (
                        <Button variant="destructive" onClick={() => { setErrors({}); setStep('approve'); }} disabled={!reason.trim()}>
                            {isInvoice ? t('Void invoice') : t('Void sale')}
                        </Button>
                    )}
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
