// Puerto de auditoría (clases.md §2 AuditService / seguridad.md §6).
// Nunca registrar secretos, documentos ni el CUIT completo.
export interface AuditEvent {
  action: string; // p.ej. "LOGIN", "LOGOUT"
  actorId?: string | null;
  actorWallet?: string;
  entityType?: string;
  entityId?: string;
  metadata?: Record<string, unknown>;
  requestId?: string;
  at?: Date;
}

export interface AuditLog {
  log(event: AuditEvent): Promise<void>;
}
