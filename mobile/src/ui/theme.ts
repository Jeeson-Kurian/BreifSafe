/** Colours and spacing, matching the web app's teal and amber. */
export const colors = {
  brand: '#0f3d3e',
  brandSoft: '#e3eeec',
  accent: '#f2b632',
  background: '#f6f8f7',
  surface: '#ffffff',
  text: '#1b1f1e',
  muted: '#5b6563',
  border: '#d9e0de',
  danger: '#b42318',
  dangerSoft: '#fdecea',
  warn: '#8a5a00',
  warnSoft: '#fff4d6',
  ok: '#05603a',
  okSoft: '#e5f5ec',
  cloud: '#1d4ed8',
  cloudSoft: '#e8efff',
  redaction: '#fde68a',
} as const;

export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24 } as const;

export const radius = { sm: 6, md: 10, lg: 14 } as const;

export const font = {
  small: 13,
  body: 15,
  large: 17,
  title: 22,
  mono: 'monospace',
} as const;
