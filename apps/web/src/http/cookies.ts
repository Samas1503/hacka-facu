import "server-only";

import type { SessionCookieOptions } from "@hacka/backend/auth/session-manager";

export function sessionCookieHeader(
  value: string,
  opts: SessionCookieOptions,
): string {
  const parts = [
    `${opts.name}=${value}`,
    `Path=${opts.path}`,
    `Max-Age=${opts.maxAge}`,
    `SameSite=${opts.sameSite}`,
  ];
  if (opts.httpOnly) parts.push("HttpOnly");
  if (opts.secure) parts.push("Secure");
  return parts.join("; ");
}

export function clearSessionCookieHeader(
  opts: SessionCookieOptions,
): string {
  return [
    `${opts.name}=`,
    `Path=${opts.path}`,
    "Max-Age=0",
    `SameSite=${opts.sameSite}`,
    ...(opts.httpOnly ? ["HttpOnly"] : []),
    ...(opts.secure ? ["Secure"] : []),
  ].join("; ");
}
