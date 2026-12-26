import { Toaster as Sonner } from 'sonner';
import { t } from '@/lib/i18n';

/** shadcn Sonner toaster. */
const Toaster = (props) => (
    <Sonner
        theme="light"
        className="toaster group"
        position="top-center"
        offset="calc(var(--ion-safe-area-top) + 16px)"
        mobileOffset={{ top: 'calc(var(--ion-safe-area-top) + 16px)' }}
        closeButton
        toastOptions={{
            closeButtonAriaLabel: t('Close'),
            classNames: {
                // Also usable while a dialog is open (dialog.jsx keeps the dialog open then).
                toast: 'pointer-events-auto group toast group-[.toaster]:bg-background group-[.toaster]:text-foreground group-[.toaster]:border-border group-[.toaster]:shadow-lg',
                description: 'group-[.toast]:text-muted-foreground',
                actionButton: 'group-[.toast]:bg-primary group-[.toast]:text-primary-foreground',
                cancelButton: 'group-[.toast]:bg-muted group-[.toast]:text-muted-foreground',
                error: 'group-[.toaster]:border-destructive group-[.toaster]:text-destructive',
            },
        }}
        {...props}
    />
);

export { Toaster };
