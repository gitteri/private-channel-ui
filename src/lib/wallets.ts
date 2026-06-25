import { createKeyPairSignerFromBytes, type KeyPairSigner } from '@solana/kit';
import { ADMIN_SECRET_KEY, USER_PERSONAS, type PersonaId } from '../config';

const LS_PREFIX = 'spc-ui:wallet:';

// Generate a persistable ed25519 keypair as a 64-byte secret key (seed||pubkey),
// the same layout Solana CLI keypair files use. Uses extractable Web Crypto keys
// so we can store the bytes in localStorage.
async function generateKeypairBytes(): Promise<Uint8Array> {
  const kp = (await crypto.subtle.generateKey('Ed25519', true, ['sign', 'verify'])) as CryptoKeyPair;
  const pkcs8 = new Uint8Array(await crypto.subtle.exportKey('pkcs8', kp.privateKey));
  const seed = pkcs8.slice(pkcs8.length - 32); // last 32 bytes of the PKCS8 DER = the ed25519 seed
  const pub = new Uint8Array(await crypto.subtle.exportKey('raw', kp.publicKey));
  const out = new Uint8Array(64);
  out.set(seed, 0);
  out.set(pub, 32);
  return out;
}

function loadStoredBytes(id: PersonaId): Uint8Array | null {
  const raw = localStorage.getItem(LS_PREFIX + id);
  if (!raw) return null;
  try {
    return Uint8Array.from(JSON.parse(raw) as number[]);
  } catch {
    return null;
  }
}

function storeBytes(id: PersonaId, bytes: Uint8Array): void {
  localStorage.setItem(LS_PREFIX + id, JSON.stringify(Array.from(bytes)));
}

export type PersonaSigners = Record<PersonaId, KeyPairSigner>;

// admin = the ZUSD mint authority (from env). users = generated + persisted.
export async function loadPersonaSigners(): Promise<PersonaSigners> {
  if (!ADMIN_SECRET_KEY) {
    throw new Error('VITE_ADMIN_SECRET_KEY is not set (the ZUSD mint authority keypair).');
  }
  const adminBytes = Uint8Array.from(JSON.parse(ADMIN_SECRET_KEY) as number[]);
  const admin = await createKeyPairSignerFromBytes(adminBytes);

  const signers = { admin } as PersonaSigners;
  for (const p of USER_PERSONAS) {
    let bytes = loadStoredBytes(p.id);
    if (!bytes) {
      bytes = await generateKeypairBytes();
      storeBytes(p.id, bytes);
    }
    signers[p.id] = await createKeyPairSignerFromBytes(bytes);
  }
  return signers;
}

// Reset a user persona's keypair (regenerate). Admin is fixed (env).
export function resetUserWallet(id: PersonaId): void {
  if (id === 'admin') return;
  localStorage.removeItem(LS_PREFIX + id);
}
