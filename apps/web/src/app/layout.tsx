import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";

// Misma tipografía que la landing (landing.css usa --font-geist-sans / --font-geist-mono).
const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });

export const metadata: Metadata = {
  title: {
    default: "Consorcios Mineros B2B · Solana",
    template: "%s · Consorcios Mineros",
  },
  description:
    "Armá tu UTE minera en horas: pasaporte KYB verificable, contrato asistido por IA, Fondo Común en escrow y cobros divididos al instante.",
};

export const viewport: Viewport = {
  themeColor: "#0C0C0D",
  colorScheme: "dark",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="es" className={`dark ${geistSans.variable} ${geistMono.variable} h-full antialiased`}>
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
