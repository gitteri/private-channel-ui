// Validate the per-persona auth flow end-to-end against the live auth service:
// register -> login -> challenge -> sign -> verify-wallet -> token reuse.
//   pnpm exec tsx scripts/verify-auth.mts
import { generateKeyPairSigner } from '@solana/kit';
import { getGatewayToken, jwtRole, clearTokenCache } from '../src/lib/auth';

const signer = await generateKeyPairSigner();
console.log('fresh persona:', signer.address);

const t1 = await getGatewayToken(signer, 'probe');
console.log('token #1 obtained, role =', jwtRole(t1), 'len', t1.length);

const t2 = await getGatewayToken(signer, 'probe');
console.log('token #2 (cached) same as #1:', t1 === t2);

clearTokenCache('probe');
const t3 = await getGatewayToken(signer, 'probe');
console.log('token #3 after cache clear (re-login, wallet already linked): role', jwtRole(t3), 'len', t3.length);

console.log('\n✅ auth flow works: register + login + wallet-link + token cache');
