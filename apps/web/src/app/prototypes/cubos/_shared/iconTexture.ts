"use client";

import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { CanvasTexture, SRGBColorSpace } from "three";
import { RUBRO_ICONS } from "./icons";
import type { IconKey } from "./landing-data";
import { PALETTE } from "./palette";

export interface IconTextureOptions {
  /** Color del trazo. Default: PALETTE.bg (ícono oscuro sobre cubo claro). */
  color?: string;
  /** Lado del canvas en px. Default 128. */
  size?: number;
  /** Margen interno 0..0.45 como fracción del lado. Default 0.22. */
  padding?: number;
  strokeWidth?: number;
  /** Fondo opcional (por defecto transparente, para usar con `transparent` + `alphaTest`). */
  background?: string;
}

const cache = new Map<string, CanvasTexture>();

/**
 * Textura de three.js con el ícono lucide del rubro, para la cara superior del cubo.
 * Solo cliente. Cacheada por (ícono + opciones): llamala libremente, no la disposees a mano.
 * El SVG se rasteriza async: la textura arranca transparente y se completa sola (`needsUpdate`).
 *
 * @example
 * const map = useMemo(() => createIconTexture(company.icon), [company.icon]);
 * <mesh rotation-x={-Math.PI / 2} position-y={0.501}>
 *   <planeGeometry args={[0.6, 0.6]} />
 *   <meshBasicMaterial map={map} transparent toneMapped={false} />
 * </mesh>
 */
export function createIconTexture(icon: IconKey, options: IconTextureOptions = {}): CanvasTexture {
  const { color = PALETTE.bg, size = 128, padding = 0.22, strokeWidth = 2, background } = options;
  const key = `${icon}|${color}|${size}|${padding}|${strokeWidth}|${background ?? ""}`;
  const hit = cache.get(key);
  if (hit) return hit;

  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (ctx && background) {
    ctx.fillStyle = background;
    ctx.fillRect(0, 0, size, size);
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 4;
  cache.set(key, texture);

  const inner = Math.round(size * (1 - padding * 2));
  const svg = renderToStaticMarkup(
    createElement(RUBRO_ICONS[icon], {
      xmlns: "http://www.w3.org/2000/svg",
      width: inner,
      height: inner,
      color,
      strokeWidth,
    }),
  );
  const img = new Image();
  img.onload = () => {
    if (!ctx) return;
    const offset = (size - inner) / 2;
    ctx.drawImage(img, offset, offset, inner, inner);
    texture.needsUpdate = true;
  };
  img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  return texture;
}
