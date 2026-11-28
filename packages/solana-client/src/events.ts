import type { ReadonlyUint8Array } from "@solana/kit";

import {
  parseAttestationRefreshedEvent,
  parseAttestationRevokedEvent,
  parseCompanyAttestedEvent,
  parseConsortiumCreatedEvent,
  parseConsortiumRefundedEvent,
  parseConsortiumSealedEvent,
  parseExpensePaidEvent,
  parseFundReleasedEvent,
  parseMemberFundedEvent,
  parseMemberWithdrewEvent,
  parseOutcomeSetEvent,
  parsePaymentDistributedEvent,
  type AttestationRefreshedEvent,
  type AttestationRevokedEvent,
  type CompanyAttestedEvent,
  type ConsortiumCreatedEvent,
  type ConsortiumRefundedEvent,
  type ConsortiumSealedEvent,
  type ExpensePaidEvent,
  type FundReleasedEvent,
  type MemberFundedEvent,
  type MemberWithdrewEvent,
  type OutcomeSetEvent,
  type PaymentDistributedEvent,
} from "./generated/events";
import {
  ConsortiumBuilderEvent,
  identifyConsortiumBuilderEvent,
} from "./generated/programs";

export const EVENT_IX_TAG_LE = new Uint8Array([228, 69, 165, 46, 81, 203, 154, 29]);

export function stripEventCpiTag(data: ReadonlyUint8Array): ReadonlyUint8Array {
  if (
    data.length < 8 ||
    !EVENT_IX_TAG_LE.every((byte, index) => data[index] === byte)
  ) {
    throw new Error("No es una inner instruction de evento Anchor emit_cpi");
  }
  return data.slice(8);
}

export type DecodedConsortiumBuilderEvent =
  | { kind: ConsortiumBuilderEvent.AttestationRefreshed; data: AttestationRefreshedEvent }
  | { kind: ConsortiumBuilderEvent.AttestationRevoked; data: AttestationRevokedEvent }
  | { kind: ConsortiumBuilderEvent.CompanyAttested; data: CompanyAttestedEvent }
  | { kind: ConsortiumBuilderEvent.ConsortiumCreated; data: ConsortiumCreatedEvent }
  | { kind: ConsortiumBuilderEvent.ConsortiumRefunded; data: ConsortiumRefundedEvent }
  | { kind: ConsortiumBuilderEvent.ConsortiumSealed; data: ConsortiumSealedEvent }
  | { kind: ConsortiumBuilderEvent.ExpensePaid; data: ExpensePaidEvent }
  | { kind: ConsortiumBuilderEvent.FundReleased; data: FundReleasedEvent }
  | { kind: ConsortiumBuilderEvent.MemberFunded; data: MemberFundedEvent }
  | { kind: ConsortiumBuilderEvent.MemberWithdrew; data: MemberWithdrewEvent }
  | { kind: ConsortiumBuilderEvent.OutcomeSet; data: OutcomeSetEvent }
  | { kind: ConsortiumBuilderEvent.PaymentDistributed; data: PaymentDistributedEvent };

export function decodeConsortiumBuilderEventCpi(
  innerInstructionData: ReadonlyUint8Array,
): DecodedConsortiumBuilderEvent {
  const payload = stripEventCpiTag(innerInstructionData);
  const kind = identifyConsortiumBuilderEvent(payload);
  switch (kind) {
    case ConsortiumBuilderEvent.AttestationRefreshed:
      return { kind, data: parseAttestationRefreshedEvent(payload) };
    case ConsortiumBuilderEvent.AttestationRevoked:
      return { kind, data: parseAttestationRevokedEvent(payload) };
    case ConsortiumBuilderEvent.CompanyAttested:
      return { kind, data: parseCompanyAttestedEvent(payload) };
    case ConsortiumBuilderEvent.ConsortiumCreated:
      return { kind, data: parseConsortiumCreatedEvent(payload) };
    case ConsortiumBuilderEvent.ConsortiumRefunded:
      return { kind, data: parseConsortiumRefundedEvent(payload) };
    case ConsortiumBuilderEvent.ConsortiumSealed:
      return { kind, data: parseConsortiumSealedEvent(payload) };
    case ConsortiumBuilderEvent.ExpensePaid:
      return { kind, data: parseExpensePaidEvent(payload) };
    case ConsortiumBuilderEvent.FundReleased:
      return { kind, data: parseFundReleasedEvent(payload) };
    case ConsortiumBuilderEvent.MemberFunded:
      return { kind, data: parseMemberFundedEvent(payload) };
    case ConsortiumBuilderEvent.MemberWithdrew:
      return { kind, data: parseMemberWithdrewEvent(payload) };
    case ConsortiumBuilderEvent.OutcomeSet:
      return { kind, data: parseOutcomeSetEvent(payload) };
    case ConsortiumBuilderEvent.PaymentDistributed:
      return { kind, data: parsePaymentDistributedEvent(payload) };
    default: {
      const exhaustiveCheck: never = kind;
      throw new Error(`Evento consortium_builder no soportado: ${exhaustiveCheck}`);
    }
  }
}
