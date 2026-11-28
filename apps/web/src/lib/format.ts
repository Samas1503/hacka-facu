// Montos en USDC como número de dólares (la UI ya recibe unidades convertidas).
const usd = new Intl.NumberFormat("es-AR", { maximumFractionDigits: 0 });
const usd2 = new Intl.NumberFormat("es-AR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export const formatUsdc = (n: number, decimals = false) => `${(decimals ? usd2 : usd).format(n)} USDC`;
export const formatNumber = (n: number) => usd.format(n);
export const bpsToPct = (bps: number) => `${(bps / 100).toLocaleString("es-AR", { maximumFractionDigits: 1 })}%`;
export const shortHash = (h: string, n = 4) => (h.length <= n * 2 + 1 ? h : `${h.slice(0, n)}…${h.slice(-n)}`);

// Hora de Argentina fija: el deploy corre en UTC pero el negocio es jujeño.
const day = new Intl.DateTimeFormat("es-AR", { day: "numeric", month: "short", timeZone: "America/Argentina/Buenos_Aires" });
const dayTime = new Intl.DateTimeFormat("es-AR", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "America/Argentina/Buenos_Aires" });
export const formatDate = (iso: string) => day.format(new Date(iso));
export const formatDateTime = (iso: string) => dayTime.format(new Date(iso));

/** Color de identidad de cada socio: orden fijo por posición en el consorcio, nunca por ranking. */
export const memberColor = (index: number) => `var(--chart-${(index % 5) + 1})`;
