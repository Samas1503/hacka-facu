import type { Metadata } from "next";
import "./_shared/tokens.css";
import { HarnessLoader } from "./_shared/HarnessLoader";

export const metadata: Metadata = {
  title: "Prototipo · Landing Cubos",
  description: "Exploración de diseño: tres direcciones para la landing de consorcios mineros.",
  robots: { index: false, follow: false },
};

/**
 * /prototypes/cubos — harness de exploración (skill `prototype`). Nada de producción importa de acá.
 * El shell es estático; el harness y las variantes cargan solo en cliente (three.js, ?v=).
 */
export default function CubosPrototypePage() {
  return (
    <div className="cubos-root">
      <HarnessLoader />
    </div>
  );
}
