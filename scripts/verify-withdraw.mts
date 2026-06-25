// Verify the full withdraw round-trip: fund a fresh user in-channel, then
// withdraw back to devnet (burn in-channel -> operator releases Token-2022).
//   pnpm exec tsx scripts/verify-withdraw.mts
import { readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { createKeyPairSignerFromBytes, generateKeyPairSigner } from '@solana/kit';
import { issueZusd, fundUser, transferInChannel, withdrawToDevnet } from '../src/lib/actions';
import { channelRpc, devnetRpc } from '../src/rpc';
import { channelZusdAta, devnetZusdAta, fetchZusdBalance } from '../src/lib/token';

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function wait(
  rpc: typeof channelRpc,
  ataOwner: string,
  kind: 'channel' | 'devnet',
  want: number,
  label: string,
): Promise<boolean> {
  const ata = kind === 'channel' ? await channelZusdAta(ataOwner as never) : await devnetZusdAta(ataOwner as never);
  for (let i = 0; i < 30; i++) {
    const bal = await fetchZusdBalance(rpc, ata);
    console.log(`    [t+${i * 2}s] ${label} ${kind} = ${bal} ZUSD`);
    if (bal >= want) return true;
    await sleep(2000);
  }
  return false;
}

const admin = await createKeyPairSignerFromBytes(
  Uint8Array.from(JSON.parse(readFileSync(`${homedir()}/.config/solana/id.json`, 'utf8')) as number[]),
);
const user = await generateKeyPairSigner();
console.log('admin/operator:', admin.address);
console.log('user:          ', user.address);

console.log('\n[1] mint 1000 ZUSD to operator (devnet):', await issueZusd(admin, 1000));
console.log('\n[2] deposit 500 to operator channel:', await fundUser(admin, admin.address, 500));
if (!(await wait(channelRpc, admin.address, 'channel', 500, 'operator'))) throw new Error('operator channel not credited');

console.log('\n[3] fund user 200 in-channel:', await transferInChannel(admin, user.address, 200));
if (!(await wait(channelRpc, user.address, 'channel', 200, 'user'))) throw new Error('user channel not credited');

console.log('\n[4] user withdraws 120 back to devnet (burn sig):', await withdrawToDevnet(user, admin, 120));
console.log('    waiting for operator release to devnet…');
const released = await wait(devnetRpc, user.address, 'devnet', 120, 'user');

const chRemaining = await fetchZusdBalance(channelRpc, await channelZusdAta(user.address as never));
console.log(`\n    user channel balance after withdraw: ${chRemaining} ZUSD (expect ~80)`);

if (released) {
  console.log('\n✅ withdraw round-trip works: in-channel burn -> operator release -> devnet Token-2022 credit');
} else {
  console.log('\n⚠️  devnet release not observed within timeout');
}
