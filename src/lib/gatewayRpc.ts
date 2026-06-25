import type { KeyPairSigner } from '@solana/kit';
import { GATEWAY_RPC } from '../config';
import { getGatewayToken } from './auth';

// Minimal fetch-based JSON-RPC to the SPC gateway with an optional Bearer token.
// We use raw fetch (not @solana/kit's RPC) so we can attach a per-call auth
// token — the gateway scopes account-gated reads to the token's verified
// wallets, so each persona's feed/balance reads carry that persona's own token.

let id = 0;

export async function gatewayCall<T>(method: string, params: unknown[], token?: string): Promise<T> {
  const res = await fetch(GATEWAY_RPC, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify({ jsonrpc: '2.0', id: ++id, method, params }),
  });
  if (!res.ok) {
    throw new Error(`gateway ${method} HTTP ${res.status}: ${await res.text()}`);
  }
  const json = (await res.json()) as { result?: T; error?: { code: number; message: string } };
  if (json.error) throw new Error(`gateway ${method} error ${json.error.code}: ${json.error.message}`);
  return json.result as T;
}

// Persona identity used to mint/refresh the gateway token.
export interface AuthCtx {
  signer: KeyPairSigner;
  personaId: string;
}

function isAuthError(e: unknown): boolean {
  const m = e instanceof Error ? e.message : String(e);
  // 401 (invalid/expired/wrong-role JWT) from the gateway.
  return m.includes('HTTP 401') || m.includes('-32001');
}

// Authenticated gateway call that self-heals: if the cached token is rejected
// (stale, expired, role changed), drop it, mint a fresh one, and retry once.
export async function gatewayAuthedCall<T>(ctx: AuthCtx, method: string, params: unknown[]): Promise<T> {
  const token = await getGatewayToken(ctx.signer, ctx.personaId);
  try {
    return await gatewayCall<T>(method, params, token);
  } catch (e) {
    if (!isAuthError(e)) throw e;
    const fresh = await getGatewayToken(ctx.signer, ctx.personaId, true);
    return await gatewayCall<T>(method, params, fresh);
  }
}

export interface SignatureInfo {
  signature: string;
  slot: number;
  err: unknown | null;
  memo: string | null;
  blockTime: number | null;
  confirmationStatus?: string;
}

export async function getSignaturesForAddress(address: string, ctx: AuthCtx, limit = 25): Promise<SignatureInfo[]> {
  return gatewayAuthedCall<SignatureInfo[]>(ctx, 'getSignaturesForAddress', [address, { limit }]);
}

// Operator-role only on the gateway. Returns the parsed transaction or null.
export async function getTransaction(signature: string, ctx: AuthCtx): Promise<unknown | null> {
  return gatewayAuthedCall<unknown | null>(ctx, 'getTransaction', [
    signature,
    { maxSupportedTransactionVersion: 0, encoding: 'jsonParsed', commitment: 'confirmed' },
  ]);
}

export async function getTokenAccountBalanceAuthed(ata: string, ctx: AuthCtx): Promise<number> {
  try {
    const res = await gatewayAuthedCall<{ value: { uiAmount: number | null } }>(ctx, 'getTokenAccountBalance', [ata]);
    return Number(res.value.uiAmount ?? 0);
  } catch {
    return 0;
  }
}
