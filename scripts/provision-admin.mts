// Provision the admin auth account (deterministic creds + wallet link).
//   pnpm exec tsx scripts/provision-admin.mts
import { readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { createKeyPairSignerFromBytes } from '@solana/kit';
import { getGatewayToken, jwtRole, clearTokenCache } from '../src/lib/auth';

const admin = await createKeyPairSignerFromBytes(
  Uint8Array.from(JSON.parse(readFileSync(`${homedir()}/.config/solana/id.json`, 'utf8')) as number[]),
);
clearTokenCache('admin');
const token = await getGatewayToken(admin, 'admin');
console.log('admin address :', admin.address);
console.log('auth username :', `spc_admin_${admin.address.slice(0, 8).toLowerCase()}`);
console.log('token role    :', jwtRole(token));
