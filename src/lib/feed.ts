import { getBase58Decoder, type KeyPairSigner, type Address } from '@solana/kit';
import {
  getSignaturesForAddress,
  getTransaction,
  gatewayAuthedCall,
  type SignatureInfo,
  type AuthCtx,
} from './gatewayRpc';
import { channelZusdAta } from './token';
import { ZUSD_MINT, ZUSD_DECIMALS, type PersonaId } from '../config';

export interface ActivityItem {
  signature: string;
  blockTime: number | null;
  type: 'transfer' | 'withdraw' | 'other';
  amount: number | null;
  from: string | null;
  to: string | null;
  failed: boolean;
}

// getSignaturesForAddress returns the memo as e.g. "[44] ZUSD|transfer|..." —
// strip any leading "[len] " framing and parse our pipe-delimited payload.
function parseMemo(memo: string | null): { kind: string; amount: number; from: string; to: string } | null {
  if (!memo) return null;
  const at = memo.indexOf('ZUSD|');
  if (at < 0) return null;
  const parts = memo.slice(at).split('|');
  if (parts.length < 5) return null;
  const amount = parseFloat(parts[2]);
  return { kind: parts[1], amount: Number.isFinite(amount) ? amount : 0, from: parts[3], to: parts[4] };
}

function toItem(s: SignatureInfo): ActivityItem {
  const m = parseMemo(s.memo);
  if (!m) {
    return { signature: s.signature, blockTime: s.blockTime, type: 'other', amount: null, from: null, to: null, failed: !!s.err };
  }
  return {
    signature: s.signature,
    blockTime: s.blockTime,
    type: m.kind === 'withdraw' ? 'withdraw' : 'transfer',
    amount: m.amount,
    from: m.from,
    to: m.to,
    failed: !!s.err,
  };
}

const byNewest = (a: ActivityItem, b: ActivityItem) => (b.blockTime ?? 0) - (a.blockTime ?? 0);

interface ParsedInstruction {
  program?: string;
  parsed?: { type?: string; info?: Record<string, unknown> } | string;
}

const baseToUi = (raw: unknown): number => Number(raw ?? 0) / 10 ** ZUSD_DECIMALS;

// Resolve a token account (ATA) to its owner wallet. Known persona ATAs come
// from the passed map; anything else (e.g. an external/test wallet) is looked up
// once via getAccountInfo and cached, so transfers to non-persona accounts still
// show a real counterparty instead of a blank.
// The SPL token account layout stores the owner wallet at bytes 32..64. The
// gateway returns getAccountInfo as base64 (it ignores jsonParsed), so decode
// the owner out of the raw account data.
function ownerFromTokenAccount(base64Data: string): string | null {
  try {
    const bin = atob(base64Data);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    if (bytes.length < 64) return null;
    return getBase58Decoder().decode(bytes.slice(32, 64));
  } catch {
    return null;
  }
}

const ataOwnerCache = new Map<string, string | null>();
async function ataOwner(ata: string, ctx: AuthCtx, known: Map<string, string>): Promise<string | null> {
  const hit = known.get(ata);
  if (hit) return hit;
  if (ataOwnerCache.has(ata)) return ataOwnerCache.get(ata) ?? null;
  const acc = await gatewayAuthedCall<{ value?: { data?: [string, string] } }>(ctx, 'getAccountInfo', [
    ata,
    { encoding: 'base64' },
  ]).catch(() => null);
  const data = acc?.value?.data;
  const owner = Array.isArray(data) ? ownerFromTokenAccount(data[0]) : null;
  ataOwnerCache.set(ata, owner);
  return owner;
}

// Decode a channel transaction from its parsed SPL-token instructions. Requires
// an operator token (getTransaction is operator-only). The channel read-node
// doesn't populate token balances, but it does return jsonParsed instructions,
// so we read transfer/mintTo/burn directly. ATAs are mapped back to their owner
// via the known persona set. Used to fill in memo-less entries: operator mints
// (deposit credits), burns, and pre-memo transfers.
async function decodeChannelTx(
  signature: string,
  ctx: AuthCtx,
  ataToOwner: Map<string, string>,
): Promise<Partial<ActivityItem> | null> {
  const tx = (await getTransaction(signature, ctx).catch(() => null)) as
    | { transaction?: { message?: { instructions?: ParsedInstruction[] } } }
    | null;
  const ixs = tx?.transaction?.message?.instructions ?? [];
  const mint = ZUSD_MINT as string;
  for (const ix of ixs) {
    if (ix.program !== 'spl-token' || typeof ix.parsed !== 'object' || !ix.parsed) continue;
    const { type, info } = ix.parsed;
    if (!info || (info.mint && info.mint !== mint)) continue;
    const ownerOf = (ata: unknown) => ataOwner(String(ata), ctx, ataToOwner);
    if (type === 'transfer' || type === 'transferChecked') {
      const amount = baseToUi((info.tokenAmount as { amount?: string })?.amount ?? info.amount);
      return { type: 'transfer', amount, from: String(info.authority ?? '') || null, to: await ownerOf(info.destination) };
    }
    if (type === 'mintTo' || type === 'mintToChecked') {
      return { type: 'transfer', amount: baseToUi(info.amount), from: null, to: await ownerOf(info.account) };
    }
    if (type === 'burn' || type === 'burnChecked') {
      return { type: 'withdraw', amount: baseToUi(info.amount), from: await ownerOf(info.account), to: null };
    }
  }
  return null;
}

// Operator-side enrichment: decode the memo-less ("other") entries via
// getTransaction so the admin/explorer views show real sender/receiver/amount
// instead of blanks. Runs only for the handful that lack a memo.
async function enrichOperatorItems(
  items: ActivityItem[],
  ctx: AuthCtx,
  ataToOwner: Map<string, string>,
): Promise<ActivityItem[]> {
  return Promise.all(
    items.map(async (it) => {
      if (it.type !== 'other' || it.failed) return it;
      const decoded = await decodeChannelTx(it.signature, ctx, ataToOwner);
      return decoded ? { ...it, ...decoded } : it;
    }),
  );
}

// A single persona's own activity, fetched with that persona's own token. The
// gateway scopes getSignaturesForAddress to accounts the token owns, so this is
// genuinely per-key: a persona can only read its own channel ATA's history.
export async function fetchUserActivity(signer: KeyPairSigner, personaId: PersonaId): Promise<ActivityItem[]> {
  const ctx: AuthCtx = { signer, personaId };
  const ata = await channelZusdAta(signer.address);
  const sigs = await getSignaturesForAddress(ata, ctx, 25);
  // Users can't getTransaction (operator-only), so memo-less entries can't be
  // decoded; drop them rather than show blank rows.
  return sigs.map(toItem).filter((i) => i.type !== 'other').sort(byNewest);
}

// All activity across the given accounts, fetched with the admin's operator
// token (which bypasses the per-account ownership scope), deduped by signature.
export async function fetchAdminActivity(adminSigner: KeyPairSigner, owners: Address[]): Promise<ActivityItem[]> {
  const ctx: AuthCtx = { signer: adminSigner, personaId: 'admin' };
  const atas = await Promise.all(owners.map((o) => channelZusdAta(o)));
  const ataToOwner = new Map<string, string>(atas.map((a, i) => [a as string, owners[i] as string]));
  const lists = await Promise.all(atas.map((a) => getSignaturesForAddress(a, ctx, 25).catch(() => [])));
  const seen = new Map<string, SignatureInfo>();
  for (const s of lists.flat()) seen.set(s.signature, s);
  const items = [...seen.values()].map(toItem).sort(byNewest);
  const enriched = await enrichOperatorItems(items, ctx, ataToOwner);
  // Drop anything still undecodable (e.g. tree rotations / system txs) so the
  // ledger never shows blank rows.
  return enriched.filter((i) => i.type !== 'other');
}
