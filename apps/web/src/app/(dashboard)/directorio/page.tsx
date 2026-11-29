import { Suspense } from "react";
import { DirectorioClient } from "./directorio-client";

export const metadata = { title: "Directorio" };

export const instant = false;

export default function DirectorioPage() {
  return (
    <Suspense fallback={<div className="mx-auto max-w-6xl"><div className="glass h-72 animate-pulse rounded-2xl" /></div>}>
      <DirectorioClient />
    </Suspense>
  );
}
