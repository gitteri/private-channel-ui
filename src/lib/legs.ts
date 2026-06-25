import { devnetRpc } from '../rpc';
import { devnetZusdAta } from './token';
import { ESCROW_PROGRAM, ZUSD_DECIMALS } from '../config';

// Deposits and withdrawals span two ledgers: an escrow transaction on devnet and
// a mint/burn in-channel. The two legs share no on-chain id, so we correlate the
// devnet leg by querying the relevant owner's devnet ATA for an escrow-program
// transaction whose ZUSD balance delta matches the action amount. Volumes are
// low, so amount+escrow matching is unambiguous in practice.

export interface DevnetLeg {
  signature: string;
  blockTime: number | null;
}

const ESCROW = ESCROW_PROGRAM as string;

// Cache found legs (owner+amount → signature). A leg is immutable once it lands,
// so this makes reopening the same deposit/withdraw instant. We don't cache
// misses, so a still-pending release is re-checked on the next open.
const legCache = new Map<string, DevnetLeg>();

export async function findDevnetLeg(owner: string, amountUi: number, fresh = false): Promise<DevnetLeg | null> {
  const key = `${owner}:${amountUi}`;
  const hit = legCache.get(key);
  if (hit && !fresh) return hit;
  const ata = await devnetZusdAta(owner as never);
  let sigs: readonly { signature: string; blockTime: bigint | null }[];
  try {
    sigs = await devnetRpc.getSignaturesForAddress(ata, { limit: 20 }).send();
  } catch {
    return null;
  }
  for (const s of sigs) {
    let tx: unknown;
    try {
      tx = await devnetRpc
        .getTransaction(s.signature as never, {
          maxSupportedTransactionVersion: 0,
          encoding: 'jsonParsed',
          commitment: 'confirmed',
        })
        .send();
    } catch {
      continue;
    }
    type Bal = { owner?: string; uiTokenAmount: { amount: string } };
    const t = tx as {
      meta?: { preTokenBalances?: Bal[]; postTokenBalances?: Bal[] };
      transaction?: { message?: { instructions?: { programId?: string }[] } };
    } | null;
    if (!t) continue;
    const involvesEscrow = (t.transaction?.message?.instructions ?? []).some((i) => i.programId === ESCROW);
    if (!involvesEscrow) continue;
    // Use the raw base-unit `amount` string (kit returns uiAmount as a bigint).
    const ui = (b?: Bal) => Number(b?.uiTokenAmount.amount ?? 0) / 10 ** ZUSD_DECIMALS;
    const pre = ui((t.meta?.preTokenBalances ?? []).find((b) => b.owner === owner));
    const post = ui((t.meta?.postTokenBalances ?? []).find((b) => b.owner === owner));
    if (Math.abs(Math.abs(post - pre) - amountUi) < 1e-6) {
      const leg = { signature: s.signature, blockTime: s.blockTime != null ? Number(s.blockTime) : null };
      legCache.set(key, leg);
      return leg;
    }
  }
  return null;
}
