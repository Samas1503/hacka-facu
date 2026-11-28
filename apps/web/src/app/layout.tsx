import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Consorcios PyME — UTEs mineras sin papeleo",
  description:
    "Armá tu UTE minera en días, no en meses: verificá a tus socios, firmá en conjunto y cobrá tu parte automáticamente. Para PyMEs proveedoras de Jujuy, Salta y Catamarca.",
};

export const viewport: Viewport = {
  themeColor: "#0C0C0D",
  colorScheme: "dark",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="es"
      className={`${geistSans.variable} ${geistMono.variable} dark h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
