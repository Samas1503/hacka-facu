// CUIT: normalización, dígito verificador (módulo 11 oficial ARCA/AFIP)
// y enmascarado (nunca se expone el CUIT completo — seguridad.md §3/§4).

const CUIT_WEIGHTS = [5, 4, 3, 2, 7, 6, 5, 4, 3, 2] as const;

/** Solo los dígitos; lanza si no son 11. */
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

/** 30-XXXXXXXX-9: primeros 2 y último dígito visibles. */
export function maskCuit(cuit: string): string {
  const digits = normalizeCuit(cuit);
  return `${digits.slice(0, 2)}-XXXXXXXX-${digits.slice(10)}`;
}
