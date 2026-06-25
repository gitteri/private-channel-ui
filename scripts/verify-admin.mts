// Headless verification of the admin issue + fund flow against the live stack.
//   pnpm exec tsx scripts/verify-admin.mts
import { readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { createKeyPairSignerFromBytes, generateKeyPairSigner } from '@solana/kit';
import { issueZusd, fundUser } from '../src/lib/actions';
import { channelRpc } from '../src/rpc';
import { channelZusdAta, fetchZusdBalance } from '../src/lib/token';

const adminBytes = Uint8Array.from(
  JSON.parse(readFileSync(`${homedir()}/.config/solana/id.json`, 'utf8')) as number[],
);
const admin = await createKeyPairSignerFromBytes(adminBytes);
console.log('admin (treasury):', admin.address);

console.log('\n[1] issuing 1000 ZUSD to treasury…');
console.log('    mint tx:', await issueZusd(admin, 1000));

const recipient = await generateKeyPairSigner();
console.log('\n[2] funding throwaway recipient', recipient.address, 'with 100 ZUSD…');

// DRY: dump the resolved deposit instruction accounts to debug program-id mismatch.
{
  const { some } = await import('@solana/kit');
  const { getDepositInstructionAsync } = await import('../src/clients/escrow');
  const { ZUSD_MINT, ESCROW_INSTANCE, TOKEN_2022_PROGRAM, ATA_PROGRAM } = await import('../src/config');
  const ix = await getDepositInstructionAsync({
    payer: admin, user: admin, instance: ESCROW_INSTANCE, mint: ZUSD_MINT,
    amount: 1n, recipient: some(recipient.address),
    tokenProgram: TOKEN_2022_PROGRAM, associatedTokenProgram: ATA_PROGRAM,
  });
  const roles = ['payer', 'user', 'instance', 'mint', 'allowed_mint', 'user_ata', 'instance_ata', 'system_program', 'token_program', 'associated_token_program', 'event_authority', 'program'];
  console.log('    programAddress:', ix.programAddress);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  (ix.accounts as any[]).forEach((a, i) => console.log(`      [${i}] ${roles[i] ?? '?'} = ${a.address} role=${a.role}`));
}

console.log('    deposit tx:', await fundUser(admin, recipient.address, 100));

const ata = await channelZusdAta(recipient.address);
console.log('\n[3] polling recipient channel balance (ATA', ata, ')…');
let credited = false;
for (let i = 0; i < 30; i++) {
  const bal = await fetchZusdBalance(channelRpc, ata);
  console.log(`    [t+${i * 2}s] channel balance = ${bal} ZUSD`);
  if (bal > 0) {
    console.log('\n✅ operator credited the recipient in the channel — issue + fund works end-to-end');
    credited = true;
    break;
  }
  await new Promise((r) => setTimeout(r, 2000));
}
if (!credited) console.log('\n⚠️  not credited within 60s — check operator logs');
