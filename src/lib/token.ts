import type { Address, Rpc, SolanaRpcApi } from '@solana/kit';
import { findAssociatedTokenPda } from '@solana-program/token';
import {
  ZUSD_MINT,
  ZUSD_DECIMALS,
  LEGACY_TOKEN_PROGRAM,
  TOKEN_2022_PROGRAM,
} from '../config';

// ATA derivation is the same algorithm for both token programs (the token
// program id is one of the seeds), so we reuse findAssociatedTokenPda and just
// pass the right program. Channel = legacy SPL Token; devnet = Token-2022.

export async function channelZusdAta(owner: Address): Promise<Address> {
  const [ata] = await findAssociatedTokenPda({
    owner,
    mint: ZUSD_MINT,
    tokenProgram: LEGACY_TOKEN_PROGRAM,
  });
  return ata;
}

export async function devnetZusdAta(owner: Address): Promise<Address> {
  const [ata] = await findAssociatedTokenPda({
    owner,
    mint: ZUSD_MINT,
    tokenProgram: TOKEN_2022_PROGRAM,
  });
  return ata;
}

// Returns the UI balance (or 0 if the ATA doesn't exist yet).
export async function fetchZusdBalance(rpc: Rpc<SolanaRpcApi>, ata: Address): Promise<number> {
  try {
    const res = await rpc.getTokenAccountBalance(ata).send();
    return Number(res.value.uiAmount ?? 0);
  } catch {
    return 0; // account not found / not created yet
  }
}

export function formatZusd(amount: number): string {
  return amount.toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: ZUSD_DECIMALS,
  });
}
