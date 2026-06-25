import { useState } from 'react';
import { USER_PERSONAS, personaInitials, type PersonaId } from '../config';
import { formatZusd, channelZusdAta, devnetZusdAta, fetchZusdBalance } from '../lib/token';
import { issueZusd, fundUser, transferInChannel, withdrawToDevnet } from '../lib/actions';
import { explorerTxUrl, explorerAddressUrl } from '../lib/explorer';
import { findDevnetLeg } from '../lib/legs';
import { getTokenAccountBalanceAuthed, type AuthCtx } from '../lib/gatewayRpc';
import { devnetRpc } from '../rpc';
import { useAdminActivity } from '../lib/useActivity';
import { nameForAddress, fromLabel, toLabel, formatRelTime } from '../lib/activityFormat';
import type { PersonaSigners } from '../lib/wallets';
import type { AllBalances } from '../lib/useBalances';
import type { Perspective } from './ExplorerView';
import { IconPlus, IconReceive, IconSend } from '../icons';

interface Props {
  signers: PersonaSigners;
  balances: AllBalances;
  refresh: () => void;
  openTx: (signature: string, perspective: Perspective) => void;
}

type Modal =
  | { kind: 'issue' }
  | { kind: 'deposit' }
  | { kind: 'withdraw' }
  | { kind: 'fund'; persona: PersonaId }
  | null;
type Step = 'form' | 'submitting' | 'crediting' | 'done' | 'error';

export default function AdminView({ signers, balances, refresh, openTx }: Props) {
  const [modal, setModal] = useState<Modal>(null);
  const [amount, setAmount] = useState('');
  const [step, setStep] = useState<Step>('form');
  const [sig, setSig] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [releaseSig, setReleaseSig] = useState<string | null>(null);

  const owners = [signers.admin.address, ...USER_PERSONAS.map((p) => signers[p.id].address)];
  const { items: activity, loading: activityLoading } = useAdminActivity(signers.admin, owners);

  const distributed = USER_PERSONAS.reduce((s, p) => s + (balances[p.id]?.channel ?? 0), 0);
  const treasuryChannel = balances.admin?.channel ?? 0;
  const treasuryDevnet = balances.admin?.devnet ?? 0;
  const busy = step === 'submitting' || step === 'crediting';
  const isDevnetAction = modal?.kind === 'issue' || modal?.kind === 'deposit';

  const open = (m: Modal) => {
    setModal(m);
    setAmount('');
    setStep('form');
    setSig(null);
    setErr(null);
    setReleaseSig(null);
  };
  const close = () => {
    if (busy) return;
    setModal(null);
  };

  const waitForChannelCredit = async (before: number, timeoutMs = 45000) => {
    const ata = await channelZusdAta(signers.admin.address);
    // Read with the operator token: gateway enforcement rejects unauthed channel
    // reads (401), which would make this never see the credit and just time out.
    const ctx: AuthCtx = { signer: signers.admin, personaId: 'admin' };
    const start = Date.now();
    while (Date.now() - start < timeoutMs) {
      if ((await getTokenAccountBalanceAuthed(ata, ctx)) > before) return;
      await new Promise((r) => setTimeout(r, 1500));
    }
  };

  const waitForDevnetCredit = async (before: number, timeoutMs = 45000) => {
    const ata = await devnetZusdAta(signers.admin.address);
    const start = Date.now();
    while (Date.now() - start < timeoutMs) {
      if ((await fetchZusdBalance(devnetRpc, ata)) > before) return;
      await new Promise((r) => setTimeout(r, 2000));
    }
  };

  const submit = async () => {
    const ui = parseFloat(amount);
    if (!modal || !ui || ui <= 0) return;
    setStep('submitting');
    setErr(null);
    setSig(null);
    try {
      if (modal.kind === 'issue') {
        setSig(await issueZusd(signers.admin, ui));
        setStep('done');
        setTimeout(refresh, 1500);
      } else if (modal.kind === 'deposit') {
        const before = balances.admin?.channel ?? 0;
        setSig(await fundUser(signers.admin, signers.admin.address, ui));
        setStep('crediting');
        await waitForChannelCredit(before);
        setStep('done');
        refresh();
      } else if (modal.kind === 'withdraw') {
        const before = balances.admin?.devnet ?? 0;
        await withdrawToDevnet(signers.admin, signers.admin, ui);
        setStep('crediting');
        await waitForDevnetCredit(before);
        // Link to the actual on-chain release tx, not the address page.
        const leg = await findDevnetLeg(signers.admin.address, ui, true).catch(() => null);
        setReleaseSig(leg?.signature ?? null);
        setStep('done');
        refresh();
      } else {
        setSig(await transferInChannel(signers.admin, signers[modal.persona].address, ui));
        setStep('done');
        setTimeout(refresh, 1200);
      }
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
      setStep('error');
    }
  };

  const title =
    modal?.kind === 'issue' ? 'Issue ZUSD'
    : modal?.kind === 'deposit' ? 'Deposit to channel'
    : modal?.kind === 'withdraw' ? 'Withdraw to devnet'
    : modal?.kind === 'fund' ? `Fund ${USER_PERSONAS.find((p) => p.id === modal.persona)!.name}` : '';

  return (
    <>
      <div className="topbar">
        <div>
          <div className="topbar-title">Admin Console</div>
          <div className="topbar-sub">Issue ZUSD, hold channel reserves, and fund accounts instantly</div>
        </div>
        <div className="topbar-actions">
          <button className="btn" onClick={() => open({ kind: 'issue' })}><IconPlus size={16} /> Issue ZUSD</button>
          <button className="btn" disabled={treasuryChannel <= 0} onClick={() => open({ kind: 'withdraw' })}><IconSend size={16} /> Withdraw to devnet</button>
          <button className="btn btn-primary" onClick={() => open({ kind: 'deposit' })}><IconReceive size={16} /> Deposit to channel</button>
        </div>
      </div>

      <div className="content">
        <div className="grid-3" style={{ marginBottom: 16 }}>
          <div className="panel panel-pad"><div className="stat-label">Channel reserves</div><div className="stat-value">{formatZusd(treasuryChannel)}<span className="unit">ZUSD</span></div></div>
          <div className="panel panel-pad"><div className="stat-label">Distributed to accounts</div><div className="stat-value">{formatZusd(distributed)}<span className="unit">ZUSD</span></div></div>
          <div className="panel panel-pad"><div className="stat-label">Treasury on devnet</div><div className="stat-value">{formatZusd(treasuryDevnet)}<span className="unit">ZUSD</span></div></div>
        </div>

        <div className="grid-2">
          <div className="panel">
            <div className="panel-head"><h3>Accounts</h3><span className="pill">{USER_PERSONAS.length} users</span></div>
            <table className="table">
              <thead><tr><th>Account</th><th className="num">In channel</th><th></th></tr></thead>
              <tbody>
                {USER_PERSONAS.map((p) => (
                  <tr key={p.id}>
                    <td><div className="cell-user"><span className="avatar">{personaInitials(p.name)}</span><div><div>{p.name}</div><div className="cell-sub">{p.location}</div></div></div></td>
                    <td className="num">{formatZusd(balances[p.id]?.channel ?? 0)}</td>
                    <td className="num"><button className="btn btn-sm" disabled={treasuryChannel <= 0} onClick={() => open({ kind: 'fund', persona: p.id })}>Fund</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="panel">
            <div className="panel-head"><h3>Recent activity</h3><span className="pill">all accounts</span></div>
            {activityLoading && activity.length === 0 ? (
              <div className="empty">Loading activity…</div>
            ) : activity.length === 0 ? (
              <div className="empty">No activity yet</div>
            ) : (
              <div className="act-list">
                {activity.map((it) => (
                  <button key={it.signature} className="act-row act-row-btn" onClick={() => openTx(it.signature, 'admin')}>
                    <span className={`act-badge ${it.type}`}>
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
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {modal && (
        <div className="modal-overlay" onClick={close}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <h3>{title}</h3>

            {step === 'form' && (
              <>
                <div className="sub">
                  {modal.kind === 'issue' ? 'Mint new ZUSD into the treasury on devnet.'
                    : modal.kind === 'deposit' ? 'Bridge treasury ZUSD from devnet into the channel reserves.'
                    : modal.kind === 'withdraw' ? 'Unwind channel reserves back to the devnet treasury as Token-2022.'
                    : 'Send ZUSD from channel reserves to this account — instant.'}
                </div>
                <input className="field-amt" placeholder="0.00" inputMode="decimal" autoFocus value={amount} onChange={(e) => setAmount(e.target.value)} />
                <div className="modal-actions">
                  <button className="btn" onClick={close}>Cancel</button>
                  <button className="btn btn-primary" onClick={submit} disabled={!amount}>Confirm</button>
                </div>
              </>
            )}

            {step !== 'form' && (
              <div className="tx-flow">
                <div className={`tx-step ${step === 'submitting' ? 'active' : 'done'}`}>
                  <span className="tx-ic">{step === 'submitting' ? <span className="spinner" /> : '✓'}</span>
                  <span>
                    {modal.kind === 'fund' ? 'Sending in-channel transfer'
                      : modal.kind === 'withdraw' ? 'Burning channel reserves'
                      : 'Submitting transaction'}
                  </span>
                </div>

                {sig && isDevnetAction && (
                  <a className="tx-link" href={explorerTxUrl(sig)} target="_blank" rel="noreferrer">
                    View on Solana Explorer ↗
                  </a>
                )}

                {modal.kind === 'deposit' && (step === 'crediting' || step === 'done') && (
                  <>
                    <div className={`tx-step ${step === 'crediting' ? 'active' : 'done'}`}>
                      <span className="tx-ic">{step === 'crediting' ? <span className="spinner" /> : '✓'}</span>
                      <span>{step === 'crediting' ? 'Waiting for devnet finalization, then crediting…' : 'Channel reserves credited'}</span>
                    </div>
                    {step === 'crediting' && (
                      <div className="tx-hint">The channel credits the moment the deposit finalizes on devnet (~15–30s). Held for finalization so a reorg can't create unbacked funds.</div>
                    )}
                  </>
                )}

                {modal.kind === 'withdraw' && (step === 'crediting' || step === 'done') && (
                  <>
                    <div className={`tx-step ${step === 'crediting' ? 'active' : 'done'}`}>
                      <span className="tx-ic">{step === 'crediting' ? <span className="spinner" /> : '✓'}</span>
                      <span>{step === 'crediting' ? 'Operator releasing to devnet…' : 'Released to devnet treasury'}</span>
                    </div>
                    {(releaseSig || step === 'done') && (
                      <a className="tx-link" href={releaseSig ? explorerTxUrl(releaseSig) : explorerAddressUrl(signers.admin.address)} target="_blank" rel="noreferrer">
                        {releaseSig ? 'View release on Solana Explorer ↗' : 'View treasury on Solana Explorer ↗'}
                      </a>
                    )}
                  </>
                )}

                {step === 'error' && <div className="tx-error">{err}</div>}

                {(step === 'done' || step === 'error') && (
                  <div className="modal-actions">
                    <button className="btn btn-primary" onClick={() => setModal(null)}>Done</button>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
}
