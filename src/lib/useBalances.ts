import { useCallback, useEffect, useState } from 'react';
import { devnetRpc } from '../rpc';
import { channelZusdAta, devnetZusdAta, fetchZusdBalance } from './token';
import { getTokenAccountBalanceAuthed, type AuthCtx } from './gatewayRpc';
import type { PersonaSigners } from './wallets';
import type { PersonaId } from '../config';

export interface Balances {
  devnet: number; // ZUSD held on devnet (Token-2022)
  channel: number; // ZUSD held in the SPC (legacy SPL Token)
}
export type AllBalances = Partial<Record<PersonaId, Balances>>;

export function useBalances(signers: PersonaSigners | null, intervalMs = 4000) {
  const [balances, setBalances] = useState<AllBalances>({});
  const [tick, setTick] = useState(0);
  const refresh = useCallback(() => setTick((t) => t + 1), []);

  useEffect(() => {
    if (!signers) return;
    let cancelled = false;
    const load = async () => {
      const ids = Object.keys(signers) as PersonaId[];
      // Channel balance reads are account-gated once enforcement is on. The
      // operator (admin) token can read every account, so use it for the whole
      // dashboard (self-heals on 401 via gatewayAuthedCall).
      const opCtx: AuthCtx = { signer: signers.admin, personaId: 'admin' };
      const entries = await Promise.all(
        ids.map(async (id) => {
          const owner = signers[id].address;
          const [devnetAta, chAta] = await Promise.all([devnetZusdAta(owner), channelZusdAta(owner)]);
          const [devnet, channel] = await Promise.all([
            fetchZusdBalance(devnetRpc, devnetAta),
            getTokenAccountBalanceAuthed(chAta, opCtx),
          ]);
          return [id, { devnet, channel }] as const;
        }),
      );
      if (!cancelled) setBalances(Object.fromEntries(entries) as AllBalances);
    };
    void load();
    const timer = setInterval(() => void load(), intervalMs);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [signers, intervalMs, tick]);

  return { balances, refresh };
}
