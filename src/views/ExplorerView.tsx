import { useEffect, useRef, useState } from 'react';
import { USER_PERSONAS, personaInitials, type PersonaId } from '../config';
import { formatZusd } from '../lib/token';
import { nameForAddress, fromLabel, toLabel, formatRelTime } from '../lib/activityFormat';
import { useUserActivity, useAdminActivity } from '../lib/useActivity';
import { findDevnetLeg, type DevnetLeg } from '../lib/legs';
import { explorerTxUrl } from '../lib/explorer';
import type { ActivityItem } from '../lib/feed';
import type { PersonaSigners } from '../lib/wallets';
import type { Perspective } from '../lib/route';
import { IconSend, IconReceive, IconActivity, IconGlobe } from '../icons';

export type { Perspective };

// Deposits (operator mint credit, no sender) and withdrawals (burn) are the
// two-legged actions that also have a devnet escrow leg.
function composite(item: ActivityItem | null): 'deposit' | 'withdraw' | null {
  if (!item) return null;
  if (item.type === 'withdraw') return 'withdraw';
  if (item.type === 'transfer' && !item.from) return 'deposit';
  return null;
}

interface Props {
  signers: PersonaSigners;
  perspective: Perspective;
  setPerspective: (p: Perspective) => void;
  selectedSignature: string | null;
  openTx: (signature: string, perspective: Perspective) => void;
}

export default function ExplorerView({ signers, perspective, setPerspective, selectedSignature, openTx }: Props) {
  const owners = [signers.admin.address, ...USER_PERSONAS.map((p) => signers[p.id].address)];
  const isOperator = perspective === 'admin';
  const isPublic = perspective === 'public';
  const userId = !isOperator && !isPublic ? (perspective as PersonaId) : null;

  // The operator view is the full ledger (its token bypasses per-account scope).
  // A user view is fetched with that user's OWN token — exactly what the gateway
  // returns to that key: only transactions its account is part of. The public
  // can only see what's actually on a public chain: the escrow deposits and
  // withdrawals (the on/off-ramps). The in-channel transfers never touch a
  // public chain, so to the public they don't exist at all (absent, not sealed).
  const full = useAdminActivity(signers.admin, owners);
  const own = useUserActivity(userId ? signers[userId] : null, userId);

  const publicItems = full.items.filter((i) => composite(i) !== null);
  const items = isPublic ? publicItems : isOperator ? full.items : own.items;
  const loading = isOperator || isPublic ? full.loading : own.loading;
  const total = full.items.length;
  const visibleCount = isPublic ? publicItems.length : isOperator ? items.length : own.items.length;
  const perspName = isOperator ? 'the operator' : isPublic ? 'the public' : USER_PERSONAS.find((p) => p.id === userId)!.name;

  const selectedRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (selectedSignature) selectedRef.current?.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }, [selectedSignature, items.length]);

  const tabs: { id: Perspective; label: string }[] = [
    { id: 'admin', label: 'Operator' },
    ...USER_PERSONAS.map((p) => ({ id: p.id as Perspective, label: p.name.split(' ')[0] })),
    { id: 'public', label: 'Public' },
  ];

  // The selected tx, resolved from the full ledger so we can tell "you can't see
  // this" (exists but not visible to this key) apart from "doesn't exist".
  const selected = full.items.find((i) => i.signature === selectedSignature) ?? null;
  // Visible to operator always; to a user only if it's their own; to the public
  // only if it's a deposit/withdrawal (the part that's on a public chain).
  const selectedVisible =
    !!selected &&
    (isOperator
      ? true
      : isPublic
        ? composite(selected) !== null
        : own.items.some((i) => i.signature === selected.signature));
  // While the ledger is still loading we can't yet tell visible from sealed —
  // show a loading state instead of flashing "sealed".
  const detailStatus: 'visible' | 'sealed' | 'loading' | 'notfound' = selected
    ? selectedVisible
      ? 'visible'
      : 'sealed'
    : full.loading
      ? 'loading'
      : 'notfound';

  // Deposits and withdrawals are two-legged. Detect the composite kind and the
  // owner whose devnet ATA carries the escrow leg, then look it up.
  const action = composite(selected);
  const legOwner = action === 'withdraw' ? selected?.from : action === 'deposit' ? selected?.to : null;
  const [devnetLeg, setDevnetLeg] = useState<DevnetLeg | null | undefined>(undefined);
  useEffect(() => {
    if (!selected || !action || !selectedVisible || !legOwner || selected.amount == null) {
      setDevnetLeg(null);
      return;
    }
    let cancelled = false;
    setDevnetLeg(undefined);
    findDevnetLeg(legOwner, selected.amount)
      .then((r) => !cancelled && setDevnetLeg(r))
      .catch(() => !cancelled && setDevnetLeg(null));
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selected?.signature, selectedVisible]);

  return (
    <>
      <div className="topbar">
        <div>
          <div className="topbar-title">Channel Explorer</div>
          <div className="topbar-sub">What each key can read back from the gateway</div>
        </div>
        <div className="topbar-actions">
          <div className="perspective-tabs">
            {tabs.map((t) => (
              <button
                key={t.id}
                className={perspective === t.id ? 'persp-tab active' : 'persp-tab'}
                onClick={() => setPerspective(t.id)}
              >
                {t.id === 'admin' ? <IconActivity size={14} /> : t.id === 'public' ? <IconGlobe size={14} /> : <span className="avatar sm">{personaInitials(t.label)}</span>}
                {t.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="content">
        <div className={`persp-note${isPublic ? ' persp-note-public' : ''}`}>
          {isOperator
            ? `Viewing as the operator: every channel transaction is visible (${total} total).`
            : isPublic
              ? `Viewing as the public — anyone with a block explorer, no key needed. Only escrow deposits and withdrawals touch a public chain, so only those ${visibleCount} on/off-ramp events are visible. The other ${total - visibleCount} in-channel transfers never appear on any public chain — to the public they don't exist. (On a public chain, all ${total} would be fully visible to everyone, forever.)`
              : `Viewing as ${perspName}: the gateway only returns transactions ${perspName}'s key is part of. ${perspName} can read ${visibleCount} of ${total} channel transactions; the rest involve other accounts and are sealed to this key.`}
        </div>

        {selectedSignature && (
          <div className="panel panel-pad tx-detail" ref={selectedRef}>
            <div className="panel-head"><h3>Transaction</h3>
              {detailStatus === 'visible' ? <span className="pill pill-ok">visible</span>
                : detailStatus === 'sealed' ? <span className="pill pill-sealed">sealed</span>
                : <span className="pill">{detailStatus === 'loading' ? 'loading…' : 'not found'}</span>}
            </div>
            {detailStatus === 'loading' ? (
              <div className="empty">Loading transaction…</div>
            ) : detailStatus === 'notfound' ? (
              <div className="empty">Transaction not found in the ledger</div>
            ) : detailStatus === 'visible' && selected ? (
              <>
                <div className="tx-detail-grid">
                  <div><span className="k">Type</span><span className="v">{action ?? selected.type}</span></div>
                  <div><span className="k">Amount</span><span className="v">{selected.amount != null ? `${formatZusd(selected.amount)} ZUSD` : '—'}</span></div>
                  {isPublic && action ? (
                    <div className="wide"><span className="k">On-chain account (devnet)</span><span className="v mono">{(action === 'withdraw' ? selected.from : selected.to) ?? '—'}</span></div>
                  ) : (
                    <>
                      <div><span className="k">From</span><span className="v">{fromLabel(selected, signers)}</span></div>
                      <div><span className="k">To</span><span className="v">{toLabel(selected, signers)}</span></div>
                    </>
                  )}
                  <div><span className="k">When</span><span className="v">{formatRelTime(selected.blockTime)}</span></div>
                  {!action && <div className="wide"><span className="k">Signature</span><span className="v mono">{selected.signature}</span></div>}
                </div>
                {action && (
                  <div className="tx-steps">
                    <div className="tx-steps-title">
                      {isPublic ? 'On a public chain, only the escrow leg is visible' : 'Steps · one action across two ledgers'}
                    </div>
                    {(action === 'deposit'
                      ? [
                          { ledger: 'devnet' as const, label: 'Locked in escrow on devnet', leg: 'devnet' as const },
                          { ledger: 'channel' as const, label: 'Credited in the private channel', leg: 'channel' as const },
                        ]
                      : [
                          { ledger: 'channel' as const, label: 'Burned in the private channel', leg: 'channel' as const },
                          { ledger: 'devnet' as const, label: 'Released from escrow on devnet', leg: 'devnet' as const },
                        ]
                    )
                      .filter((step) => !isPublic || step.leg === 'devnet')
                      .map((step, i) => (
                      <div className="tx-step-row" key={i}>
                        <span className="step-num">{i + 1}</span>
                        <span className="step-main">
                          <span className="step-label">{step.label}</span>
                          <span className={`step-ledger ${step.ledger}`}>{step.ledger === 'devnet' ? 'devnet' : 'private channel'}</span>
                        </span>
                        {step.leg === 'channel' ? (
                          <span className="step-link mono">{selected.signature.slice(0, 8)}…</span>
                        ) : devnetLeg === undefined ? (
                          <span className="step-link muted">finding…</span>
                        ) : devnetLeg ? (
                          <a className="step-link" href={explorerTxUrl(devnetLeg.signature)} target="_blank" rel="noreferrer">
                            Solana Explorer ↗
                          </a>
                        ) : (
                          <span className="step-link muted">pending</span>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </>
            ) : (
              <div className="tx-sealed">
                <div className="lock">🔒</div>
                <div className="tx-sealed-title">{isPublic ? 'Not on any public chain' : `Sealed from ${perspName}`}</div>
                <div className="tx-sealed-body">
                  {isPublic
                    ? "This is an in-channel transfer. It stays inside the private channel and never touches a public chain, so the public has no record of it — only deposits and withdrawals (the escrow on/off-ramps) are visible on-chain."
                    : `The gateway won't return this transaction to ${perspName}'s key. ${perspName} can't see the amount, the parties, or even that it happened — only the operator can.`}
                </div>
              </div>
            )}
          </div>
        )}

        <div className="panel">
          <div className="panel-head">
            <h3>{isOperator ? 'Ledger' : isPublic ? 'On-chain activity (escrow)' : `${perspName}'s transactions`}</h3>
            <span className="pill">{visibleCount} visible</span>
          </div>
          {loading && items.length === 0 ? (
            <div className="empty">Loading…</div>
          ) : items.length === 0 ? (
            <div className="empty">{isPublic ? 'No deposits or withdrawals on-chain yet' : 'No transactions visible to this key'}</div>
          ) : (
            <div className="act-list">
              {items.map((it) => {
                const sel = it.signature === selectedSignature;
                if (isPublic) {
                  const kind = composite(it);
                  const onchain = kind === 'withdraw' ? it.from : it.to;
                  const short = onchain ? `${onchain.slice(0, 4)}…${onchain.slice(-4)}` : '—';
                  return (
                    <button key={it.signature} className={`act-row${sel ? ' sel' : ''}`} onClick={() => openTx(it.signature, perspective)}>
                      <span className={`act-badge ${kind === 'withdraw' ? 'withdraw' : 'transfer'}`}>
                        {kind === 'withdraw' ? <IconSend size={14} /> : <IconReceive size={14} />}
                      </span>
                      <span className="act-main">
                        <span className="act-title">{kind === 'withdraw' ? 'Withdrawal from channel' : 'Deposit into channel'}</span>
                        <span className="act-sub mono">{short} · on devnet</span>
                      </span>
                      <span className="act-amt">
                        {it.amount != null ? <>{formatZusd(it.amount)}<span className="act-unit">ZUSD</span></> : '—'}
                      </span>
                    </button>
                  );
                }
                return (
                  <button key={it.signature} className={`act-row${sel ? ' sel' : ''}`} onClick={() => openTx(it.signature, perspective)}>
                    <span className={`act-badge ${it.type === 'withdraw' ? 'withdraw' : 'transfer'}`}>
                      {it.type === 'withdraw' ? <IconSend size={14} /> : <IconReceive size={14} />}
                    </span>
                    <span className="act-main">
                      <span className="act-title">
                        {it.type === 'withdraw'
                          ? `${nameForAddress(it.from, signers)} withdrew to devnet`
                          : `${fromLabel(it, signers)} → ${toLabel(it, signers)}`}
                      </span>
                      <span className="act-sub">{formatRelTime(it.blockTime)}{it.failed ? ' · failed' : ''}</span>
                    </span>
                    <span className="act-amt">
                      {it.amount != null ? <>{formatZusd(it.amount)}<span className="act-unit">ZUSD</span></> : '—'}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </>
  );
}
