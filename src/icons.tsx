// Minimal monochrome line icons (currentColor). No emojis.
type P = { size?: number; strokeWidth?: number };
const base = (size = 18, sw = 1.6) => ({
  width: size,
  height: size,
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: sw,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
});

export const IconDashboard = ({ size, strokeWidth }: P) => (
  <svg {...base(size, strokeWidth)}><rect x="3" y="3" width="7" height="9" rx="1.5" /><rect x="14" y="3" width="7" height="5" rx="1.5" /><rect x="14" y="12" width="7" height="9" rx="1.5" /><rect x="3" y="16" width="7" height="5" rx="1.5" /></svg>
);
export const IconSend = ({ size, strokeWidth }: P) => (
  <svg {...base(size, strokeWidth)}><line x1="7" y1="17" x2="17" y2="7" /><polyline points="8 7 17 7 17 16" /></svg>
);
export const IconReceive = ({ size, strokeWidth }: P) => (
  <svg {...base(size, strokeWidth)}><line x1="17" y1="7" x2="7" y2="17" /><polyline points="16 17 7 17 7 8" /></svg>
);
export const IconActivity = ({ size, strokeWidth }: P) => (
  <svg {...base(size, strokeWidth)}><polyline points="3 12 7 12 10 4 14 20 17 12 21 12" /></svg>
);
export const IconGlobe = ({ size, strokeWidth }: P) => (
  <svg {...base(size, strokeWidth)}><circle cx="12" cy="12" r="9" /><path d="M3 12h18" /><path d="M12 3c3 3.5 3 14.5 0 18M12 3c-3 3.5-3 14.5 0 18" /></svg>
);
export const IconHome = ({ size, strokeWidth }: P) => (
  <svg {...base(size, strokeWidth)}><path d="M4 11l8-7 8 7" /><path d="M6 10v9h12v-9" /></svg>
);
export const IconPlus = ({ size, strokeWidth }: P) => (
  <svg {...base(size, strokeWidth)}><line x1="12" y1="5" x2="12" y2="19" /><line x1="5" y1="12" x2="19" y2="12" /></svg>
);
export const IconWallet = ({ size, strokeWidth }: P) => (
  <svg {...base(size, strokeWidth)}><rect x="3" y="6" width="18" height="13" rx="2.5" /><path d="M16 12h2" /><path d="M3 9h13a2 2 0 0 1 2 2" /></svg>
);
export const IconCopy = ({ size, strokeWidth }: P) => (
  <svg {...base(size, strokeWidth)}><rect x="9" y="9" width="11" height="11" rx="2" /><path d="M5 15V5a2 2 0 0 1 2-2h10" /></svg>
);
export const IconChevron = ({ size, strokeWidth }: P) => (
  <svg {...base(size, strokeWidth)}><polyline points="9 6 15 12 9 18" /></svg>
);
export const IconUsers = ({ size, strokeWidth }: P) => (
  <svg {...base(size, strokeWidth)}><circle cx="9" cy="8" r="3.2" /><path d="M3.5 19a5.5 5.5 0 0 1 11 0" /><path d="M16 5.2a3 3 0 0 1 0 5.6" /><path d="M17.5 19a5 5 0 0 0-3-4.6" /></svg>
);
