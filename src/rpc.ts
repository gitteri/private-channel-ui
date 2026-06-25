import { createSolanaRpc } from '@solana/kit';
import { DEVNET_RPC, GATEWAY_RPC } from './config';

// Devnet: issue ZUSD (Token-2022), deposit to escrow, withdraw release.
export const devnetRpc = createSolanaRpc(DEVNET_RPC);

// SPC channel gateway: in-channel transfers, balances, tx history.
export const channelRpc = createSolanaRpc(GATEWAY_RPC);
