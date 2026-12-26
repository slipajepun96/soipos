import { useState } from 'react';
import { router } from '@inertiajs/react';
import { Trash2 } from 'lucide-react';
import { Button } from '@/Components/ui/button';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
    DialogTrigger,
} from '@/Components/ui/dialog';
import { t } from '@/lib/i18n';

export default function DeleteDocumentButton({ doc, deleteRoute }) {
    const [open, setOpen] = useState(false);
    const [processing, setProcessing] = useState(false);
    const [error, setError] = useState('');

    const confirm = () => {
        setProcessing(true);
        setError('');
        router.delete(route(deleteRoute, doc.id), {
            preserveScroll: true,
            onSuccess: () => setOpen(false),
            onError: (errors) => setError(errors.delete || t('Could not delete this document.')),
            onFinish: () => setProcessing(false),
        });
    };

    return (
        <Dialog open={open} onOpenChange={(next) => { setOpen(next); setError(''); }}>
            <DialogTrigger asChild>
                <Button variant="ghost" size="icon" className="h-8 w-8 text-muted-foreground hover:text-destructive" aria-label={t('Delete')}>
                    <Trash2 />
                </Button>
            </DialogTrigger>
            <DialogContent>
                <DialogHeader>
                    <DialogTitle>{t('Delete {{stock_doc_num}}?', { stock_doc_num: doc.stock_doc_num || doc.id })}</DialogTitle>
                    <DialogDescription>
                        {t('This removes the document and reverses all of its stock movements. It cannot be undone.')}
                    </DialogDescription>
                </DialogHeader>
                {error && <p className="text-sm text-destructive">{error}</p>}
                <DialogFooter className="gap-2 sm:gap-0">
                    <Button variant="outline" onClick={() => setOpen(false)}>{t('Cancel')}</Button>
                    <Button variant="destructive" onClick={confirm} disabled={processing}>
                        {processing ? t('Deleting…') : t('Delete')}
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
