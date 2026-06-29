import {
  createKeyPairSignerFromBytes,
  createKeyPairSignerFromPrivateKeyBytes,
  type KeyPairSigner,
} from '@solana/kit';
import { ADMIN_SECRET_KEY, USER_PERSONAS, type PersonaId } from '../config';

// The three user personas are deterministic: their keys are derived from a fixed
// seed so every visitor (any browser, any device) gets the SAME Ava/Hugo/Sofía.
// That makes this a shared, pre-funded showcase rather than a fresh empty demo
// per visitor. Bump the version to rotate all persona keys at once.
const PERSONA_SEED_VERSION = 'spc-demo-persona-v1';

// SHA-256("<version>:<id>") → 32-byte ed25519 private-key seed. Deterministic, so
// the same id always yields the same keypair across browsers.
async function derivePrivateKeySeed(id: PersonaId): Promise<Uint8Array> {
  const material = new TextEncoder().encode(`${PERSONA_SEED_VERSION}:${id}`);
  const digest = await crypto.subtle.digest('SHA-256', material);
  return new Uint8Array(digest);
}

export type PersonaSigners = Record<PersonaId, KeyPairSigner>;

// admin = the ZUSD mint authority (from env). users = deterministic from seed.
export async function loadPersonaSigners(): Promise<PersonaSigners> {
  if (!ADMIN_SECRET_KEY) {
    throw new Error('VITE_ADMIN_SECRET_KEY is not set (the ZUSD mint authority keypair).');
  }
  const adminBytes = Uint8Array.from(JSON.parse(ADMIN_SECRET_KEY) as number[]);
  const admin = await createKeyPairSignerFromBytes(adminBytes);

  const signers = { admin } as PersonaSigners;
  for (const p of USER_PERSONAS) {
    const seed = await derivePrivateKeySeed(p.id);
    signers[p.id] = await createKeyPairSignerFromPrivateKeyBytes(seed);
  }
  return signers;
}
