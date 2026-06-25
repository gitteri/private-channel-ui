// Verify the admin can unwind its own channel reserves back to the devnet
// treasury via the same withdraw mechanism.
//   pnpm exec tsx scripts/verify-admin-withdraw.mts
import { readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { createKeyPairSignerFromBytes } from '@solana/kit';
import { issueZusd, fundUser, withdrawToDevnet } from '../src/lib/actions';
import { channelRpc, devnetRpc } from '../src/rpc';
import { channelZusdAta, devnetZusdAta, fetchZusdBalance } from '../src/lib/token';

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

const admin = await createKeyPairSignerFromBytes(
  Uint8Array.from(JSON.parse(readFileSync(`${homedir()}/.config/solana/id.json`, 'utf8')) as number[]),
);
const chAta = await channelZusdAta(admin.address);
const dvAta = await devnetZusdAta(admin.address);
console.log('admin:', admin.address);

let channel = await fetchZusdBalance(channelRpc, chAta);
if (channel < 50) {
  console.log('topping up channel reserves: issue 200 + deposit 200');
  await issueZusd(admin, 200);
  await fundUser(admin, admin.address, 200);
  for (let i = 0; i < 20 && channel < 50; i++) {
    await sleep(2000);
    channel = await fetchZusdBalance(channelRpc, chAta);
  }
}
const chBefore = await fetchZusdBalance(channelRpc, chAta);
const dvBefore = await fetchZusdBalance(devnetRpc, dvAta);
console.log(`before: channel=${chBefore} devnet=${dvBefore}`);

console.log('\nadmin withdraws 50 -> devnet (burn sig):', await withdrawToDevnet(admin, admin, 50));
let dvAfter = dvBefore;
for (let i = 0; i < 25; i++) {
  await sleep(2000);
  dvAfter = await fetchZusdBalance(devnetRpc, dvAta);
  console.log(`  [t+${i * 2}s] devnet=${dvAfter}`);
  if (dvAfter >= dvBefore + 50) break;
}
const chAfter = await fetchZusdBalance(channelRpc, chAta);
console.log(`\nafter: channel=${chAfter} (expect ${chBefore - 50}) devnet=${dvAfter} (expect ${dvBefore + 50})`);
if (dvAfter >= dvBefore + 50 && chAfter <= chBefore - 50 + 0.0001) {
  console.log('\n✅ admin self-withdraw works: channel reserves -> devnet treasury');
} else {
  console.log('\n⚠️  admin withdraw not fully confirmed');
}
