import { useEffect, useRef, useState } from 'react';
import { Button } from '@/Components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/Components/ui/dialog';
import { Input } from '@/Components/ui/input';
import { Label } from '@/Components/ui/label';
import { t } from '@/lib/i18n';

let openDialog = null;

/**
 * A dropdown menu that is still closing takes focus back and leaves the page unclickable,
 * so a dialog asked for from a menu item opens once the menu is gone (at most 0.5 s).
 */
function afterMenusClose(callback, deadline = Date.now() + 500) {
    if (document.querySelector('[data-radix-menu-content]') && Date.now() < deadline) {
        setTimeout(() => afterMenusClose(callback, deadline), 20);
    } else {
        callback();
    }
}

/**
 * Ask before doing something, in place of the browser's confirm() and prompt():
 *
 *   if (!(await confirmDialog({ title: 'Delete "Bazaar"?', confirmLabel: 'Delete' }))) return;
 *
 * Resolves to true, or false when cancelled. With `input: { label, placeholder, maxLength }`
 * it resolves to the typed text ('' when left empty), or null when cancelled.
 */
export function confirmDialog(options) {
    return new Promise((resolve) => {
        if (!openDialog) {
            resolve(options.input ? null : false); // never go ahead without asking
            return;
        }
        afterMenusClose(() => openDialog?.({ ...options, resolve }));
    });
}

/** Rendered once for the whole app, next to the toaster. */
export function ConfirmDialogHost() {
    const [request, setRequest] = useState(null);
    const [open, setOpen] = useState(false);
    const [value, setValue] = useState('');
    const pending = useRef(null);
    const cancelRef = useRef(null);
    const inputRef = useRef(null);

    const settle = (answer) => {
        pending.current?.resolve(answer);
        pending.current = null;
    };
    const cancel = () => {
        settle(pending.current?.input ? null : false);
        setOpen(false);
    };

    useEffect(() => {
        openDialog = (next) => {
            settle(pending.current?.input ? null : false);
            pending.current = next;
            setRequest(next);
            setValue('');
            setOpen(true);
        };
        return () => { openDialog = null; };
    }, []);

    if (!request) return null;
    const { title, description, confirmLabel = t('Continue'), cancelLabel = t('Cancel'), destructive = true, input } = request;

    const submit = (e) => {
        e.preventDefault();
        e.stopPropagation();
        settle(input ? value.trim() : true);
        setOpen(false);
    };

    return (
        <Dialog open={open} onOpenChange={(next) => !next && cancel()}>
            <DialogContent
                role="alertdialog"
                hideClose
                className="max-w-[calc(100vw-2rem)] sm:max-w-md"
                onOpenAutoFocus={(e) => { e.preventDefault(); (inputRef.current ?? cancelRef.current)?.focus(); }}
                {...(description ? {} : { 'aria-describedby': undefined })}
            >
                <form onSubmit={submit} className="space-y-4">
                    <DialogHeader>
                        <DialogTitle className="leading-snug">{title}</DialogTitle>
                        {description && <DialogDescription>{description}</DialogDescription>}
                    </DialogHeader>
                    {input && (
                        <div className="space-y-2">
                            <Label htmlFor="confirm-input">{input.label}</Label>
                            <Input id="confirm-input" ref={inputRef} value={value} onChange={(e) => setValue(e.target.value)} placeholder={input.placeholder} maxLength={input.maxLength} />
                        </div>
                    )}
                    <DialogFooter className="gap-2 sm:gap-0">
                        <Button ref={cancelRef} type="button" variant="outline" onClick={cancel}>{cancelLabel}</Button>
                        <Button type="submit" variant={destructive ? 'destructive' : 'default'}>{confirmLabel}</Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}
