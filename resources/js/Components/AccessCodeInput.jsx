import { useRef, useState } from 'react';
import { Camera } from 'lucide-react';
import BarcodeScannerDialog from '@/Components/sales/BarcodeScannerDialog';
import { Button } from '@/Components/ui/button';
import { Input } from '@/Components/ui/input';
import { Label } from '@/Components/ui/label';
import { t } from '@/lib/i18n';

/**
 * Scan a personal code: a USB / Bluetooth scanner types it and presses Enter, or use the
 * camera. The code is hidden like a password, but is not one, so browsers do not save it.
 */
export default function AccessCodeInput({ label, hint, error, busy = false, onCode }) {
    const inputRef = useRef(null);
    const [value, setValue] = useState('');
    const [camera, setCamera] = useState(false);

    const send = (code) => {
        if (busy || !code.trim()) return;
        setValue('');
        onCode(code.trim());
        inputRef.current?.focus();
    };

    return (
        <div className="space-y-2">
            <Label htmlFor="access-code">{label}</Label>
            <div className="flex gap-2">
                <Input
                    id="access-code"
                    ref={inputRef}
                    autoFocus
                    autoComplete="off"
                    autoCapitalize="characters"
                    spellCheck={false}
                    value={value}
                    onChange={(e) => setValue(e.target.value)}
                    onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); send(value); } }}
                    placeholder={t('Scan now')}
                    className="h-11 text-base [-webkit-text-security:disc]"
                    aria-invalid={Boolean(error)}
                />
                <Button type="button" variant="outline" className="h-11" onClick={() => setCamera(true)}><Camera />{t('Camera')}</Button>
            </div>
            {error ? <p className="text-sm text-destructive" role="alert">{error}</p> : hint && <p className="text-sm text-muted-foreground">{hint}</p>}

            <BarcodeScannerDialog
                single
                title={t('Scan code')}
                description={t('Point the camera at the QR code on the card.')}
                open={camera}
                onOpenChange={setCamera}
                onDetected={(code) => { send(code); return { ok: true, message: t('Code scanned') }; }}
            />
        </div>
    );
}
