// Verify the operator-channel funding model + in-channel transfer.
//   pnpm exec tsx scripts/verify-transfer.mts
import { readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { createKeyPairSignerFromBytes, generateKeyPairSigner } from '@solana/kit';
import { issueZusd, fundUser, transferInChannel } from '../src/lib/actions';
import { channelRpc } from '../src/rpc';
import { channelZusdAta, fetchZusdBalance } from '../src/lib/token';

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
async function waitChannel(owner: string, want: number, label: string): Promise<boolean> {
  const ata = await channelZusdAta(owner as never);
  for (let i = 0; i < 30; i++) {
    const bal = await fetchZusdBalance(channelRpc, ata);
    console.log(`    [t+${i * 2}s] ${label} channel = ${bal} ZUSD`);
    if (bal >= want) return true;
    await sleep(2000);
  }
  return false;
}

const admin = await createKeyPairSignerFromBytes(
  Uint8Array.from(JSON.parse(readFileSync(`${homedir()}/.config/solana/id.json`, 'utf8')) as number[]),
);
const user = await generateKeyPairSigner();
console.log('operator:', admin.address);
console.log('user:    ', user.address);

console.log('\n[1] mint 1000 ZUSD to operator (devnet):', await issueZusd(admin, 1000));
console.log('\n[2] deposit 500 to OPERATOR channel (recipient = operator):', await fundUser(admin, admin.address, 500));
console.log('    waiting for operator channel credit…');
if (!(await waitChannel(admin.address, 500, 'operator'))) throw new Error('operator channel not credited');

console.log('\n[3] in-channel transfer 100 operator → user:', await transferInChannel(admin, user.address, 100));
if (await waitChannel(user.address, 100, 'user')) {
  console.log('\n✅ mint → deposit-to-operator-channel → in-channel fund-user works end-to-end');
} else {
  console.log('\n⚠️  user not credited');
}
