import type { Metadata } from "next";
import { LicitacionesClient } from "./licitaciones-client";

export const metadata: Metadata = { title: "Licitaciones" };

export default function LicitacionesPage() {
  return <LicitacionesClient />;
}
