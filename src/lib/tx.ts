import {
  pipe,
  createTransactionMessage,
  setTransactionMessageFeePayerSigner,
  setTransactionMessageLifetimeUsingBlockhash,
  appendTransactionMessageInstructions,
  signTransactionMessageWithSigners,
  getSignatureFromTransaction,
  getBase64EncodedWireTransaction,
  type Rpc,
  type SolanaRpcApi,
  type TransactionSigner,
  type Instruction,
} from '@solana/kit';

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export function toBaseUnits(ui: number, decimals = 6): bigint {
  return BigInt(Math.round(ui * 10 ** decimals));
}

// Build → sign → send → poll for confirmation. Confirmation is poll-based
// (getSignatureStatuses) rather than websocket, so it works against both devnet
// and the SPC gateway (which has no subscription endpoint exposed).
export async function sendInstructions(
  rpc: Rpc<SolanaRpcApi>,
  feePayer: TransactionSigner,
  instructions: Instruction[],
): Promise<string> {
  const { value: blockhash } = await rpc.getLatestBlockhash({ commitment: 'confirmed' }).send();
  const message = pipe(
    createTransactionMessage({ version: 0 }),
    (m) => setTransactionMessageFeePayerSigner(feePayer, m),
    (m) => setTransactionMessageLifetimeUsingBlockhash(blockhash, m),
    (m) => appendTransactionMessageInstructions(instructions, m),
  );
  const signed = await signTransactionMessageWithSigners(message);
  const signature = getSignatureFromTransaction(signed);
  const wire = getBase64EncodedWireTransaction(signed);
  await rpc.sendTransaction(wire, { encoding: 'base64', preflightCommitment: 'confirmed' }).send();
  await confirmSignature(rpc, signature);
  return signature;
}

async function confirmSignature(rpc: Rpc<SolanaRpcApi>, signature: string, timeoutMs = 40000): Promise<void> {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    const { value } = await rpc.getSignatureStatuses([signature as never]).send();
    const st = value[0];
    if (st) {
      if (st.err) throw new Error('Transaction failed: ' + JSON.stringify(st.err));
      if (st.confirmationStatus === 'confirmed' || st.confirmationStatus === 'finalized') return;
    }
    await sleep(800);
  }
  throw new Error('Confirmation timed out');
}
