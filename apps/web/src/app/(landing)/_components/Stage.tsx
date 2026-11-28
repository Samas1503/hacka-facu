"use client";

import dynamic from "next/dynamic";
import { Ficha } from "./Ficha";
import { Hud } from "./Hud";

// La escena WebGL solo existe en el cliente: el titular ya está en el HTML cuando esto carga.
const Scene = dynamic(() => import("./Scene"), { ssr: false });

export function Stage() {
  return (
    <>
      <Scene />
      <Hud />
      <Ficha />
    </>
  );
}
