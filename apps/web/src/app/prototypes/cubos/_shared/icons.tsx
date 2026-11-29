import {
  Construction,
  Drill,
  Droplets,
  FlaskConical,
  Forklift,
  Fuel,
  HardHat,
  Package,
  RadioTower,
  Recycle,
  Stethoscope,
  Tent,
  Truck,
  UtensilsCrossed,
  Wrench,
  Zap,
  type LucideIcon,
  type LucideProps,
} from "lucide-react";
import type { IconKey } from "./landing-data";

/** Rubro → ícono de lucide-react (todos verificados contra la versión instalada, 1.83). */
export const RUBRO_ICONS: Record<IconKey, LucideIcon> = {
  transporte: Truck,
  perforacion: Drill,
  catering: UtensilsCrossed,
  electricidad: Zap,
  metalmecanica: Wrench,
  laboratorio: FlaskConical,
  hse: HardHat,
  logistica: Package,
  campamento: Tent,
  combustible: Fuel,
  agua: Droplets,
  obraCivil: Construction,
  telecom: RadioTower,
  salud: Stethoscope,
  residuos: Recycle,
  izaje: Forklift,
};

/** `<RubroIcon icon={company.icon} size={18} />` — decorativo por defecto (aria-hidden). */
export function RubroIcon({ icon, ...props }: { icon: IconKey } & LucideProps) {
  const Icon = RUBRO_ICONS[icon];
  return <Icon aria-hidden="true" {...props} />;
}
