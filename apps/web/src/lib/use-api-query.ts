/* eslint-disable react-hooks/set-state-in-effect, react-hooks/refs -- bootstrap cliente: estas cargas son externas y dependen de la sesión demo */
"use client";

import { useEffect, useRef, useState } from "react";

export type ApiQueryState<T> = {
  data: T | null;
  error: Error | null;
  loading: boolean;
  refetch: () => void;
};

/**
 * Hook mínimo de data fetching para el dashboard (sin agregar dependencias el día de la demo).
 * `key` debe cambiar cuando cambian los inputs (rol/sesión/id); `fetcher` se guarda por referencia.
 */
export function useApiQuery<T>(key: string, fetcher: () => Promise<T>): ApiQueryState<T> {
  const fetcherRef = useRef(fetcher);
  fetcherRef.current = fetcher;
  const [nonce, setNonce] = useState(0);
  const [state, setState] = useState<Omit<ApiQueryState<T>, "refetch">>({
    data: null,
    error: null,
    loading: true,
  });

  useEffect(() => {
    let cancelled = false;
    setState((s) => ({ ...s, loading: true, error: null }));
    fetcherRef.current()
      .then((data) => {
        if (!cancelled) setState({ data, error: null, loading: false });
      })
      .catch((error) => {
        if (!cancelled) {
          setState({
            data: null,
            error: error instanceof Error ? error : new Error(String(error)),
            loading: false,
          });
        }
      });
    return () => {
      cancelled = true;
    };
  }, [key, nonce]);

  return {
    ...state,
    refetch: () => setNonce((n) => n + 1),
  };
}
