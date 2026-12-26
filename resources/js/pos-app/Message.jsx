/** A whole screen with one message and what to do about it. */
export default function Message({ icon: Icon, title, text, children }) {
    return (
        <div className="flex h-[100dvh] flex-col items-center justify-center gap-3 p-6 text-center">
            <Icon className="h-10 w-10 text-muted-foreground" />
            <h1 className="text-xl font-semibold">{title}</h1>
            <p className="max-w-xs text-sm text-muted-foreground">{text}</p>
            <div className="mt-3 flex w-full max-w-xs flex-col gap-2 [&>*]:h-11">{children}</div>
        </div>
    );
}
