"use client";

import dynamic from "next/dynamic";

// `ssr: false` solo se permite dentro de un Client Component (Next 16, guía lazy-loading).
const Harness = dynamic(() => import("./Harness"), {
  ssr: false,
  loading: () => (
    <div className="cubos-loading" role="status">
      Cargando prototipo…
    </div>
  ),
});

export function HarnessLoader() {
  return <Harness />;
}
