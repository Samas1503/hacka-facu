"use client";

import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { useEffect, useRef, useState } from "react";
import type { Camera, Group } from "three";
import { getCompanySheetState, hoverCompany, selectCompany, toggleCompany } from "../_lib/company-store";
import { PASSPORT_DEMO, RUBRO_LABEL, type RubroKey } from "../_lib/data";
import { useIsMobile } from "../_lib/hooks";
import { RubroIcon } from "../_lib/icons";
import { CUES, subscribeTimeline, timeline } from "../_lib/timeline";
import { COLORS, World } from "../_lib/world";

const RUBROS = Object.keys(RUBRO_LABEL) as RubroKey[];

function readSprites(host: HTMLElement | null): Partial<Record<RubroKey, string>> {
  const out: Partial<Record<RubroKey, string>> = {};
  host?.querySelectorAll<SVGElement>("svg[data-rubro]").forEach((svg) => {
    out[svg.dataset.rubro as RubroKey] = svg.outerHTML;
  });
  return out;
}

function Bridge({ mobile, sprites }: { mobile: boolean; sprites: React.RefObject<HTMLDivElement | null> }) {
  const group = useRef<Group>(null);
  const world = useRef<World | null>(null);
  const pointer = useRef({ x: 0, y: 0, inside: false });
  const cameraRef = useRef<Camera | null>(null);
  const gl = useThree((s) => s.gl);

  useEffect(() => {
    const host = group.current;
    if (!host) return;
    const w = new World({ mobile, sprites: readSprites(sprites.current) });
    host.add(w.root);
    world.current = w;
    return () => {
      world.current = null;
      host.remove(w.root);
      w.dispose();
    };
  }, [mobile, sprites]);

  useEffect(() => {
    const el = gl.domElement;
    const toNdc = (e: PointerEvent | MouseEvent) => {
      const r = el.getBoundingClientRect();
      pointer.current.x = ((e.clientX - r.left) / r.width) * 2 - 1;
      pointer.current.y = -((e.clientY - r.top) / r.height) * 2 + 1;
    };
    const onMove = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      toNdc(e);
      pointer.current.inside = true;
    };
    const onLeave = () => {
      pointer.current.inside = false;
      hoverCompany(null);
      el.style.cursor = "";
    };
    const onClick = (e: MouseEvent) => {
      toNdc(e);
      const camera = cameraRef.current;
      const id = camera ? (world.current?.pick(pointer.current.x, pointer.current.y, camera) ?? null) : null;
      if (!id) {
        selectCompany(null);
        return;
      }
      // El cubo del paso 01 figura "en verificación" en los datos; si la escena ya lo verificó,
      // la ficha tiene que decir lo mismo que se ve.
      const verifiedOnStage = id === PASSPORT_DEMO.companyId && timeline.s >= CUES.verified;
      toggleCompany(id, verifiedOnStage ? VERIFIED_ON_STAGE : undefined);
    };
    el.addEventListener("pointermove", onMove);
    el.addEventListener("pointerleave", onLeave);
    el.addEventListener("click", onClick);
    return () => {
      el.removeEventListener("pointermove", onMove);
      el.removeEventListener("pointerleave", onLeave);
      el.removeEventListener("click", onClick);
      hoverCompany(null);
    };
  }, [gl]);

  useFrame((state, dt) => {
    const w = world.current;
    if (!w) return;
    cameraRef.current = state.camera;
    w.update(state.camera, state.size, timeline, dt);
    if (pointer.current.inside) {
      const id = w.pick(pointer.current.x, pointer.current.y, state.camera);
      if (id !== getCompanySheetState().hoveredId) {
        hoverCompany(id);
        state.gl.domElement.style.cursor = id ? "pointer" : "";
      }
    }
  });

  return <group ref={group} />;
}

const VERIFIED_ON_STAGE = { status: "VERIFIED", attestationHash: PASSPORT_DEMO.attestationHash } as const;

export default function Scene() {
  const mobile = useIsMobile();
  const sprites = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(true);
  const activeRef = useRef(true);

  // Cuando el cierre tapa el tablero, se deja de renderizar.
  useEffect(
    () =>
      subscribeTimeline((tl) => {
        const on = tl.raw < 5.4;
        if (on !== activeRef.current) {
          activeRef.current = on;
          setActive(on);
        }
      }),
    [],
  );

  return (
    <div className="lp-canvas" aria-hidden="true">
      <div hidden ref={sprites}>
        {RUBROS.map((rubro) => (
          <RubroIcon
            key={rubro}
            icon={rubro}
            data-rubro={rubro}
            xmlns="http://www.w3.org/2000/svg"
            width={100}
            height={100}
            color={COLORS.ink}
            strokeWidth={1.75}
          />
        ))}
      </div>
      <Canvas
        orthographic
        flat
        dpr={[1, 1.5]}
        frameloop={active ? "always" : "never"}
        camera={{ near: 0.1, far: 400, position: [60, 60, 60], zoom: 90 }}
        gl={{ antialias: true, alpha: false, powerPreference: "high-performance" }}
        style={{ touchAction: "pan-y" }}
      >
        <color attach="background" args={[COLORS.bg]} />
        <Bridge mobile={mobile} sprites={sprites} />
      </Canvas>
    </div>
  );
}
