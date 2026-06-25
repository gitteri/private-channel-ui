// Solana Explorer links for devnet-side transactions (issue, deposit, withdraw
// release). In-channel transfers live on the SPC ledger, not a public cluster,
// so they don't get Explorer links.
export function explorerTxUrl(signature: string): string {
  return `https://explorer.solana.com/tx/${signature}?cluster=devnet`;
}

export function explorerAddressUrl(address: string): string {
  return `https://explorer.solana.com/address/${address}?cluster=devnet`;
}
