import { useCallback, useEffect, useRef, useState } from 'react';
import axios from 'axios';
import { toast } from 'sonner';
import { errorMessage } from '@/lib/notifications';
import { t } from '@/lib/i18n';

const EVERY = 8000;

/** A short sound for a new order. Browsers allow it once someone has tapped the page. */
function beep() {
    try {
        const audio = new AudioContext();
        const tone = audio.createOscillator();
        const volume = audio.createGain();
        tone.frequency.value = 880;
        volume.gain.value = 0.15;
        tone.connect(volume).connect(audio.destination);
        tone.start();
        tone.stop(audio.currentTime + 0.25);
        tone.onended = () => audio.close();
    } catch { /* no sound */ }
}

/** Restaurant tables with their open orders, kept fresh. Tells staff when a customer ordered by QR code. */
export function useTables(enabled) {
    const [tables, setTables] = useState(null);
    const [error, setError] = useState('');
    const newest = useRef(null);

    const reload = useCallback(async () => {
        try {
            const { data } = await axios.get(route('pos.tables.index'), { timeout: 15000 });
            const latest = data.tables.reduce((max, t) => (t.last_qr_order > max ? t.last_qr_order : max), newest.current ?? '');
            if (newest.current !== null) {
                const ordered = data.tables.filter((t) => t.last_qr_order > newest.current);
                if (ordered.length) {
                    toast.info(t('New order: {{ordered}}', { ordered: ordered.map((table) => t('table {{name}}', { name: table.name })).join(', ') }), { duration: 10000 });
                    beep();
                }
            }
            newest.current = latest;
            setTables(data.tables);
            setError('');
        } catch (e) {
            setError(errorMessage(e));
        }
    }, []);

    useEffect(() => {
        if (!enabled) return undefined;
        reload();
        const timer = setInterval(() => { if (!document.hidden) reload(); }, EVERY);
        return () => clearInterval(timer);
    }, [enabled, reload]);

    return { tables, error, reload };
}
