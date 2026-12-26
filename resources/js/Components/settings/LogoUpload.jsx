import { useRef, useState } from 'react';
import { router } from '@inertiajs/react';
import { toast } from 'sonner';
import { ImageIcon, Loader2, Trash2, Upload } from 'lucide-react';
import { confirmDialog } from '@/Components/ui/confirm-dialog';
import { Button } from '@/Components/ui/button';
import { t } from '@/lib/i18n';

const MAX_SIDE = 800; // sharp on A4 and 80mm paper, small enough to embed in every PDF

/** Re-draws the picture on white as PNG: shrinks it, and prints the same everywhere. */
async function prepare(file) {
    const bitmap = await createImageBitmap(file).catch(() => null);
    if (!bitmap) {
        throw new Error(/heic|heif/i.test(file.type + file.name)
            ? t('This browser cannot read HEIC photos. Use a JPG or PNG.')
            : t('This file is not a picture the browser can read.'));
    }
    const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close?.();
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
    if (!blob) throw new Error(t('Could not process the picture.'));
    return new File([blob], 'logo.png', { type: 'image/png' });
}

/** The company logo: the owner uploads, replaces or removes it; others only see it. */
export default function LogoUpload({ current, canEdit }) {
    const inputRef = useRef(null);
    const [busy, setBusy] = useState(false);

    const pick = async (e) => {
        const file = e.target.files?.[0];
        e.target.value = '';
        if (!file) return;
        setBusy(true);
        try {
            router.post(route('company.logo.store'), { logo: await prepare(file) }, {
                forceFormData: true,
                preserveScroll: true,
                onFinish: () => setBusy(false),
            });
        } catch (err) {
            toast.error(t('Logo not uploaded'), { description: err.message });
            setBusy(false);
        }
    };

    const remove = async () => {
        if (!(await confirmDialog({ title: t('Remove the logo?'), description: t('Documents of every store will print without it.'), confirmLabel: t('Remove') }))) return;
        router.delete(route('company.logo.destroy'), { preserveScroll: true });
    };

    const preview = busy ? <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
        : current ? <img src={current} alt={t('Company logo')} className="h-full w-full object-contain p-2" />
            : <ImageIcon className="h-8 w-8 text-muted-foreground" />;

    return (
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
            {canEdit ? (
                <button
                    type="button"
                    onClick={() => inputRef.current?.click()}
                    className="flex h-28 w-48 shrink-0 items-center justify-center overflow-hidden rounded-lg border bg-white hover:border-foreground/40"
                    aria-label={t('Choose logo picture')}
                >
                    {preview}
                </button>
            ) : (
                <div className="flex h-28 w-48 shrink-0 items-center justify-center overflow-hidden rounded-lg border bg-white">{preview}</div>
            )}
            <div className="space-y-3">
                <p className="text-sm text-muted-foreground">
                    {t('Printed at the top of invoices, quotations, receipts, cash sales and every other document, for all stores of the company. A wide logo on a white or clear background prints best. Thermal receipts print it in black and white.')}
                </p>
                {canEdit ? (
                    <>
                        <div className="flex flex-wrap gap-2">
                            <Button type="button" variant="outline" onClick={() => inputRef.current?.click()} disabled={busy}>
                                <Upload />{current ? t('Replace logo') : t('Upload logo')}
                            </Button>
                            {current && (
                                <Button type="button" variant="ghost" onClick={remove} disabled={busy}>
                                    <Trash2 />{t('Remove')}
                                </Button>
                            )}
                        </div>
                        <p className="text-xs text-muted-foreground">{t('JPG, PNG or WebP. Saved immediately.')}</p>
                    </>
                ) : (
                    <p className="text-xs text-muted-foreground">{t('Only the company owner can change the logo.')}</p>
                )}
            </div>
            {canEdit && <input ref={inputRef} type="file" accept="image/*" className="hidden" onChange={pick} />}
        </div>
    );
}
