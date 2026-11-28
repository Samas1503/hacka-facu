// CUIT: normalización y dígito verificador (módulo 11 ARCA/AFIP).
// Copia local de apps/web/src/shared/cuit.ts — no importar desde apps.

const CUIT_WEIGHTS = [5, 4, 3, 2, 7, 6, 5, 4, 3, 2] as const;

export function normalizeCuit(cuit: string): string {
  const digits = cuit.replace(/\D/g, "");
  if (digits.length !== 11) {
    throw new Error("CUIT inválido: debe tener 11 dígitos");
  }
  return digits;
}

export function isValidCuit(cuit: string): boolean {
  const digits = cuit.replace(/\D/g, "");
  if (digits.length !== 11) return false;

  let sum = 0;
  for (let i = 0; i < 10; i++) {
    sum += Number(digits[i]) * CUIT_WEIGHTS[i];
  }
  const mod = sum % 11;
  let dv = 11 - mod;
  if (dv === 11) dv = 0;
  else if (dv === 10) dv = 9;
  return dv === Number(digits[10]);
}

/** Construye un CUIT de 11 dígitos con DV válido a partir de un prefijo de 10 dígitos. */
export function buildCuit(base10: string): string {
  const digits = base10.replace(/\D/g, "");
  if (digits.length !== 10) {
    throw new Error("buildCuit: se necesitan exactamente 10 dígitos base");
  }
  let sum = 0;
  for (let i = 0; i < 10; i++) {
    sum += Number(digits[i]) * CUIT_WEIGHTS[i];
  }
  const mod = sum % 11;
  let dv = 11 - mod;
  if (dv === 11) dv = 0;
  else if (dv === 10) dv = 9;
  return `${digits}${dv}`;
}
