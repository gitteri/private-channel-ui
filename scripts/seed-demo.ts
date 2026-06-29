// One-off: pre-fund the deterministic demo personas and seed a little
// cross-persona activity so any visitor opening the deployed app sees a
// populated, shared showcase instead of empty 0-balance phones.
//
//   npx tsx --env-file=.env scripts/seed-demo.ts
//
// Idempotent-ish: safe to re-run. It mints fresh ZUSD to the admin and deposits
// again, so re-running tops everyone up rather than resetting.
import { loadPersonaSigners } from '../src/lib/wallets';
import { issueZusd, fundUser, transferInChannel } from '../src/lib/actions';
import { USER_PERSONAS } from '../src/config';

const FUND_EACH = 1000;
const ISSUE_TOTAL = FUND_EACH * USER_PERSONAS.length + 2000; // leave a buffer in the admin ATA

function sleep(ms: number) {
  return new Promise((r) => setTimeout(r, ms));
}

const signers = await loadPersonaSigners();
const admin = signers.admin;

console.log('admin (mint authority):', admin.address);
for (const p of USER_PERSONAS) console.log(`persona ${p.id.padEnd(7)} ->`, signers[p.id].address);

console.log(`\nissuing ${ISSUE_TOTAL} ZUSD to admin...`);
console.log('  issue sig:', await issueZusd(admin, ISSUE_TOTAL));

console.log(`\nfunding ${FUND_EACH} ZUSD into the channel for each persona...`);
for (const p of USER_PERSONAS) {
  const sig = await fundUser(admin, signers[p.id].address, FUND_EACH);
  console.log(`  fund ${p.id.padEnd(7)} sig:`, sig);
}

// The operator credits the channel balance only after the devnet deposit
// finalizes (~15-30s) and it mints the legacy channel representation. Wait
// before seeding transfers, which require a live channel balance.
console.log('\nwaiting 50s for deposits to finalize and the operator to credit channel balances...');
await sleep(50_000);

const flows: Array<[string, string, number]> = [
  ['usa', 'france', 150],
  ['france', 'spain', 75],
  ['spain', 'usa', 50],
];

console.log('\nseeding cross-persona transfers...');
for (const [from, to, amt] of flows) {
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const sig = await transferInChannel(signers[from], signers[to].address, amt);
      console.log(`  ${from} -> ${to} ${amt}: ${sig}`);
      break;
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      console.log(`  ${from} -> ${to} ${amt} attempt ${attempt} failed: ${msg}`);
      if (attempt < 3) await sleep(15_000);
    }
  }
}

console.log('\ndone.');
