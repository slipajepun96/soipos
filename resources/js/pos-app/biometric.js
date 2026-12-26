import { registerPlugin } from '@capacitor/core';
import { toast } from 'sonner';
import { confirmDialog } from '@/Components/ui/confirm-dialog';
import { sellerStillValid } from './seller';
import { get, setSeller } from './store';
import { t } from '@/lib/i18n';

/**
 * Face ID / Touch ID instead of the card (iPhone and iPad: ios/App/App/BiometricPlugin.swift). Only for the
 * account signed in on this device, and only after that person scanned their own card here once: that is what
 * proves who they are. What the card proved is then kept in the Keychain, per store. The server checks it as usual.
 */
const Biometric = registerPlugin('Biometric');
const ASKED = 'soipos.pos.biometric-asked';

const accountId = () => `${get().data.user.id}|${get().data.store.id}`;
const isMe = (seller) => String(seller.id) === String(get().data.user.id);

/** { available, name: 'Face ID', enrolled } */
export async function biometricStatus() {
    try {
        return await Biometric.status({ account: accountId() });
    } catch {
        return { available: false, enrolled: false, name: '' }; // Android and older apps
    }
}

async function enroll(name) {
    const { seller } = get();
    try {
        await Biometric.save({ account: accountId(), secret: seller.key, reason: t('Open the POS as {{name}}', { name: seller.name }) });
        toast.success(t('{{name}} now opens the POS as {{name2}}.', { name, name2: seller.name }));
    } catch (error) {
        if (error.code !== 'cancelled') toast.error(t('{{name}} could not be set up', { name }), { description: error.message });
    }
}

/** After a card was scanned. wanted: they chose "Set up" on the lock screen; otherwise it is offered once. */
export async function offerBiometric(wanted) {
    const { seller } = get();
    if (!seller) return;
    const { available, enrolled, name } = await biometricStatus();
    if (!available || enrolled) return;
    if (!isMe(seller)) {
        if (wanted) toast.info(t('{{name}} is only for {{name2}}, who is signed in here', { name, name2: get().data.user.name }), { description: t('Log in with your own account to use it.') });
        return;
    }
    if (!wanted) {
        if (window.localStorage.getItem(ASKED) === accountId()) return;
        window.localStorage.setItem(ASKED, accountId());
        if (!(await confirmDialog({
            title: t('Use {{name}} next time?', { name }),
            description: name === 'Touch ID' ? t('Open the POS as {{name}} without your card. Everyone whose finger is set up on this device can then sell under your name.', { name: seller.name }) : t('Open the POS as {{name}} without your card. Everyone whose face is set up on this device can then sell under your name.', { name: seller.name }),
            confirmLabel: t('Use {{name}}', { name }),
            cancelLabel: t('Not now'),
            destructive: false,
        })) || get().seller?.key !== seller.key) return;
    }
    await enroll(name);
}

export const removeBiometric = () => Biometric.remove({ account: accountId() });

/** True when the POS is now open. */
export async function unlockWithBiometric(name) {
    try {
        const { data } = get();
        const { secret } = await Biometric.read({ account: accountId(), reason: t('Open the POS as {{name}}', { name: data.user.name }) });
        const member = get().data.staff.find((s) => String(s.id) === String(data.user.id));
        const seller = member && { id: member.id, name: member.name, key: secret };
        if (!seller || !sellerStillValid(seller, get().data)) {
            await removeBiometric();
            toast.error(t('Scan your card'), { description: t('Your code or store access changed, so {{name}} has to be set up again.', { name }) });
            return false;
        }
        await setSeller(seller);
        toast.success(t('Sales are now recorded under {{name}}.', { name: seller.name }));
        return true;
    } catch (error) {
        if (error.code === 'missing') toast.error(t('{{name}} has to be set up again', { name }), { description: t('Scan your card once.') });
        else if (error.code !== 'cancelled') toast.error(t('{{name}} did not work', { name }), { description: t('Try again, or scan your card.') });
        return false;
    }
}
