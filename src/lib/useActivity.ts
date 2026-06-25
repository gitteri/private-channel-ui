import { useEffect, useState } from 'react';
import type { Address, KeyPairSigner } from '@solana/kit';
import { fetchUserActivity, fetchAdminActivity, type ActivityItem } from './feed';
import type { PersonaId } from '../config';

// Module-level caches so navigating between views (which mounts/unmounts these
// components) shows the last-known activity immediately instead of flashing an
// empty/loading state; a background refresh then updates it.
const userCache = new Map<string, ActivityItem[]>();
const adminCache = new Map<string, ActivityItem[]>();

export function useUserActivity(
  signer: KeyPairSigner | null,
  personaId: PersonaId | null,
  intervalMs = 6000,
) {
  const addr = signer?.address ?? null;
  const cacheKey = addr && personaId ? `${personaId}:${addr}` : '';
  const [items, setItems] = useState<ActivityItem[]>(() => userCache.get(cacheKey) ?? []);
  const [loading, setLoading] = useState(() => !userCache.has(cacheKey));
  useEffect(() => {
    if (!signer || !personaId) {
      setItems([]);
      setLoading(false);
      return;
    }
    const cached = userCache.get(cacheKey);
    if (cached) setItems(cached);
    setLoading(!cached);
    let cancelled = false;
    const run = () =>
      fetchUserActivity(signer, personaId)
        .then((r) => {
          if (cancelled) return;
          userCache.set(cacheKey, r);
          setItems(r);
          setLoading(false);
        })
        .catch(() => !cancelled && setLoading(false));
    void run();
    const t = setInterval(() => void run(), intervalMs);
    return () => {
      cancelled = true;
      clearInterval(t);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [addr, personaId, intervalMs, cacheKey]);
  return { items, loading };
}

export function useAdminActivity(adminSigner: KeyPairSigner, owners: Address[], intervalMs = 6000) {
  const ownersKey = owners.join(',');
  const [items, setItems] = useState<ActivityItem[]>(() => adminCache.get(ownersKey) ?? []);
  const [loading, setLoading] = useState(() => !adminCache.has(ownersKey));
  useEffect(() => {
    const cached = adminCache.get(ownersKey);
    if (cached) setItems(cached);
    setLoading(!cached);
    let cancelled = false;
    const run = () =>
      fetchAdminActivity(adminSigner, owners)
        .then((r) => {
          if (cancelled) return;
          adminCache.set(ownersKey, r);
          setItems(r);
          setLoading(false);
        })
        .catch(() => !cancelled && setLoading(false));
    void run();
    const t = setInterval(() => void run(), intervalMs);
    return () => {
      cancelled = true;
      clearInterval(t);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [adminSigner, ownersKey, intervalMs]);
  return { items, loading };
}
