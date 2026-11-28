import "server-only";
import { FakeChain } from "@/server/chain/fake";
import type {
  ChainReader,
  ChainVerifier,
  TxBuilder,
} from "@/server/chain/ports";

/**
 * Registro lazy de dependencias (docs/specs/backend/arquitectura.md §1–§2).
 * Por ahora solo los puertos de cadena; los services se agregan en issues
 * posteriores.
 */
export type ContainerPorts = {
  txBuilder: TxBuilder;
  chainVerifier: ChainVerifier;
  chainReader: ChainReader;
};

let overrides: Partial<ContainerPorts> = {};
let fakeSingleton: FakeChain | undefined;

function getFakeChain(): FakeChain {
  if (!fakeSingleton) {
    fakeSingleton = new FakeChain();
  }
  return fakeSingleton;
}

export function getTxBuilder(): TxBuilder {
  return overrides.txBuilder ?? getFakeChain();
}

export function getChainVerifier(): ChainVerifier {
  return overrides.chainVerifier ?? getFakeChain();
}

export function getChainReader(): ChainReader {
  return overrides.chainReader ?? getFakeChain();
}

/** Inyecta dependencias en tests (o FakeChain custom). */
export function overrideContainer(partial: Partial<ContainerPorts>): void {
  overrides = { ...overrides, ...partial };
}

export function resetContainer(): void {
  overrides = {};
  fakeSingleton = undefined;
}
