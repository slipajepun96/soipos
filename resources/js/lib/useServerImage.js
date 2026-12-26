import { useEffect, useState } from 'react';
import { signedFile } from '@/lib/native';

/** Address for an <img> of a picture that needs a sign-in. In the phone app that takes a request of its own. */
export function useServerImage(url) {
    const [src, setSrc] = useState(null);
    const request = url ? signedFile(url) : null;

    useEffect(() => {
        if (!url || !signedFile(url)) return undefined;
        let made = null;
        let closed = false;
        signedFile(url)().then((blob) => {
            if (closed) return;
            made = URL.createObjectURL(blob);
            setSrc(made);
        }).catch(() => { /* the picture stays empty, with its description */ });
        return () => {
            closed = true;
            setSrc(null);
            if (made) URL.revokeObjectURL(made);
        };
    }, [url]);

    return request ? src : url;
}
