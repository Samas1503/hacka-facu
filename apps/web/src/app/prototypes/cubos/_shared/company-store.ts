"use client";

import { useSyncExternalStore } from "react";
import { getCompany, type Company, type CompanyStatus } from "./landing-data";

/**
 * Store mínimo (sin dependencias, a nivel de módulo) de "qué PyME se está mirando".
 * Es un módulo y no un Context a propósito: se puede llamar desde handlers de three.js,
 * timelines de GSAP o `useFrame`, sin importar en qué árbol/reconciler de React estés.
 *
 * - hover  → vista previa compacta (no captura el puntero, no roba foco).
 * - select → ficha completa fijada, con botón de cierre y Esc.
 */

export interface CompanySelectionOptions {
  /**
   * Muestra la ficha con otro estado que el de los datos. Para el cubo del paso 1, que en los
   * datos está PENDING_VERIFICATION pero la escena ya lo mostró VERIFIED.
   */
  status?: CompanyStatus;
  /** Hash a mostrar si `status` lo vuelve VERIFIED y la empresa no tenía atestación. */
  attestationHash?: string;
}

export interface CompanySheetState {
  selectedId: string | null;
  hoveredId: string | null;
  selectedOptions: CompanySelectionOptions | undefined;
  hoveredOptions: CompanySelectionOptions | undefined;
}

let state: CompanySheetState = {
  selectedId: null,
  hoveredId: null,
  selectedOptions: undefined,
  hoveredOptions: undefined,
};
const listeners = new Set<() => void>();

function set(next: Partial<CompanySheetState>) {
  state = { ...state, ...next };
  listeners.forEach((l) => l());
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
}

/** Fija la ficha completa de una PyME. `null` la cierra. Ids desconocidos se ignoran. */
export function selectCompany(id: string | null, options?: CompanySelectionOptions): void {
  if (id !== null && !getCompany(id)) return;
  if (state.selectedId === id && state.selectedOptions === options) return;
  set({ selectedId: id, selectedOptions: id === null ? undefined : options });
}

/** Como `selectCompany`, pero si ya está fijada esa misma PyME, la cierra. */
export function toggleCompany(id: string, options?: CompanySelectionOptions): void {
  selectCompany(state.selectedId === id ? null : id, options);
}

/** Vista previa por hover. Llamá `hoverCompany(null)` en onPointerOut. */
export function hoverCompany(id: string | null, options?: CompanySelectionOptions): void {
  if (id !== null && !getCompany(id)) return;
  if (state.hoveredId === id) return;
  set({ hoveredId: id, hoveredOptions: id === null ? undefined : options });
}

/** Cierra ficha y hover (el harness lo llama al cambiar de variante). */
export function clearCompany(): void {
  if (state.selectedId === null && state.hoveredId === null) return;
  set({ selectedId: null, hoveredId: null, selectedOptions: undefined, hoveredOptions: undefined });
}

/** Lectura sin suscripción, para `useFrame`: `getCompanySheetState().hoveredId`. */
export function getCompanySheetState(): CompanySheetState {
  return state;
}

/** Suscripción manual (fuera de React). Devuelve la función para desuscribirse. */
export function subscribeCompanySheet(listener: () => void): () => void {
  return subscribe(listener);
}

const getServerState = () => state;

/** Estado completo, reactivo. */
export function useCompanySheetState(): CompanySheetState {
  return useSyncExternalStore(subscribe, getCompanySheetState, getServerState);
}

/** Id de la PyME fijada (o null). Re-renderiza solo cuando cambia. */
export function useSelectedCompanyId(): string | null {
  return useSyncExternalStore(subscribe, () => state.selectedId, () => null);
}

/** Id de la PyME bajo el puntero (o null). */
export function useHoveredCompanyId(): string | null {
  return useSyncExternalStore(subscribe, () => state.hoveredId, () => null);
}

/** La PyME que la ficha está mostrando: la fijada o, si no hay, la del hover. */
export function useActiveCompany(): { company: Company; pinned: boolean; options?: CompanySelectionOptions } | null {
  const s = useCompanySheetState();
  const pinned = s.selectedId !== null;
  const id = s.selectedId ?? s.hoveredId;
  const company = id ? getCompany(id) : undefined;
  if (!company) return null;
  return { company, pinned, options: pinned ? s.selectedOptions : s.hoveredOptions };
}
