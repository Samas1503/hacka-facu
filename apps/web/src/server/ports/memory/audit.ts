import type { AuditEvent, AuditLog } from "@/server/ports/audit";

// Adaptador en memoria para dev y tests. TODO(#6): auditRepo(db) persiste en
// la tabla audit_log de Neon.
export class MemoryAuditLog implements AuditLog {
  readonly events: AuditEvent[] = [];

  async log(event: AuditEvent): Promise<void> {
    this.events.push({ ...event, at: event.at ?? new Date() });
  }
}
