import type { UserRole } from "@hacka/shared/domain";
import { SessionManager } from "@/server/auth/session-manager";

export type Session = {
  userId: string;
  wallet: string;
  role: UserRole;
};

/** Override solo para tests; `undefined` = usar la implementación real. */
let sessionOverride: Session | null | undefined;

export function setSessionForTests(session: Session | null | undefined): void {
  sessionOverride = session;
}

export function resetSessionForTests(): void {
  sessionOverride = undefined;
}

function readSessionCookie(req: Request): string | null {
  const header = req.headers.get("cookie");
  if (!header) return null;
  for (const part of header.split(";")) {
    const [name, ...rest] = part.trim().split("=");
    if (name === "session") {
      return rest.join("=") || null;
    }
  }
  return null;
}

/**
 * Sesión actual: JWT HS256 en la cookie `session` (seguridad.md §2).
 * `null` si no hay cookie o el token es inválido/vencido.
 */
export async function getSession(req: Request): Promise<Session | null> {
  if (sessionOverride !== undefined) {
    return sessionOverride;
  }
  const token = readSessionCookie(req);
  if (!token) return null;
  try {
    return await new SessionManager().verify(token);
  } catch {
    // SESSION_SECRET no configurada: no autenticar.
    return null;
  }
}
