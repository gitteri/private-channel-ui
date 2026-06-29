import { getBase58Decoder, type KeyPairSigner } from '@solana/kit';
import { AUTH_BASE } from '../config';

// Per-persona authentication against the SPC auth service. Each persona gets an
// auto-provisioned username/password account (persisted locally), logs in for a
// JWT, then links its Solana keypair by signing the auth service's challenge
// message. The JWT is the gateway bearer token: the gateway scopes account-gated
// reads (getSignaturesForAddress, getTokenAccountBalance, getAccountInfo) to the
// wallets verified under that account. The wallet signature is the real auth
// factor here; the username/password is just the account it links to.

interface Creds {
  username: string;
  password: string;
}
interface CachedToken {
  token: string;
  exp: number;
}

// Bump the suffix to invalidate cached tokens whenever the persona keys rotate
// (e.g. the deterministic-persona seed in wallets.ts changes) so a returning
// visitor doesn't reuse a token linked to a now-stale wallet.
const TOKEN_PREFIX = 'spc-ui:auth-token:v2:';

// localStorage in the browser, in-memory fallback under node (headless tests).
const mem = new Map<string, string>();
const store = {
  get(k: string): string | null {
    return typeof localStorage !== 'undefined' ? localStorage.getItem(k) : (mem.get(k) ?? null);
  },
  set(k: string, v: string): void {
    if (typeof localStorage !== 'undefined') localStorage.setItem(k, v);
    else mem.set(k, v);
  },
  del(k: string): void {
    if (typeof localStorage !== 'undefined') localStorage.removeItem(k);
    else mem.delete(k);
  },
};

const nowSec = () => Math.floor(Date.now() / 1000);

// Deterministic per-persona credentials derived from the keypair: the username
// is stable from the address, and the password is the (deterministic, RFC 8032)
// ed25519 signature of a fixed label. Nothing to persist, and the same key
// always reproduces the same account — so the admin's operator account is
// reachable identically from the browser and from headless verification.
async function deriveCreds(signer: KeyPairSigner, personaId: string): Promise<Creds> {
  const username = `spc_${personaId}_${signer.address.slice(0, 8)}`
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, '')
    .slice(0, 32);
  const seed = new TextEncoder().encode(`privatechannel-auth-v1:${personaId}`);
  const sig = new Uint8Array(await crypto.subtle.sign('Ed25519', signer.keyPair.privateKey, seed));
  return { username, password: getBase58Decoder().decode(sig).slice(0, 64) };
}

function jwtPayload(token: string): Record<string, unknown> {
  try {
    const part = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    return JSON.parse(atob(part)) as Record<string, unknown>;
  } catch {
    return {};
  }
}

function jwtExp(token: string): number {
  const exp = jwtPayload(token).exp;
  return typeof exp === 'number' ? exp : 0;
}

export function jwtRole(token: string): string {
  return String(jwtPayload(token).role ?? '');
}

async function post(path: string, body: unknown, token?: string): Promise<Response> {
  return fetch(AUTH_BASE + path, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify(body),
  });
}

async function login(creds: Creds): Promise<string | null> {
  const res = await post('/auth/login', creds);
  if (!res.ok) return null;
  const { token } = (await res.json()) as { token: string };
  return token;
}

async function register(creds: Creds): Promise<void> {
  const res = await post('/auth/register', creds);
  // 409 = already registered, which is fine.
  if (!res.ok && res.status !== 409) {
    throw new Error(`auth register failed (${res.status}): ${await res.text()}`);
  }
}

async function walletVerified(token: string, address: string): Promise<boolean> {
  const res = await fetch(AUTH_BASE + '/auth/wallets', { headers: { Authorization: `Bearer ${token}` } });
  if (!res.ok) return false;
  const list = (await res.json()) as unknown;
  const arr = Array.isArray(list) ? list : [];
  return arr.some((w) => (typeof w === 'string' ? w : (w as { pubkey?: string }).pubkey) === address);
}

async function signMessageBase58(signer: KeyPairSigner, message: string): Promise<string> {
  const bytes = new TextEncoder().encode(message);
  const sig = new Uint8Array(await crypto.subtle.sign('Ed25519', signer.keyPair.privateKey, bytes));
  return getBase58Decoder().decode(sig);
}

async function linkWallet(token: string, signer: KeyPairSigner): Promise<void> {
  const chRes = await post('/auth/challenge-wallet', {}, token);
  if (!chRes.ok) throw new Error(`challenge-wallet failed (${chRes.status})`);
  const { message, nonce } = (await chRes.json()) as { message: string; nonce: string };
  const signature = await signMessageBase58(signer, message);
  const vRes = await post('/auth/verify-wallet', { pubkey: signer.address, nonce, signature }, token);
  if (!vRes.ok) throw new Error(`verify-wallet failed (${vRes.status}): ${await vRes.text()}`);
}

// Returns a gateway bearer token for this persona, provisioning the account and
// linking the wallet on first use, and refreshing when near expiry. Pass
// forceRefresh to bypass the cache (e.g. after a 401, when a cached token is
// stale or its role/secret changed server-side).
export async function getGatewayToken(
  signer: KeyPairSigner,
  personaId: string,
  forceRefresh = false,
): Promise<string> {
  const cacheKey = TOKEN_PREFIX + personaId;
  if (forceRefresh) store.del(cacheKey);
  const cachedRaw = store.get(cacheKey);
  if (cachedRaw) {
    const cached = JSON.parse(cachedRaw) as CachedToken;
    if (cached.exp - 60 > nowSec()) return cached.token;
  }

  const creds = await deriveCreds(signer, personaId);
  let token = await login(creds);
  if (!token) {
    await register(creds);
    token = await login(creds);
  }
  if (!token) throw new Error(`auth: could not obtain token for ${personaId}`);

  if (!(await walletVerified(token, signer.address))) {
    await linkWallet(token, signer);
  }

  store.set(cacheKey, JSON.stringify({ token, exp: jwtExp(token) } satisfies CachedToken));
  return token;
}

// Drop a cached token (e.g. after the account's role changes server-side so the
// next login mints a fresh token with the new role).
export function clearTokenCache(personaId: string): void {
  store.del(TOKEN_PREFIX + personaId);
}
