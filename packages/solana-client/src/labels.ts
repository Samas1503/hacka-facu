import * as consortiumErrors from "./generated/errors";
import type { ConsortiumBuilderError } from "./generated/errors";
import { ConsortiumStatus } from "./generated/types";

export function consortiumStatusLabel(status: ConsortiumStatus): string {
  switch (status) {
    case ConsortiumStatus.Open:
      return "Abierto";
    case ConsortiumStatus.Sealed:
      return "Sellado";
    case ConsortiumStatus.Awarded:
      return "Adjudicado";
    case ConsortiumStatus.Lost:
      return "No adjudicado";
    case ConsortiumStatus.Refunded:
      return "Reembolsado";
    case ConsortiumStatus.Closed:
      return "Cerrado";
  }
}

export function consortiumErrorLabel(code: ConsortiumBuilderError): string {
  switch (code) {
    case consortiumErrors.CONSORTIUM_BUILDER_ERROR__UNAUTHORIZED: return "No autorizado";
    case consortiumErrors.CONSORTIUM_BUILDER_ERROR__INVALID_ATTESTER: return "Attester inválido";
    case consortiumErrors.CONSORTIUM_BUILDER_ERROR__ATTESTATION_REVOKED: return "La attestation está revocada";
    case consortiumErrors.CONSORTIUM_BUILDER_ERROR__ATTESTATION_EXPIRED: return "La attestation está vencida";
    case consortiumErrors.CONSORTIUM_BUILDER_ERROR__ATTESTATION_MISMATCH: return "La attestation no corresponde al miembro";
    case consortiumErrors.CONSORTIUM_BUILDER_ERROR__TOO_MANY_MEMBERS: return "Demasiados miembros";
    case consortiumErrors.CONSORTIUM_BUILDER_ERROR__TOO_FEW_MEMBERS: return "Se requieren al menos dos miembros";
    case consortiumErrors.CONSORTIUM_BUILDER_ERROR__DUPLICATE_MEMBER: return "Miembro duplicado";
    case consortiumErrors.CONSORTIUM_BUILDER_ERROR__INVALID_SHARES: return "Shares inválidos";
    case consortiumErrors.CONSORTIUM_BUILDER_ERROR__INSUFFICIENT_LOCAL_SHARE: return "El cupo local debe ser al menos 30%";
    case consortiumErrors.CONSORTIUM_BUILDER_ERROR__CREATOR_NOT_MEMBER: return "El creador debe ser miembro";
    case consortiumErrors.CONSORTIUM_BUILDER_ERROR__INVALID_DEADLINE: return "Deadline inválido";
    case consortiumErrors.CONSORTIUM_BUILDER_ERROR__INVALID_STATUS: return "Estado inválido";
    case consortiumErrors.CONSORTIUM_BUILDER_ERROR__DEADLINE_PASSED: return "Deadline vencido";
    case consortiumErrors.CONSORTIUM_BUILDER_ERROR__DEADLINE_NOT_REACHED: return "Deadline aún no alcanzado";
    case consortiumErrors.CONSORTIUM_BUILDER_ERROR__ALREADY_SIGNED: return "El miembro ya firmó";
    case consortiumErrors.CONSORTIUM_BUILDER_ERROR__NOT_SIGNED: return "El miembro no firmó";
    case consortiumErrors.CONSORTIUM_BUILDER_ERROR__NOT_MEMBER: return "No es miembro";
    case consortiumErrors.CONSORTIUM_BUILDER_ERROR__INVALID_TOKEN_ACCOUNT: return "Token account inválida";
    case consortiumErrors.CONSORTIUM_BUILDER_ERROR__INVALID_AMOUNT: return "Monto inválido";
    case consortiumErrors.CONSORTIUM_BUILDER_ERROR__INVALID_HASH: return "Hash inválido";
    case consortiumErrors.CONSORTIUM_BUILDER_ERROR__FEE_TOO_HIGH: return "El fee máximo es 100 bps (1%)";
    case consortiumErrors.CONSORTIUM_BUILDER_ERROR__MATH_OVERFLOW: return "Overflow aritmético";
    case consortiumErrors.CONSORTIUM_BUILDER_ERROR__RESERVE_TOO_HIGH: return "La reserva máxima es 3000 bps (30%)";
    case consortiumErrors.CONSORTIUM_BUILDER_ERROR__INSUFFICIENT_RESERVE: return "Reserva insuficiente";
    case consortiumErrors.CONSORTIUM_BUILDER_ERROR__TOO_MANY_PAYEES: return "Demasiados destinatarios de gastos";
    case consortiumErrors.CONSORTIUM_BUILDER_ERROR__DUPLICATE_PAYEE: return "Destinatario de gastos duplicado";
    case consortiumErrors.CONSORTIUM_BUILDER_ERROR__MISSING_PAYEES: return "Faltan destinatarios para la reserva";
    case consortiumErrors.CONSORTIUM_BUILDER_ERROR__PAYEE_NOT_ALLOWED: return "Destinatario no permitido";
  }
}
