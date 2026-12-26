import LanguageSwitch from '@/Components/LanguageSwitch';

export default function GuestLayout({ children }) {
    return (
        <div className="pt-safe pb-safe min-h-screen items-center bg-gray-50 px-6 sm:justify-center md:flex md:flex-col md:pt-[calc(var(--ion-safe-area-top)+1.5rem)]">
            {/* Keeps scrolled text from showing behind the phone's clock and camera. */}
            <div className="fixed inset-x-0 top-0 z-10 h-[var(--ion-safe-area-top)] bg-gray-50" aria-hidden="true" />
            <div className="mx-auto flex w-full max-w-5xl justify-end pt-3 md:pt-0">
                <LanguageSwitch className="flex items-center gap-1.5 rounded-md px-2 py-1.5 text-sm text-muted-foreground hover:bg-accent hover:text-foreground" />
            </div>
            {children}
        </div>
    );
}
