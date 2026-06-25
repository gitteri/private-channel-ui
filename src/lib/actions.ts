import {
  some,
  none,
  address,
  getProgramDerivedAddress,
  type Address,
  type Instruction,
  type KeyPairSigner,
} from '@solana/kit';
import {
  getCreateAssociatedTokenIdempotentInstructionAsync,
  getMintToInstruction,
} from '@solana-program/token-2022';
import {
  getCreateAssociatedTokenIdempotentInstructionAsync as getLegacyCreateAtaIdempotent,
  getTransferCheckedInstruction as getLegacyTransferChecked,
} from '@solana-program/token';
import { getDepositInstructionAsync } from '../clients/escrow';
import { getWithdrawFundsInstructionAsync } from '../clients/withdraw';
import { ZUSD_MINT, ZUSD_DECIMALS, ESCROW_INSTANCE, ESCROW_PROGRAM, TOKEN_2022_PROGRAM, ATA_PROGRAM } from '../config';
import { devnetRpc, channelRpc } from '../rpc';
import { devnetZusdAta, channelZusdAta } from './token';
import { sendInstructions, toBaseUnits } from './tx';

// SPL Memo program (allowlisted in-channel). A memo on each in-channel transfer
// lets a user's feed show amount + counterparty straight from
// getSignaturesForAddress, without getTransaction (which is operator-only).
const MEMO_PROGRAM = address('MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr');

export function memoInstruction(text: string): Instruction {
  return { programAddress: MEMO_PROGRAM, accounts: [], data: new TextEncoder().encode(text) };
}

// Compact, pipe-delimited so getSignaturesForAddress's memo field is parseable.
export function encodeTransferMemo(kind: 'transfer' | 'withdraw', uiAmount: number, from: Address, to: Address): string {
  return `ZUSD|${kind}|${uiAmount}|${from}|${to}`;
}

// Admin issues ZUSD (Token-2022 mintTo) into its own devnet treasury ATA.
export async function issueZusd(admin: KeyPairSigner, uiAmount: number): Promise<string> {
  const ata = await devnetZusdAta(admin.address);
  const createAta = await getCreateAssociatedTokenIdempotentInstructionAsync({
    payer: admin,
    owner: admin.address,
    mint: ZUSD_MINT,
  });
  const mintTo = getMintToInstruction({
    mint: ZUSD_MINT,
    token: ata,
    mintAuthority: admin,
    amount: toBaseUnits(uiAmount),
  });
  return sendInstructions(devnetRpc, admin, [createAta, mintTo]);
}

// The escrow program's event-authority PDA. The vendored TS client hardcodes the
// canonical program's PDA as a stale default, so we derive + pass it explicitly
// (config-driven, robust to program-id changes).
let eventAuthorityCache: Address | null = null;
async function escrowEventAuthority(): Promise<Address> {
  if (!eventAuthorityCache) {
    const [pda] = await getProgramDerivedAddress({
      programAddress: ESCROW_PROGRAM,
      seeds: [new TextEncoder().encode('event_authority')],
    });
    eventAuthorityCache = pda;
  }
  return eventAuthorityCache;
}

// Admin deposits its ZUSD into the escrow with recipient = a user, which the
// operator credits to that user's channel balance. Token-2022 on the devnet side.
export async function fundUser(admin: KeyPairSigner, recipient: Address, uiAmount: number): Promise<string> {
  const ix = await getDepositInstructionAsync({
    payer: admin,
    user: admin,
    instance: ESCROW_INSTANCE,
    mint: ZUSD_MINT,
    amount: toBaseUnits(uiAmount),
    recipient: some(recipient),
    tokenProgram: TOKEN_2022_PROGRAM,
    associatedTokenProgram: ATA_PROGRAM,
    eventAuthority: await escrowEventAuthority(),
    privateChannelEscrowProgram: ESCROW_PROGRAM,
  });
  return sendInstructions(devnetRpc, admin, [ix]);
}

// In-channel transfer of ZUSD (legacy SPL Token) via the gateway. Used both for
// operator → user funding and user → user transfers. Gasless (the channel
// synthesizes the fee payer), and the destination channel ATA is created
// idempotently (ATA + System programs are allowlisted in-channel).
export async function transferInChannel(from: KeyPairSigner, to: Address, uiAmount: number): Promise<string> {
  const toAta = await channelZusdAta(to);
  const fromAta = await channelZusdAta(from.address);
  const createDest = await getLegacyCreateAtaIdempotent({ payer: from, owner: to, mint: ZUSD_MINT });
  const transfer = getLegacyTransferChecked({
    source: fromAta,
    mint: ZUSD_MINT,
    destination: toAta,
    authority: from,
    amount: toBaseUnits(uiAmount),
    decimals: ZUSD_DECIMALS,
  });
  const memo = memoInstruction(encodeTransferMemo('transfer', uiAmount, from.address, to));
  return sendInstructions(channelRpc, from, [createDest, transfer, memo]);
}

// User withdraws ZUSD out of the channel back to devnet. The withdraw program
// burns the user's legacy channel ZUSD in-channel (gasless) and emits an event;
// the operator then releases the equivalent Token-2022 ZUSD from the escrow to
// the user's devnet ATA. The escrow's release validates that destination ATA
// exists but does not create it, and personas hold no devnet SOL, so the admin
// (issuer) sponsors an idempotent create of it on devnet first. Returns the
// in-channel burn signature.
export async function withdrawToDevnet(
  user: KeyPairSigner,
  admin: KeyPairSigner,
  uiAmount: number,
): Promise<string> {
  const createDevnetAta = await getCreateAssociatedTokenIdempotentInstructionAsync({
    payer: admin,
    owner: user.address,
    mint: ZUSD_MINT,
  });
  await sendInstructions(devnetRpc, admin, [createDevnetAta]);

  const burn = await getWithdrawFundsInstructionAsync({
    user,
    mint: ZUSD_MINT,
    amount: toBaseUnits(uiAmount),
    destination: none(),
  });
  const memo = memoInstruction(encodeTransferMemo('withdraw', uiAmount, user.address, user.address));
  return sendInstructions(channelRpc, user, [burn, memo]);
}
