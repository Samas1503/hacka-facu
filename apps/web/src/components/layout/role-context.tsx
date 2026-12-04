/* eslint-disable react-hooks/set-state-in-effect -- bootstrap cliente: estas cargas son externas y dependen de la sesión demo */
"use client";

import { createSignableMessage, getBase58Decoder } from "@solana/kit";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
} from "react";
import { apiFetch, apiErrorMessage } from "@/lib/api-client";
import { getDemoWallet, getDemoWalletSigner } from "@/lib/demo-wallets";
import { AuthNonceResponse, AuthVerifyResponse, MeResponse, type MeResponse as Me } from "@consorcios/shared/api/auth";

// Roles del modo demo (Devnet). Cada uno mapea a una burner wallet de NEXT_PUBLIC_DEMO_WALLETS (#4).
export const DEMO_ROLES = [
  { id: "pyme1", label: "Metalúrgica Puna SRL", kind: "pyme" },
  { id: "pyme2", label: "Logística Quebrada SA", kind: "pyme" },
  { id: "pyme3", label: "Vialidad Humahuaca SRL", kind: "pyme" },
  { id: "minera", label: "La minera", kind: "minera" },
  { id: "attester", label: "La plataforma (verificador)", kind: "attester" },
] as const;

export type DemoRole = (typeof DEMO_ROLES)[number];

export type DemoSession = {
  status: "disabled" | "idle" | "signing-in" | "ready" | "error";
  wallet: string | null;
  me: Me | null;
  error: string | null;
  /** Cambia en cada login exitoso: las páginas lo usan como dependencia de refetch. */
  authVersion: number;
};

type Ctx = {
  role: DemoRole;
  setRoleId: (id: DemoRole["id"]) => void;
  session: DemoSession;
  retryLogin: () => void;
  logout: () => Promise<void>;
};

const RoleContext = createContext<Ctx | null>(null);

const KEY = "demo-role";
const listeners = new Set<() => void>();

function subscribe(cb: () => void) {
  listeners.add(cb);
  window.addEventListener("storage", cb);
  return () => {
    listeners.delete(cb);
    window.removeEventListener("storage", cb);
  };
}

function issuedAtFromSiwsMessage(message: string): string {
  const line = message.split("\n").find((l) => l.startsWith("Issued At: "));
  if (!line) throw new Error("El mensaje SIWS no incluye Issued At");
  return line.slice("Issued At: ".length).trim();
}

/** Login SIWS completo de una burner. La sesión queda en cookie httpOnly. */
async function loginWithBurner(roleId: string): Promise<Me> {
  const wallet = getDemoWallet(roleId);
  if (!wallet) {
    throw new Error("Faltan las burner wallets de demo en NEXT_PUBLIC_DEMO_WALLETS");
  }
  const nonce = await apiFetch(
    `/api/auth/nonce?wallet=${encodeURIComponent(wallet.publicKey)}`,
    AuthNonceResponse,
  );
  const signer = await getDemoWalletSigner(roleId);
  const messageBytes = new TextEncoder().encode(nonce.message);
  const [signed] = await signer.signMessages([createSignableMessage(messageBytes)]);
  const signatureBytes = Object.values(signed)[0];
  if (!signatureBytes) throw new Error("La burner no devolvió la firma SIWS");
  const signature = getBase58Decoder().decode(signatureBytes);
  await apiFetch("/api/auth/verify", AuthVerifyResponse, {
    method: "POST",
    body: {
      wallet: wallet.publicKey,
      signature,
      nonce: nonce.nonce,
      issuedAt: issuedAtFromSiwsMessage(nonce.message),
    },
  });
  return apiFetch("/api/me", MeResponse);
}

// Dedupe de logins concurrentes (React StrictMode / cambios rápidos de rol).
const inflightLogins = new Map<string, Promise<Me>>();
function loginOnce(roleId: string): Promise<Me> {
  const existing = inflightLogins.get(roleId);
  if (existing) return existing;
  const promise = loginWithBurner(roleId).finally(() => {
    inflightLogins.delete(roleId);
  });
  inflightLogins.set(roleId, promise);
  return promise;
}

export function RoleProvider({ children }: { children: React.ReactNode }) {
  const roleId = useSyncExternalStore(
    subscribe,
    () => localStorage.getItem(KEY) ?? "pyme1",
    () => "pyme1",
  );
  const role = DEMO_ROLES.find((r) => r.id === roleId) ?? DEMO_ROLES[0];
  const demoEnabled = process.env.NEXT_PUBLIC_DEMO_MODE === "1" || process.env.NEXT_PUBLIC_DEMO_MODE === "true";
  const [session, setSession] = useState<DemoSession>({
    status: demoEnabled ? "idle" : "disabled",
    wallet: null,
    me: null,
    error: null,
    authVersion: 0,
  });
  const [loginNonce, setLoginNonce] = useState(0);

  useEffect(() => {
    if (!demoEnabled) return;
    let cancelled = false;
    setSession((s) => ({
      ...s,
      status: "signing-in",
      wallet: getDemoWallet(role.id)?.publicKey ?? null,
      error: null,
    }));
    loginOnce(role.id)
      .then((me) => {
        if (cancelled) return;
        setSession((s) => ({
          status: "ready",
          wallet: me.wallet,
          me,
          error: null,
          authVersion: s.authVersion + 1,
        }));
      })
      .catch((error) => {
        if (cancelled) return;
        setSession((s) => ({
          ...s,
          status: "error",
          me: null,
          error: apiErrorMessage(error),
        }));
      });
    return () => {
      cancelled = true;
    };
  }, [role.id, demoEnabled, loginNonce]);

  const setRoleId = useCallback((id: DemoRole["id"]) => {
    localStorage.setItem(KEY, id);
    listeners.forEach((l) => l());
  }, []);

  const retryLogin = useCallback(() => setLoginNonce((n) => n + 1), []);

  const logout = useCallback(async () => {
    await apiFetch("/api/auth/logout", undefined, { method: "POST", body: {} });
    setSession((s) => ({
      ...s,
      status: "idle",
      me: null,
      error: null,
    }));
  }, []);

  const value = useMemo<Ctx>(
    () => ({ role, setRoleId, session, retryLogin, logout }),
    [role, setRoleId, session, retryLogin, logout],
  );
  return <RoleContext.Provider value={value}>{children}</RoleContext.Provider>;
}

export function useRole() {
  const ctx = useContext(RoleContext);
  if (!ctx) throw new Error("useRole fuera de RoleProvider");
  return ctx;
}
