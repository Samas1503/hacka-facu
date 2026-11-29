/**
 * Espejo en JS de los tokens de `tokens.css`, para materiales de three.js
 * (three no lee custom properties). Si cambiás un color, cambialo en los dos lados.
 */
export const PALETTE = {
  bg: "#070B14",
  bgRaised: "#0C1220",
  surface: "#111A2B",
  cube: "#E6EDF5",
  cubeDim: "#5B6577",
  cubeOff: "#2A3242",
  accent: "#5EEAD4",
  accentStrong: "#2DD4BF",
  ochre: "#D9A441",
  ochreStrong: "#F2C46B",
  text: "#EEF3F8",
  textMuted: "#94A3B8",
  textFaint: "#64748B",
  danger: "#F87171",
} as const;

export type PaletteKey = keyof typeof PALETTE;
