import { useState, type CSSProperties } from 'react';
import { USER_PERSONAS, personaInitials, type PersonaId } from '../config';
import { formatZusd, devnetZusdAta, fetchZusdBalance } from '../lib/token';
import { transferInChannel, withdrawToDevnet } from '../lib/actions';
import { devnetRpc } from '../rpc';
import { explorerAddressUrl, explorerTxUrl } from '../lib/explorer';
import { findDevnetLeg } from '../lib/legs';
import { useUserActivity } from '../lib/useActivity';
import { nameForAddress, formatRelTime } from '../lib/activityFormat';
import { STRINGS } from '../lib/i18n';
import type { PersonaSigners } from '../lib/wallets';
import type { AllBalances } from '../lib/useBalances';
import type { Perspective } from './ExplorerView';
import { IconHome, IconSend, IconActivity, IconReceive, IconCopy } from '../icons';

interface Props {
  personaId: PersonaId;
  signers: PersonaSigners;
  balances: AllBalances;
  refresh: () => void;
  openTx: (signature: string, perspective: Perspective) => void;
}

type Screen = 'home' | 'send' | 'activity' | 'withdraw' | 'sent';
type WithdrawStep = 'form' | 'burning' | 'releasing' | 'error';

export default function UserView({ personaId, signers, balances, refresh, openTx }: Props) {
  const persona = USER_PERSONAS.find((p) => p.id === personaId)!;
  const others = USER_PERSONAS.filter((p) => p.id !== personaId);
  const t = STRINGS[persona.lang];
  const bank = persona.bank;
  const bankVars = { '--bank-primary': bank.primary } as CSSProperties;
  const [screen, setScreen] = useState<Screen>('home');
  const [amount, setAmount] = useState('');
  const [recipient, setRecipient] = useState<PersonaId | null>(null);
  const [busy, setBusy] = useState(false);
  const [lastSent, setLastSent] = useState<{ amount: number; to: string; kind: 'sent' | 'withdrawn' } | null>(null);
  const [wstep, setWstep] = useState<WithdrawStep>('form');
  const [werr, setWerr] = useState<string | null>(null);
  const [releaseSig, setReleaseSig] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const stub = (m: string) => {
    setToast(m);
    setTimeout(() => setToast(null), 2600);
  };

  const doSend = async () => {
    const ui = parseFloat(amount);
    if (!recipient || !ui || ui <= 0) return;
    const toName = USER_PERSONAS.find((p) => p.id === recipient)!.name;
    setBusy(true);
    try {
      await transferInChannel(signers[personaId], signers[recipient].address, ui);
      setLastSent({ amount: ui, to: toName, kind: 'sent' });
      setAmount('');
      setRecipient(null);
      setScreen('sent');
      setTimeout(refresh, 1200);
    } catch (e) {
      stub(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const channel = balances[personaId]?.channel ?? 0;
  const address = signers[personaId].address;
  const { items: activity, loading: activityLoading } = useUserActivity(signers[personaId], personaId);

  const waitForDevnetCredit = async (before: number, timeoutMs = 45000) => {
    const ata = await devnetZusdAta(address);
    const start = Date.now();
    while (Date.now() - start < timeoutMs) {
      if ((await fetchZusdBalance(devnetRpc, ata)) > before) return;
      await new Promise((r) => setTimeout(r, 2000));
    }
  };

  const doWithdraw = async () => {
    const ui = parseFloat(amount);
    if (!ui || ui <= 0 || ui > channel) return;
    const before = balances[personaId]?.devnet ?? 0;
    setWstep('burning');
    setWerr(null);
    try {
      await withdrawToDevnet(signers[personaId], signers.admin, ui);
      setWstep('releasing');
      await waitForDevnetCredit(before);
      // Link the success screen straight to the on-chain release tx (the
      // separate escrow transaction the operator submits), not the address page.
      const leg = await findDevnetLeg(address, ui, true).catch(() => null);
      setReleaseSig(leg?.signature ?? null);
      setLastSent({ amount: ui, to: '', kind: 'withdrawn' });
      setAmount('');
      setScreen('sent');
      setWstep('form');
      refresh();
    } catch (e) {
      setWerr(e instanceof Error ? e.message : String(e));
      setWstep('error');
    }
  };

  const openWithdraw = () => {
    setAmount('');
    setWstep('form');
    setWerr(null);
    setScreen('withdraw');
  };
  const now = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false });

  const renderActivity = (items: typeof activity) => (
    <div className="pa-activity">
      {items.map((it) => {
        const outgoing = it.type === 'withdraw' || it.from === address;
        const title =
          it.type === 'withdraw' ? t.rowWithdrew
            : !it.from ? t.rowDeposit
            : it.from === address ? t.rowSentTo(nameForAddress(it.to, signers))
            : t.rowReceivedFrom(nameForAddress(it.from, signers));
        return (
          <button key={it.signature} className="pa-act-row" onClick={() => openTx(it.signature, personaId)}>
            <span className={`act-badge ${outgoing ? 'sent' : 'recv'}`}>
              {outgoing ? <IconSend size={13} /> : <IconReceive size={13} />}
            </span>
            <span className="act-main">
              <span className="act-title">{title}</span>
              <span className="act-sub">{formatRelTime(it.blockTime)}{it.failed ? ' · failed' : ''}</span>
            </span>
            <span className={`act-amt ${outgoing ? 'neg' : 'pos'}`}>
              {it.amount != null ? (
                <>{outgoing ? '−' : '+'}{formatZusd(it.amount)}<span className="act-unit">ZUSD</span></>
              ) : '—'}
            </span>
          </button>
        );
      })}
    </div>
  );

  return (
    <>
      <div className="topbar">
        <div>
          <div className="topbar-title">{persona.name}</div>
          <div className="topbar-sub">{persona.location}</div>
        </div>
        <div className="topbar-actions">
          <button className="btn btn-sm" onClick={() => { void navigator.clipboard?.writeText(address); stub(t.addressCopied); }}>
            <IconCopy size={15} /> <span className="mono">{address.slice(0, 4)}…{address.slice(-4)}</span>
          </button>
        </div>
      </div>

      <div className="content">
        <div className="phone-stage">
          <div className="phone">
            <div className="phone-notch" />
            <div className="phone-screen" style={bankVars}>
              <div className="phone-statusbar">
                <span>{now}</span>
                <span className="phone-signal">ZUSD</span>
              </div>

              <div className="phone-body">
                <div className="pa-brand"><span className="pa-brand-mark" />{bank.name}</div>
                {screen === 'home' && (
                  <>
                    <div className="pa-header">
                      <div className="pa-hello">{t.welcomeBack}</div>
                      <div className="pa-name">{persona.name.split(' ')[0]}</div>
                    </div>
                    <div className="pa-balance-card">
                      <div className="pa-balance-label">{t.availableBalance}</div>
                      <div className="pa-balance">
                        {formatZusd(channel)}
                        <span className="unit">ZUSD</span>
                      </div>
                      <div className="pa-card-foot">
                        <span>{bank.name}</span>
                        <span>•••• {address.slice(-4)}</span>
                      </div>
                    </div>
                    <div className="pa-actions">
                      <button className="pa-action" onClick={() => setScreen('send')}>
                        <span className="ic"><IconSend size={18} /></span>
                        <span className="lbl">{t.send}</span>
                      </button>
                      <button className="pa-action" onClick={openWithdraw} disabled={channel <= 0}>
                        <span className="ic"><IconReceive size={18} /></span>
                        <span className="lbl">{t.withdraw}</span>
                      </button>
                    </div>
                    <div className="pa-section-title">{t.recent}</div>
                    {activity.length > 0 ? (
                      renderActivity(activity.slice(0, 4))
                    ) : (
                      <div className="empty" style={{ padding: '18px 0' }}>
                        {activityLoading ? t.loading : t.noTx}
                      </div>
                    )}
                  </>
                )}

                {screen === 'send' && (
                  <>
                    <div className="pa-header">
                      <div className="pa-name">{t.sendZusd}</div>
                      <div className="pa-hello">{t.balanceLine(formatZusd(channel))}</div>
                    </div>
                    <input
                      className="pf-amount"
                      placeholder="0.00"
                      inputMode="decimal"
                      value={amount}
                      onChange={(e) => setAmount(e.target.value)}
                    />
                    <div className="pa-section-title">{t.to}</div>
                    {others.map((o) => (
                      <button
                        key={o.id}
                        className={recipient === o.id ? 'pf-recipient sel' : 'pf-recipient'}
                        onClick={() => setRecipient(o.id)}
                      >
                        <span className="avatar">{personaInitials(o.name)}</span>
                        <span>
                          <div style={{ fontWeight: 550 }}>{o.name}</div>
                          <div className="act-sub">{o.location}</div>
                        </span>
                      </button>
                    ))}
                    <button
                      className="btn btn-primary btn-block"
                      style={{ marginTop: 12 }}
                      disabled={busy || !amount || !recipient}
                      onClick={doSend}
                    >
                      {busy ? t.sending : t.sendBtn(amount || '0')}
                    </button>
                  </>
                )}

                {screen === 'activity' && (
                  <>
                    <div className="pa-header">
                      <div className="pa-name">{t.activity}</div>
                    </div>
                    {activity.length > 0 ? (
                      renderActivity(activity)
                    ) : (
                      <div className="empty" style={{ padding: '24px 0' }}>
                        {activityLoading ? t.loading : t.noTx}
                      </div>
                    )}
                  </>
                )}

                {screen === 'withdraw' && (
                  <>
                    <div className="pa-header">
                      <div className="pa-name">{t.withdraw}</div>
                      <div className="pa-hello">{t.balanceLine(formatZusd(channel))}</div>
                    </div>

                    {(wstep === 'form' || wstep === 'error') && (
                      <>
                        <input
                          className="pf-amount"
                          placeholder="0.00"
                          inputMode="decimal"
                          value={amount}
                          onChange={(e) => setAmount(e.target.value)}
                        />
                        <div className="pa-section-title">{t.to}</div>
                        <div className="pf-recipient" style={{ cursor: 'default' }}>
                          <span className="avatar"><IconReceive size={16} /></span>
                          <span>
                            <div style={{ fontWeight: 550 }}>{t.yourDevnetWallet}</div>
                            <div className="act-sub mono">{address.slice(0, 6)}…{address.slice(-6)}</div>
                          </span>
                        </div>
                        <div className="act-sub" style={{ marginTop: 8 }}>
                          {t.withdrawDesc}
                        </div>
                        {wstep === 'error' && <div className="tx-error" style={{ marginTop: 10 }}>{werr}</div>}
                        <button
                          className="btn btn-primary btn-block"
                          style={{ marginTop: 12 }}
                          disabled={!amount || parseFloat(amount) <= 0 || parseFloat(amount) > channel}
                          onClick={doWithdraw}
                        >
                          {t.withdrawBtn(amount || '0')}
                        </button>
                      </>
                    )}

                    {(wstep === 'burning' || wstep === 'releasing') && (
                      <div className="tx-flow" style={{ marginTop: 8 }}>
                        <div className={`tx-step ${wstep === 'burning' ? 'active' : 'done'}`}>
                          <span className="tx-ic">{wstep === 'burning' ? <span className="spinner" /> : '✓'}</span>
                          <span>{t.burning}</span>
                        </div>
                        <div className={`tx-step ${wstep === 'releasing' ? 'active' : ''}`}>
                          <span className="tx-ic">{wstep === 'releasing' ? <span className="spinner" /> : '○'}</span>
                          <span>{t.releasing}</span>
                        </div>
                        <a className="tx-link" href={explorerAddressUrl(address)} target="_blank" rel="noreferrer">
                          {t.viewWallet}
                        </a>
                      </div>
                    )}
                  </>
                )}

                {screen === 'sent' && lastSent && (
                  <div className="send-success">
                    <div className="success-badge">
                      <svg className="success-check" viewBox="0 0 52 52" width="60" height="60">
                        <circle cx="26" cy="26" r="24" />
                        <path d="M15 27 l7 7 l15 -16" />
                      </svg>
                    </div>
                    <div className="success-amount">{formatZusd(lastSent.amount)} ZUSD</div>
                    <div className="success-sub">
                      {lastSent.kind === 'withdrawn' ? t.withdrawnTo : t.sentTo(lastSent.to)}
                    </div>
                    {lastSent.kind === 'withdrawn' && (
                      <a className="tx-link" href={releaseSig ? explorerTxUrl(releaseSig) : explorerAddressUrl(address)} target="_blank" rel="noreferrer" style={{ marginTop: 10 }}>
                        {t.viewExplorer}
                      </a>
                    )}
                    <button className="btn btn-primary btn-block" style={{ marginTop: 18 }} onClick={() => setScreen('home')}>
                      {t.done}
                    </button>
                  </div>
                )}
              </div>

              <div className="phone-nav">
                <button className={screen === 'home' ? 'active' : ''} onClick={() => setScreen('home')}>
                  <IconHome size={20} /> {t.home}
                </button>
                <button className={screen === 'send' ? 'active' : ''} onClick={() => setScreen('send')}>
                  <IconSend size={20} /> {t.send}
                </button>
                <button className={screen === 'activity' ? 'active' : ''} onClick={() => setScreen('activity')}>
                  <IconActivity size={20} /> {t.activity}
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>

      {toast && <div className="toast">{toast}</div>}
    </>
  );
}
