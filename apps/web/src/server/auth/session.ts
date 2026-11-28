import type { UserRole } from "@/shared/domain";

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

/**
 * Puerto de sesión. Issue #7 lo implementa con JWT; por ahora siempre `null`
 * salvo override de tests.
 */
export async function getSession(req: Request): Promise<Session | null> {
  void req; // JWT en issue #7
  if (sessionOverride !== undefined) {
    return sessionOverride;
  }
  return null;
}
