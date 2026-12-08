export const colors = {
  bg: '#16171a',
  surface: '#202125',
  surfaceRaised: '#2a2b30',
  border: '#3a3c42',
  text: '#f3f3f1',
  muted: '#9b9ea5',
  accent: '#f0873a', // chalk orange: done sets and the main action only
  accentDim: 'rgba(240, 135, 58, 0.18)',
  good: '#5cc48a',
  bad: '#e5685c',
};

export const space = (n: number) => n * 8;

export const type = {
  title: { fontSize: 26, fontWeight: '700' as const, color: colors.text },
  heading: { fontSize: 18, fontWeight: '700' as const, color: colors.text },
  body: { fontSize: 16, color: colors.text },
  small: { fontSize: 13, color: colors.muted },
  number: { fontSize: 20, fontWeight: '700' as const, color: colors.text, fontVariant: ['tabular-nums' as const] },
};
