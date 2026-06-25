import { USER_PERSONAS } from '../config';
import type { PersonaSigners } from './wallets';
import type { ActivityItem } from './feed';

// Resolve a base58 address to a friendly label (Treasury / persona name / short).
export function nameForAddress(addr: string | null, signers: PersonaSigners): string {
  if (!addr) return '—';
  if (addr === signers.admin.address) return 'Treasury';
  const p = USER_PERSONAS.find((x) => signers[x.id].address === addr);
  if (p) return p.name;
  return `${addr.slice(0, 4)}…${addr.slice(-4)}`;
}

// Source/destination labels for an activity row. A null sender on a transfer is
// an operator mint (a deposit credit); a withdraw goes out to devnet.
export function fromLabel(item: ActivityItem, signers: PersonaSigners): string {
  if (item.type !== 'withdraw' && !item.from) return 'Deposit';
  return nameForAddress(item.from, signers);
}

export function toLabel(item: ActivityItem, signers: PersonaSigners): string {
  if (item.type === 'withdraw') return 'devnet';
  return nameForAddress(item.to, signers);
}

export function formatRelTime(blockTime: number | null): string {
  if (!blockTime) return '';
  const secs = Math.max(0, Math.floor(Date.now() / 1000) - blockTime);
  if (secs < 60) return `${secs}s ago`;
  const mins = Math.floor(secs / 60);
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return `${Math.floor(hrs / 24)}d ago`;
}
