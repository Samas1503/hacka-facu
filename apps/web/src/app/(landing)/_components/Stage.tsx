"use client";

import dynamic from "next/dynamic";
import { Component, useSyncExternalStore, type ReactNode } from "react";
import { Ficha } from "./Ficha";
import { Hud } from "./Hud";

// La escena WebGL solo existe en el cliente: el titular ya está en el HTML cuando esto carga.
const Scene = dynamic(() => import("./Scene"), { ssr: false });

let webglSupport: boolean | undefined;
function hasWebGL(): boolean {
  if (webglSupport === undefined) {
    try {
      const canvas = document.createElement("canvas");
      webglSupport = Boolean(canvas.getContext("webgl2") ?? canvas.getContext("webgl"));
    } catch {
      webglSupport = false;
    }
  }
  return webglSupport;
}

const noopSubscribe = () => () => {};

// Sin WebGL (aceleración por hardware apagada, GPU bloqueada) la landing sigue funcionando sin el tablero.
class SceneBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? <div className="lp-canvas" aria-hidden="true" /> : this.props.children;
  }
}

export function Stage() {
  const webgl = useSyncExternalStore(noopSubscribe, hasWebGL, () => false);
  return (
    <>
      {webgl ? (
        <SceneBoundary>
          <Scene />
        </SceneBoundary>
      ) : (
        <div className="lp-canvas" aria-hidden="true" />
      )}
      <Hud />
      <Ficha />
    </>
  );
}
