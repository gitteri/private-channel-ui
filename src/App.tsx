import { useEffect, useState } from 'react';
import { USER_PERSONAS, personaInitials } from './config';
import { loadPersonaSigners, type PersonaSigners } from './lib/wallets';
import { useBalances } from './lib/useBalances';
import { parseHash, buildHash, type Nav, type Perspective } from './lib/route';
import { IconDashboard, IconActivity } from './icons';
import AdminView from './views/AdminView';
import UserView from './views/UserView';
import ExplorerView from './views/ExplorerView';

export default function App() {
  const [signers, setSigners] = useState<PersonaSigners | null>(null);
  const [error, setError] = useState<string | null>(null);
  const initial = parseHash(window.location.hash);
  const [nav, setNav] = useState<Nav>(initial.nav);
  const [perspective, setPerspective] = useState<Perspective>(initial.perspective);
  const [explorerSig, setExplorerSig] = useState<string | null>(initial.sig);
  const { balances, refresh } = useBalances(signers);

  // Open a channel transaction in the in-app explorer from a given perspective.
  const openTx = (signature: string, persp: Perspective) => {
    setPerspective(persp);
    setExplorerSig(signature);
    setNav('explorer');
  };

  // Keep the URL in sync with view state (deep-linkable + refresh-safe), and
  // react to manual edits / back-forward.
  useEffect(() => {
    const hash = buildHash({ nav, perspective, sig: explorerSig });
    if (window.location.hash !== hash) window.history.replaceState(null, '', hash);
  }, [nav, perspective, explorerSig]);

  useEffect(() => {
    const onHash = () => {
      const s = parseHash(window.location.hash);
      setNav(s.nav);
      setPerspective(s.perspective);
      setExplorerSig(s.sig);
    };
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  useEffect(() => {
    loadPersonaSigners()
      .then(setSigners)
      .catch((e) => setError(e instanceof Error ? e.message : String(e)));
  }, []);

  if (error) return <div className="boot error">Failed to load wallets: {error}</div>;
  if (!signers) return <div className="boot">Loading…</div>;

  return (
    <div className="layout">
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-mark">Z</div>
          <div>
            <div className="brand-name">ZUSD</div>
            <div className="brand-sub">Solana Private Channels</div>
          </div>
        </div>

        <div className="nav-section">
          <div className="nav-label">Operator</div>
          <button className={nav === 'admin' ? 'nav-item active' : 'nav-item'} onClick={() => setNav('admin')}>
            <span className="nav-icon">
              <IconDashboard />
            </span>
            <span className="nav-item-body">
              <span className="nav-item-title">Admin Console</span>
            </span>
          </button>
          <button className={nav === 'explorer' ? 'nav-item active' : 'nav-item'} onClick={() => { setExplorerSig(null); setNav('explorer'); }}>
            <span className="nav-icon">
              <IconActivity />
            </span>
            <span className="nav-item-body">
              <span className="nav-item-title">Channel Explorer</span>
            </span>
          </button>
        </div>

        <div className="nav-section">
          <div className="nav-label">Accounts</div>
          {USER_PERSONAS.map((p) => (
            <button
              key={p.id}
              className={nav === p.id ? 'nav-item active' : 'nav-item'}
              onClick={() => setNav(p.id)}
            >
              <span className="avatar">{personaInitials(p.name)}</span>
              <span className="nav-item-body">
                <span className="nav-item-title">{p.name}</span>
                <span className="nav-item-sub">{p.location}</span>
              </span>
            </button>
          ))}
        </div>

        <div className="sidebar-foot">
          <span className="dot" />
          devnet · connected
        </div>
      </aside>

      <section className="main">
        {nav === 'admin' ? (
          <AdminView signers={signers} balances={balances} refresh={refresh} openTx={openTx} />
        ) : nav === 'explorer' ? (
          <ExplorerView
            signers={signers}
            perspective={perspective}
            setPerspective={setPerspective}
            selectedSignature={explorerSig}
            openTx={openTx}
          />
        ) : (
          // key by persona so switching accounts resets phone state (screen,
          // form, activity) instead of briefly showing the previous user's data.
          <UserView key={nav} personaId={nav} signers={signers} balances={balances} refresh={refresh} openTx={openTx} />
        )}
      </section>
    </div>
  );
}
