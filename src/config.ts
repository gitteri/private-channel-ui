import { address, type Address } from '@solana/kit';

// ── Deployment constants (devnet + our SPC stack) ──────────────────────────────
// Vite's import.meta.env in the browser; fall back to process.env under node
// (headless scripts run with `tsx --env-file=.env` so they pick up the same
// VITE_ vars, e.g. the devnet RPC, instead of the rate-limited public endpoint).
const nodeEnv = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env;
const env: Record<string, string | undefined> =
  (import.meta as unknown as { env?: Record<string, string | undefined> }).env ?? nodeEnv ?? {};

export const DEVNET_RPC: string = env.VITE_DEVNET_RPC ?? 'https://api.devnet.solana.com';
// SPC gateway (channel). The browser calls it directly; account-gated reads
// (balances, signatures) require a Bearer token once enforcement is on.
export const GATEWAY_RPC: string = env.VITE_GATEWAY_RPC ?? 'http://34.67.242.108:8899';
// SPC auth service: per-persona login + wallet verification → gateway JWT.
export const AUTH_BASE: string = env.VITE_AUTH_BASE ?? 'http://34.67.242.108:8903';

// ZUSD: Token-2022 stablecoin on devnet, decimals 6.
export const ZUSD_MINT: Address = address(env.VITE_ZUSD_MINT ?? '9mPoW2YrK5kkKrz1RkDL6mvejctQZk1SXyjWymw3AJkg');
export const ZUSD_DECIMALS = 6;

// Our own escrow program + instance, and the withdraw program.
export const ESCROW_PROGRAM: Address = address(env.VITE_ESCROW_PROGRAM ?? '9tgHa1DcnaSSUtmMsst8ovKTe1Gfxzezn27KnH9xXYeU');
export const ESCROW_INSTANCE: Address = address(env.VITE_ESCROW_INSTANCE ?? 'Bm5xFbAbi2yGubx7bk3phURdRuLHUUudK8yYyGruNuSW');
export const WITHDRAW_PROGRAM: Address = address(env.VITE_WITHDRAW_PROGRAM ?? 'J231K9UEpS4y4KAPwGc4gsMNCjKFRMYcQBcjVW7vBhVi');

// Token programs. CRITICAL split:
//   - devnet side (issue ZUSD, deposit, withdraw release) uses Token-2022
//   - in-channel side (transfers, balances, ATAs) uses LEGACY SPL Token
// (the operator mints the channel representation with the legacy program and the
//  channel only allows legacy SPL Token instructions).
export const TOKEN_2022_PROGRAM: Address = address('TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb');
export const LEGACY_TOKEN_PROGRAM: Address = address('TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA');
export const ATA_PROGRAM: Address = address('ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL');

// Admin persona = the ZUSD mint authority keypair (devnet demo key), supplied as a
// JSON byte-array string. Required so the admin can mintTo + deposit.
export const ADMIN_SECRET_KEY: string | undefined = env.VITE_ADMIN_SECRET_KEY;

// Demo personas. Users are real people; location is metadata, not their title.
export type PersonaId = 'admin' | 'usa' | 'france' | 'spain';
export type Lang = 'en' | 'es' | 'fr';

// Each user's phone is lightly themed to evoke a familiar bank from their
// country (color + a plausible local-sounding name, not the real brand) and
// localized to that country's language.
export interface BankSkin {
  name: string;
  primary: string; // brand color; tints/gradients are derived from it
}
export interface PersonaDef {
  id: PersonaId;
  name: string;
  location: string;
  lang: Lang;
  bank: BankSkin;
}
export const USER_PERSONAS: PersonaDef[] = [
  { id: 'usa', name: 'Ava Thompson', location: 'New York, United States', lang: 'en', bank: { name: 'Liberty Federal', primary: '#012169' } },
  { id: 'france', name: 'Hugo Laurent', location: 'Paris, France', lang: 'fr', bank: { name: 'Banque Verdane', primary: '#007a53' } },
  { id: 'spain', name: 'Sofía Ramírez', location: 'Barcelona, Spain', lang: 'es', bank: { name: 'Banco Solera', primary: '#cc0000' } },
];

export function personaInitials(name: string): string {
  return name
    .split(' ')
    .map((p) => p[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();
}
