import { USER_PERSONAS, type PersonaId } from '../config';

// Lightweight hash routing (no router dependency) so views — and individual
// explorer transactions — are deep-linkable and survive a refresh.
//   #/admin
//   #/u/<personaId>
//   #/explorer/<perspective>            (perspective = admin | personaId)
//   #/explorer/<perspective>/<signature>

export type Nav = 'admin' | PersonaId | 'explorer';
// 'public' = an outside observer with no key (the general public / mainnet world).
export type Perspective = 'admin' | PersonaId | 'public';

export interface RouteState {
  nav: Nav;
  perspective: Perspective;
  sig: string | null;
}

const PERSONA_IDS = USER_PERSONAS.map((p) => p.id) as string[];
const isPersona = (s: string): s is PersonaId => PERSONA_IDS.includes(s);
const asPerspective = (s: string | undefined): Perspective =>
  s === 'admin' || s === 'public' || (s && isPersona(s)) ? (s as Perspective) : 'admin';

export function parseHash(hash: string): RouteState {
  const parts = hash.replace(/^#\/?/, '').split('/').filter(Boolean);
  const [a, b, c] = parts;
  if (a === 'explorer') return { nav: 'explorer', perspective: asPerspective(b), sig: c ?? null };
  if (a === 'u' && b && isPersona(b)) return { nav: b, perspective: 'admin', sig: null };
  return { nav: 'admin', perspective: 'admin', sig: null };
}

export function buildHash(s: RouteState): string {
  if (s.nav === 'explorer') return s.sig ? `#/explorer/${s.perspective}/${s.sig}` : `#/explorer/${s.perspective}`;
  if (s.nav === 'admin') return '#/admin';
  return `#/u/${s.nav}`;
}
