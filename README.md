# Private Channel UI — ZUSD on Solana Private Channels

A browser demo for **ZUSD**, a Token‑2022 stablecoin moving over **Solana Private Channels (SPC)**: a gasless, off‑chain payment channel whose ledger is private behind a gateway, settled against an on‑chain escrow on Solana devnet.

The demo's whole point is to make the **privacy model visible**: payments inside the channel are invisible to the public internet (and even to other users), while the on/off‑ramps (deposits and withdrawals) settle transparently on a public chain. You can switch between perspectives, operator, each user, and the public, and watch what each can and can't see.

> Devnet only. All keys here are throwaway demo keys. Not production code.

---

## What's in it

- **Admin console** — issue ZUSD (Token‑2022 mint on devnet), deposit it into the channel, fund accounts, and watch all channel activity.
- **Three persona phones** — Ava (New York), Hugo (Paris), Sofía (Barcelona). Each phone is lightly skinned like a bank from that country and localized to its language (English / French / Spanish). Users send to each other in‑channel and withdraw back to devnet.
- **Channel Explorer** — the same ledger seen from different keys:
  - **Operator** — sees every transaction.
  - **A user** — sees only transactions their own key is party to; everything else is sealed to them.
  - **Public** — an outsider with no key sees only the escrow **deposits and withdrawals** (the on‑chain on/off‑ramps). In‑channel transfers never touch a public chain, so to the public they don't exist.
- Deposits and withdrawals are shown as **one action across two ledgers** (the on‑chain escrow leg + the in‑channel mint/burn), each leg linkable.

## How it works

- **Stack**: Vite + React + TypeScript + [`@solana/kit`](https://github.com/anza-xyz/kit). Pure frontend, no backend of its own; it talks directly to the SPC gateway, the SPC auth service, and Solana devnet.
- **Two token programs, one mint**: ZUSD is **Token‑2022** on devnet (issue / deposit / withdraw‑release), but the channel represents it with the **legacy SPL Token** program (transfers, balances, ATAs). Same mint address, different ATAs.
- **Per‑key auth**: each persona authenticates to the gateway by signing a challenge with its keypair (credentials are derived from the key, nothing stored). The resulting JWT is the bearer token for account‑gated reads. The gateway scopes those reads to the key's own accounts, which is what enforces the privacy above.
- **Privacy is access control, not encryption**: the channel ledger holds everything in plaintext and the operator can see it all. What's restricted is what each *key* can read back through the gateway (`getSignaturesForAddress`/`getAccountInfo` are owner‑scoped; `getTransaction`/`getBlock` are operator‑only). On a public chain, by contrast, anyone can read every transfer forever.
- **Timing**: in‑channel transfers are ~instant and gasless. Deposits take ~15–30s because the channel waits for the devnet deposit to **finalize** before minting (so a reorg can't create unbacked funds). Withdrawals burn in‑channel instantly, then the operator releases on devnet.

## Getting started

```bash
pnpm install
cp .env.example .env      # then fill in VITE_ADMIN_SECRET_KEY
pnpm dev                  # serves on http://localhost:5173
```

The dev server **must** run on `http://localhost:5173` — that origin is allow‑listed by the demo auth service's CORS. If Vite falls back to another port, auth requests will be blocked.

### Environment variables

Copy `.env.example` to `.env`. Only the admin key is required; the rest default to the live demo deployment (see `src/config.ts`).

| Variable | Required | Purpose |
|---|---|---|
| `VITE_ADMIN_SECRET_KEY` | yes | The ZUSD mint‑authority keypair, as a JSON byte array (Solana CLI keypair file contents). The admin persona uses it to mint ZUSD and deposit. |
| `VITE_DEVNET_RPC` | no | Devnet RPC for issue / deposit / withdraw‑release. Default is the public endpoint, which is heavily rate‑limited; point it at a dedicated RPC to avoid 429s. |
| `VITE_GATEWAY_RPC` | no | SPC channel gateway (default: the live demo). |
| `VITE_AUTH_BASE` | no | SPC auth service (default: the live demo). |
| `VITE_ZUSD_MINT`, `VITE_ESCROW_PROGRAM`, `VITE_ESCROW_INSTANCE`, `VITE_WITHDRAW_PROGRAM` | no | Override the deployment constants. |

`.env` is gitignored — never commit it (it holds the mint‑authority key and any RPC token).

### Personas

The admin persona is the ZUSD mint authority (loaded from `.env`). The three users (Ava / Hugo / Sofía) are **deterministic**: each key is derived from a fixed seed (`SHA-256("spc-demo-persona-v1:<id>")`), so every visitor, on any browser or device, gets the same three personas. That makes the hosted demo a shared, pre-funded showcase rather than an empty per-visitor sandbox: open the link and the personas already have balances and history. Bump the seed version in `src/lib/wallets.ts` to rotate all three keys at once.

The flip side is shared mutable state: anyone can move a persona's balance and everyone sees it. To pre-fund the personas and seed some cross-persona activity, run `scripts/seed-demo.ts` (below) with the admin key in `.env`; it's safe to re-run to top everyone back up. The personas hold no devnet SOL, so the admin sponsors their devnet ATA when they withdraw.

## Verification scripts

`scripts/` contains headless checks that exercise the flows against the live stack (issue, deposit, transfer, withdraw, per‑key enforcement, etc.). They use your local Solana keypair (`~/.config/solana/id.json`) as the admin. Run with the env file so they use the configured RPC:

```bash
pnpm exec tsx --env-file=.env scripts/verify-enforcement.mts
```

## Layout

```
src/
  config.ts          deployment constants (env-overridable)
  rpc.ts             devnet + gateway RPC clients
  lib/
    auth.ts          per-key gateway auth (challenge → JWT, cached)
    gatewayRpc.ts    authed JSON-RPC to the gateway (self-heals on 401)
    actions.ts       issue / deposit / transfer / withdraw
    feed.ts          activity feed (memo + on-chain decode)
    legs.ts          correlate a deposit/withdrawal's on-chain escrow leg
    i18n.ts          en / es / fr strings
  views/
    AdminView.tsx    operator console
    UserView.tsx     persona phone (bank-skinned, localized)
    ExplorerView.tsx channel explorer with per-key perspectives
  clients/           vendored Codama clients for the escrow + withdraw programs
```
