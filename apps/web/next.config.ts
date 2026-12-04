import type { NextConfig } from "next";

const isDev = process.env.NODE_ENV === "development";

function rpcOrigin(): string {
  try {
    return new URL(
      process.env.NEXT_PUBLIC_SOLANA_RPC_URL ??
        "https://api.devnet.solana.com",
    ).origin;
  } catch {
    return "https://api.devnet.solana.com";
  }
}

// Headers de seguridad (seguridad.md §6). En dev se aflojan script-src y
// connect-src para el HMR de Turbopack (eval + websocket).
function csp(): string {
  const connectSrc = [
    "'self'",
    rpcOrigin(),
    "https://*.vercel-storage.com",
    ...(isDev ? ["ws://localhost:*", "ws://127.0.0.1:*"] : []),
  ].join(" ");
  const scriptSrc = [
    "'self'",
    "'unsafe-inline'",
    ...(isDev ? ["'unsafe-eval'"] : []),
  ].join(" ");
  return [
    "default-src 'self'",
    `script-src ${scriptSrc}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "font-src 'self' data:",
    `connect-src ${connectSrc}`,
    "frame-src 'self' blob:",
    "frame-ancestors 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "object-src 'none'",
  ].join("; ");
}

const securityHeaders: { key: string; value: string }[] = [
  { key: "Content-Security-Policy", value: csp() },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  ...(isDev
    ? []
    : [
        {
          key: "Strict-Transport-Security",
          value: "max-age=63072000; includeSubDomains; preload",
        },
      ]),
];

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  transpilePackages: ["@consorcios/db", "@consorcios/shared"],
  partialPrefetching: true,
  async rewrites() {
    // La API vive en apps/backend; la web la expone bajo el mismo origen.
    const backendUrl = process.env.BACKEND_URL ?? "http://localhost:3001";
    return [{ source: "/api/:path*", destination: `${backendUrl}/api/:path*` }];
  },
  async redirects() {
    return [{ source: "/dashboard", destination: "/inicio", permanent: false }];
  },
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: securityHeaders,
      },
    ];
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
