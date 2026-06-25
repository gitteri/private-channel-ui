// Verify memo'd transfers land in the feed: fund a user, user sends, then read
// each side's activity via its own token.
//   pnpm exec tsx scripts/verify-feed.mts
import { readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { createKeyPairSignerFromBytes, generateKeyPairSigner } from '@solana/kit';
import { issueZusd, fundUser, transferInChannel } from '../src/lib/actions';
import { channelRpc } from '../src/rpc';
import { channelZusdAta, fetchZusdBalance } from '../src/lib/token';
import { fetchUserActivity } from '../src/lib/feed';

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
async function waitCh(owner: string, want: number) {
  const ata = await channelZusdAta(owner as never);
  for (let i = 0; i < 25; i++) {
    if ((await fetchZusdBalance(channelRpc, ata)) >= want) return;
    await sleep(2000);
  }
}

const admin = await createKeyPairSignerFromBytes(
  Uint8Array.from(JSON.parse(readFileSync(`${homedir()}/.config/solana/id.json`, 'utf8')) as number[]),
);
const hugo = await generateKeyPairSigner();
console.log('admin:', admin.address, '\nhugo: ', hugo.address);

const op = await fetchZusdBalance(channelRpc, await channelZusdAta(admin.address as never));
if (op < 30) {
  await issueZusd(admin, 100);
  await fundUser(admin, admin.address, 100);
  await waitCh(admin.address, 30);
}
console.log('\nfund hugo 25 (admin -> hugo, memo transfer):', await transferInChannel(admin, hugo.address, 25));
await waitCh(hugo.address, 25);
console.log('hugo sends 10 back to admin (memo transfer):', await transferInChannel(hugo, admin.address, 10));
await sleep(4000);

console.log('\n--- hugo activity (his own token, scoped to his ATA) ---');
const items = await fetchUserActivity(hugo, 'france');
for (const it of items) {
  const dir = it.type === 'withdraw' ? 'withdraw' : it.from === hugo.address ? `sent -> ${it.to?.slice(0, 6)}` : `recv <- ${it.from?.slice(0, 6)}`;
  console.log(`  ${it.type.padEnd(8)} ${String(it.amount ?? '?').padStart(5)} ZUSD  ${dir}  ${it.signature.slice(0, 8)}`);
}
if (items.some((i) => i.type === 'transfer' && i.amount)) {
  console.log('\n✅ feed shows memo-decoded transfers via the persona’s own token');
} else {
  console.log('\n⚠️  no decoded transfers in feed');
}
