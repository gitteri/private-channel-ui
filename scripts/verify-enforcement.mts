// Verify enforced per-key auth end-to-end (ctx-based client API):
//  - unauthed account-gated read is rejected
//  - a user token reads its OWN account but is 403 on another's
//  - getTransaction is operator-only (user 403, operator ok)
//  - operator token reads any account; both feeds load
//   pnpm exec tsx scripts/verify-enforcement.mts
import { readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { createKeyPairSignerFromBytes, generateKeyPairSigner } from '@solana/kit';
import { getGatewayToken, jwtRole } from '../src/lib/auth';
import {
  gatewayCall,
  getTransaction,
  getTokenAccountBalanceAuthed,
  getSignaturesForAddress,
  type AuthCtx,
} from '../src/lib/gatewayRpc';
import { channelZusdAta } from '../src/lib/token';
import { issueZusd, fundUser, transferInChannel } from '../src/lib/actions';
import { fetchUserActivity, fetchAdminActivity } from '../src/lib/feed';

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const ok = (b: boolean, msg: string) => console.log(`${b ? '✅' : '❌'} ${msg}`);
async function expectThrow(label: string, fn: () => Promise<unknown>) {
  try {
    await fn();
    ok(false, `${label} (expected rejection, but it succeeded)`);
  } catch (e) {
    ok(true, `${label} → ${(e instanceof Error ? e.message : String(e)).slice(0, 70)}`);
  }
}

const admin = await createKeyPairSignerFromBytes(
  Uint8Array.from(JSON.parse(readFileSync(`${homedir()}/.config/solana/id.json`, 'utf8')) as number[]),
);
const user = await generateKeyPairSigner();
const adminCtx: AuthCtx = { signer: admin, personaId: 'admin' };
const userCtx: AuthCtx = { signer: user, personaId: 'spain' };
const adminAta = await channelZusdAta(admin.address);
const userAta = await channelZusdAta(user.address);

const adminToken = await getGatewayToken(admin, 'admin');
if ((await getTokenAccountBalanceAuthed(adminAta, adminCtx)) < 5) {
  await issueZusd(admin, 50);
  await fundUser(admin, admin.address, 50);
  for (let i = 0; i < 20 && (await getTokenAccountBalanceAuthed(adminAta, adminCtx)) < 5; i++) await sleep(2000);
}
await transferInChannel(admin, user.address, 3);
for (let i = 0; i < 20 && (await getTokenAccountBalanceAuthed(userAta, adminCtx)) < 3; i++) await sleep(2000);

const userToken = await getGatewayToken(user, 'spain');
console.log('\nadmin role:', jwtRole(adminToken), ' user role:', jwtRole(userToken), '\n');

await expectThrow('unauthed getTokenAccountBalance rejected', () =>
  gatewayCall('getTokenAccountBalance', [userAta], undefined),
);
const ownBal = await getTokenAccountBalanceAuthed(userAta, userCtx);
ok(ownBal >= 3, `user reads OWN channel balance with own token (${ownBal} ZUSD)`);
await expectThrow('user reading admin account is forbidden', () =>
  gatewayCall('getTokenAccountBalance', [adminAta], userToken),
);

const sigs = await getSignaturesForAddress(userAta, userCtx, 1);
const sig = sigs[0]?.signature;
if (sig) {
  await expectThrow('user getTransaction forbidden (operator-only)', () =>
    gatewayCall('getTransaction', [sig, { maxSupportedTransactionVersion: 0 }], userToken),
  );
  ok(!!(await getTransaction(sig, adminCtx)), 'operator getTransaction succeeds');
}

ok((await fetchUserActivity(user, 'spain')).length > 0, 'user feed loads with own token');
ok((await fetchAdminActivity(admin, [admin.address, user.address])).length > 0, 'admin feed loads (operator token)');
console.log('\nDone.');
