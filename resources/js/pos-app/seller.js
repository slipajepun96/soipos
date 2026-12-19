import { sha256 } from '@noble/hashes/sha2.js';
import { bytesToHex, utf8ToBytes } from '@noble/hashes/utils.js';

const hash = (text) => bytesToHex(sha256(utf8ToBytes(text)));

/** Proof of having scanned a member's code. Same as PosLock::fingerprint(). */
const sellerKey = (id, storeId, code) => hash(`${id}|${storeId}|${code}`);

/** Whose code this is, worked out on the phone so it also works without a connection. */
export function findSeller(code, { staff, store }) {
    const clean = String(code).replace(/\s+/g, '').toUpperCase();
    for (const { id, name, check } of staff) {
        const key = sellerKey(id, store.id, clean);
        if (hash(key) === check) return { id, name, key };
    }
    return null;
}

/** Still the same card and still working here? */
export const sellerStillValid = (seller, { staff }) => staff.some((s) => s.id === seller.id && s.check === hash(seller.key));
