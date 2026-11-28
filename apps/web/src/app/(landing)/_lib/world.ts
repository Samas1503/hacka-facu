import * as THREE from "three";
import { getCompanySheetState } from "./company-store";
import { COMPANIES, COMPANIES_MOBILE, DEMO_UTE, PASSPORT_DEMO, type Company, type RubroKey, RUBRO_LABEL } from "./data";
import { barLabels } from "./anchors";
import { CUES, clamp01, easeInOut, easeOut, lerp, outlineFraction, ramp, type Timeline } from "./timeline";

/**
 * Toda la escena en three.js plano (sin React): un tablero isométrico donde cada cubo es una PyME.
 * `update()` es una función pura de la línea de tiempo: dado `s`, deja cada cubo donde corresponde.
 */

export const COLORS = {
  bg: "#0C0C0D",
  grid: "#1C1C1E",
  gridMajor: "#252527",
  bone: "#E9E5DC",
  pending: "#7F7B74",
  dimmed: "#33312E",
  tile: "#1B1B1D",
  wire: "#4A4A4F",
  teal: "#3FD9C1",
  /** El mismo teal, más profundo, para marcas impresas sobre caras claras. */
  tealInk: "#0C8E7A",
  terracotta: "#D2703F",
  ink: "#18181A",
} as const;

const CUBE = 0.74;
const HALF = CUBE / 2;
const PENDING_H = 0.2;
const TILE_H = 0.03;
const PLAZA_R = 2.3;
const WIRE_VERTS = 18;
const ISO = new THREE.Vector3(1, 1, 1).normalize();

type Kind = "solid" | "pending" | "wire" | "dimmed";

interface Node {
  company: Company;
  kind: Kind;
  x: number;
  z: number;
  rot: number;
  baseH: number;
  color: THREE.Color;
  member: number; // índice en la UTE demo o -1
  focus: boolean;
  /** 0..1 según distancia al centro del bloque: escalona el despeje del tablero. */
  stagger: number;
  inPlaza: boolean;
  introDelay: number;
  lift: number;
  icon: number;
  // estado del frame
  cx: number;
  cy: number;
  cz: number;
  ch: number;
  cs: number;
}

interface Frame {
  tx: number;
  ty: number;
  tz: number;
  zoom: number;
  /** Punto de pantalla (px desde el centro) donde cae el objetivo. */
  px: number;
  py: number;
}

interface Size {
  width: number;
  height: number;
}

const RUBROS = Object.keys(RUBRO_LABEL) as RubroKey[];
const ATLAS_COLS = 4;
const ATLAS_CELL = 128;

/** Celdas del bloque (en pasos de cubo) en el orden en que encajan los socios. */
const BLOCK_CELLS: readonly (readonly [number, number])[] = [
  [-1, -0.5],
  [0, -0.5],
  [1, -0.5],
  [-1, 0.5],
  [0, 0.5],
];

function ribbon(points: readonly (readonly [number, number])[], width: number, y: number, closed = false) {
  const pos: number[] = [];
  const pts = closed ? [...points, points[0]] : points;
  const hw = width / 2;
  for (let i = 0; i < pts.length - 1; i++) {
    const [ax, az] = pts[i];
    const [bx, bz] = pts[i + 1];
    const len = Math.hypot(bx - ax, bz - az);
    if (len < 1e-4) continue;
    const dx = (bx - ax) / len;
    const dz = (bz - az) / len;
    const nx = -dz * hw;
    const nz = dx * hw;
    // Las esquinas se cierran extendiendo medio ancho cada tramo.
    const e0 = i === 0 && !closed ? 0 : -hw;
    const e1 = i === pts.length - 2 && !closed ? 0 : hw;
    const total = len + e1 - e0;
    const n = Math.max(1, Math.ceil(total / 0.04));
    for (let k = 0; k < n; k++) {
      const t0 = e0 + (total * k) / n;
      const t1 = e0 + (total * (k + 1)) / n;
      const x0 = ax + dx * t0;
      const z0 = az + dz * t0;
      const x1 = ax + dx * t1;
      const z1 = az + dz * t1;
      pos.push(
        x0 - nx, y, z0 - nz, x0 + nx, y, z0 + nz, x1 + nx, y, z1 + nz,
        x0 - nx, y, z0 - nz, x1 + nx, y, z1 + nz, x1 - nx, y, z1 - nz,
      );
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  return { geo, count: pos.length / 3 };
}

export class World {
  readonly root = new THREE.Group();
  private nodes: Node[] = [];
  private mobile: boolean;
  private center = { x: 0, z: 0 };
  private block = { x: 0, z: 0 };
  private disposables: { dispose(): void }[] = [];
  private cubes!: THREE.InstancedMesh;
  private hit!: THREE.InstancedMesh;
  private bars!: THREE.InstancedMesh;
  private localMarks!: THREE.InstancedMesh;
  private localNodes: Node[] = [];
  private wires!: THREE.LineSegments;
  private wireNodes: Node[] = [];
  private decals!: THREE.Mesh;
  private chips!: THREE.Mesh;
  private chipNodes: Node[] = [];
  private seal!: THREE.Mesh;
  private sealCount = 0;
  private payIn!: THREE.Mesh;
  private payInCount = 0;
  private payOut: { mesh: THREE.Mesh; count: number }[] = [];
  private payPads!: THREE.LineSegments;
  private atlas: THREE.CanvasTexture;
  private time = 0;
  private dummy = new THREE.Object3D();
  private tmpColor = new THREE.Color();
  private cBone = new THREE.Color(COLORS.bone);
  private cPending = new THREE.Color(COLORS.pending);
  private cTile = new THREE.Color(COLORS.tile);
  private raycaster = new THREE.Raycaster();
  private v = new THREE.Vector3();
  private right = new THREE.Vector3();
  private up = new THREE.Vector3();
  private barX: number[] = [];
  private barZ = 0;
  private disposed = false;

  constructor(opts: { mobile: boolean; sprites: Partial<Record<RubroKey, string>> }) {
    this.mobile = opts.mobile;
    this.atlas = this.buildAtlas(opts.sprites);
    this.buildNodes();
    this.buildBoard();
    this.buildCubes();
    this.buildWires();
    this.buildDecals();
    this.buildSeal();
    this.buildPayment();
  }

  // ───────────────────────────── construcción ─────────────────────────────

  private track<T extends { dispose(): void }>(d: T): T {
    this.disposables.push(d);
    return d;
  }

  private buildAtlas(sprites: Partial<Record<RubroKey, string>>) {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = ATLAS_COLS * ATLAS_CELL;
    const ctx = canvas.getContext("2d");
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    RUBROS.forEach((rubro, i) => {
      const svg = sprites[rubro];
      if (!svg || !ctx) return;
      const img = new Image();
      img.onload = () => {
        if (this.disposed) return;
        const pad = 14;
        const x = (i % ATLAS_COLS) * ATLAS_CELL;
        const y = Math.floor(i / ATLAS_COLS) * ATLAS_CELL;
        ctx.drawImage(img, x + pad, y + pad, ATLAS_CELL - pad * 2, ATLAS_CELL - pad * 2);
        tex.needsUpdate = true;
      };
      img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
    });
    return tex;
  }

  private buildNodes() {
    const list = this.mobile ? [...COMPANIES_MOBILE].sort((a, b) => a.layout.slot - b.layout.slot) : [...COMPANIES];
    const apart = this.mobile
      ? [
          { x: 2.55, z: 0.5, rot: 0.34 },
          { x: 2.9, z: 1.75, rot: -0.22 },
        ]
      : [
          { x: 6.25, z: 1.5, rot: 0.34 },
          { x: 6.9, z: 2.9, rot: -0.22 },
        ];
    this.center = this.mobile ? { x: 0, z: 0.5 } : { x: 0, z: 0 };
    this.block = { x: 0, z: 0 };
    let apartIdx = 0;
    const raw = list.map((company, k) => {
      const x = this.mobile ? (k % 4) - 1.5 : company.layout.col - 4.5;
      const z = this.mobile ? Math.floor(k / 4) - 1.5 : company.layout.row - 2.5;
      const kind: Kind =
        company.status === "VERIFIED"
          ? "solid"
          : company.status === "PENDING_VERIFICATION"
            ? "pending"
            : company.status === "UNCLAIMED"
              ? "wire"
              : "dimmed";
      const pos = kind === "dimmed" ? apart[apartIdx++ % apart.length] : { x, z, rot: 0 };
      return { company, kind, ...pos };
    });
    const maxD = Math.max(...raw.map((n) => Math.hypot(n.x - this.block.x, n.z - this.block.z)));
    this.nodes = raw.map((n) => {
      const d = Math.hypot(n.x - this.block.x, n.z - this.block.z);
      return {
        ...n,
        baseH: n.kind === "solid" || n.kind === "dimmed" ? CUBE : n.kind === "pending" ? PENDING_H : CUBE,
        color: new THREE.Color(n.kind === "solid" ? COLORS.bone : n.kind === "pending" ? COLORS.pending : COLORS.dimmed),
        member: DEMO_UTE.memberIds.indexOf(n.company.id),
        focus: n.company.id === PASSPORT_DEMO.companyId,
        stagger: d / maxD,
        inPlaza: Math.max(Math.abs(n.x - this.block.x), Math.abs(n.z - this.block.z)) < PLAZA_R,
        introDelay: 0.1 + (n.x - n.z + 12) * 0.035 + n.company.layout.u * 0.12,
        lift: 0,
        icon: RUBROS.indexOf(n.company.rubro),
        cx: n.x,
        cy: 0,
        cz: n.z,
        ch: 0,
        cs: CUBE,
      };
    });
  }

  private buildBoard() {
    const R = 26;
    const minor: number[] = [];
    const major: number[] = [];
    for (let i = -R; i <= R; i++) {
      const target = i % 4 === 0 ? major : minor;
      target.push(i, 0, -R, i, 0, R, -R, 0, i, R, 0, i);
    }
    for (const [arr, color] of [
      [minor, COLORS.grid],
      [major, COLORS.gridMajor],
    ] as const) {
      const geo = this.track(new THREE.BufferGeometry());
      geo.setAttribute("position", new THREE.Float32BufferAttribute(arr, 3));
      const mat = this.track(new THREE.LineBasicMaterial({ color, toneMapped: false }));
      const lines = new THREE.LineSegments(geo, mat);
      lines.frustumCulled = false;
      lines.renderOrder = -2;
      this.root.add(lines);
    }
  }

  private buildCubes() {
    const geo = this.track(new THREE.BoxGeometry(1, 1, 1));
    geo.translate(0, 0.5, 0);
    // Oclusión ambiental horneada: las caras laterales se oscurecen hacia el tablero.
    const p = geo.attributes.position;
    const nrm = geo.attributes.normal;
    const col = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) {
      const side = Math.abs(nrm.getY(i)) < 0.5;
      const v = side && p.getY(i) < 0.5 ? 0.7 : 1;
      col[i * 3] = col[i * 3 + 1] = col[i * 3 + 2] = v;
    }
    geo.setAttribute("color", new THREE.BufferAttribute(col, 3));
    const mat = this.track(new THREE.MeshLambertMaterial({ vertexColors: true }));

    const n = this.nodes.length;
    this.cubes = new THREE.InstancedMesh(geo, mat, n);
    this.cubes.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.cubes.frustumCulled = false;
    this.nodes.forEach((node, i) => this.cubes.setColorAt(i, node.color));
    this.root.add(this.cubes);

    const hitMat = this.track(new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }));
    this.hit = new THREE.InstancedMesh(geo, hitMat, n);
    this.hit.frustumCulled = false;
    this.hit.renderOrder = -3;
    this.root.add(this.hit);

    this.bars = new THREE.InstancedMesh(geo, mat, DEMO_UTE.members.length);
    this.bars.frustumCulled = false;
    DEMO_UTE.members.forEach((_, i) => this.bars.setColorAt(i, this.cBone));
    this.root.add(this.bars);

    // Marca local: una línea terracota sobre el tablero, al pie de cada PyME de Jujuy.
    this.localNodes = this.nodes.filter((nd) => nd.company.isLocal);
    const markGeo = this.track(new THREE.PlaneGeometry(1, 1));
    markGeo.rotateX(-Math.PI / 2);
    const markMat = this.track(new THREE.MeshBasicMaterial({ color: COLORS.terracotta, toneMapped: false }));
    this.localMarks = new THREE.InstancedMesh(markGeo, markMat, Math.max(1, this.localNodes.length));
    this.localMarks.frustumCulled = false;
    this.root.add(this.localMarks);

    const key = new THREE.DirectionalLight(0xffffff, 3.1);
    key.position.set(1.41, 8.99, 4.14);
    this.root.add(key, new THREE.AmbientLight(0xffffff, 0.36));
  }

  private buildWires() {
    this.wireNodes = this.nodes.filter((n) => n.kind === "wire");
    const count = this.wireNodes.length * WIRE_VERTS;
    const geo = this.track(new THREE.BufferGeometry());
    geo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(count * 3), 3));
    geo.setAttribute("color", new THREE.BufferAttribute(new Float32Array(count * 4), 4));
    const mat = this.track(new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, toneMapped: false }));
    this.wires = new THREE.LineSegments(geo, mat);
    this.wires.frustumCulled = false;
    this.root.add(this.wires);
    const c = [
      [-1, 0, -1], [1, 0, -1], [1, 0, 1], [-1, 0, 1],
      [-1, 1, -1], [1, 1, -1], [1, 1, 1], [-1, 1, 1],
    ];
    // Sin las tres aristas del vértice trasero: se dibuja solo lo que se vería en un sólido.
    const edges = [1, 2, 2, 3, 4, 5, 5, 6, 6, 7, 7, 4, 1, 5, 2, 6, 3, 7];
    const pos = geo.attributes.position as THREE.BufferAttribute;
    this.wireNodes.forEach((n, w) => {
      edges.forEach((e, k) => {
        const [x, y, z] = c[e];
        pos.setXYZ(w * WIRE_VERTS + k, n.x + x * HALF, y * CUBE, n.z + z * HALF);
      });
    });
  }

  private buildDecals() {
    const n = this.nodes.length;
    const geo = this.track(new THREE.BufferGeometry());
    geo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(n * 12), 3));
    geo.setAttribute("color", new THREE.BufferAttribute(new Float32Array(n * 16), 4));
    const uv = new Float32Array(n * 8);
    const index: number[] = [];
    this.nodes.forEach((node, i) => {
      const u0 = (node.icon % ATLAS_COLS) / ATLAS_COLS;
      const v1 = 1 - Math.floor(node.icon / ATLAS_COLS) / ATLAS_COLS;
      const d = 1 / ATLAS_COLS;
      // orden de vértices: (-x,+z) (+x,+z) (+x,-z) (-x,-z)
      uv.set([u0, v1 - d, u0 + d, v1 - d, u0 + d, v1, u0, v1], i * 8);
      index.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3);
    });
    geo.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
    geo.setIndex(index);
    const mat = this.track(
      new THREE.MeshBasicMaterial({ map: this.atlas, vertexColors: true, transparent: true, depthWrite: false, toneMapped: false }),
    );
    this.decals = new THREE.Mesh(geo, mat);
    this.decals.frustumCulled = false;
    this.decals.renderOrder = 2;
    this.root.add(this.decals);

    // Sello de verificada: un cuadrado teal en la esquina de la cara superior.
    this.chipNodes = this.nodes.filter((nd) => nd.kind === "solid" || nd.focus);
    const m = this.chipNodes.length;
    const cgeo = this.track(new THREE.BufferGeometry());
    cgeo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(m * 12), 3));
    cgeo.setAttribute("color", new THREE.BufferAttribute(new Float32Array(m * 16), 4));
    const cindex: number[] = [];
    for (let i = 0; i < m; i++) cindex.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3);
    cgeo.setIndex(cindex);
    const cmat = this.track(new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, toneMapped: false }));
    this.chips = new THREE.Mesh(cgeo, cmat);
    this.chips.frustumCulled = false;
    this.chips.renderOrder = 3;
    this.root.add(this.chips);
  }

  private buildSeal() {
    const { x, z } = this.block;
    const inset = 0.075;
    const a = CUBE * 1.5 - inset;
    const b = CUBE * 0.5 - inset;
    const d = CUBE - inset;
    // Perímetro del bloque en L (3 + 2 cubos), recorrido desde la esquina del frente.
    const pts: [number, number][] = [
      [x - a, z + d],
      [x - a, z - d],
      [x + a, z - d],
      [x + a, z - inset],
      [x + b, z - inset],
      [x + b, z + d],
    ];
    const { geo, count } = ribbon(pts, 0.055, CUBE + 0.006, true);
    this.track(geo);
    const mat = this.track(new THREE.MeshBasicMaterial({ color: COLORS.tealInk, toneMapped: false, depthWrite: false }));
    this.seal = new THREE.Mesh(geo, mat);
    this.seal.frustumCulled = false;
    this.seal.renderOrder = 4;
    this.sealCount = count;
    geo.setDrawRange(0, 0);
    this.root.add(this.seal);
  }

  private buildPayment() {
    const { x, z } = this.block;
    const mat = this.track(new THREE.MeshBasicMaterial({ color: COLORS.teal, toneMapped: false, depthWrite: false }));
    const y = 0.012;
    const inR = ribbon([[x, z - 16], [x, z - CUBE - 0.06]], 0.085, y);
    this.track(inR.geo);
    this.payIn = new THREE.Mesh(inR.geo, mat);
    this.payIn.frustumCulled = false;
    this.payInCount = inR.count;
    inR.geo.setDrawRange(0, 0);
    this.root.add(this.payIn);

    const zs = z + 2;
    const ze = z + 3;
    this.barZ = ze + 0.36;
    const padPos: number[] = [];
    DEMO_UTE.members.forEach((m, i) => {
      const bx = x + (i - 2);
      this.barX.push(bx);
      const r = ribbon([[x, z + CUBE + 0.06], [x, zs], [bx, zs], [bx, ze + 0.06]], 0.022 + (m.shareBps / 10000) * 0.17, y);
      this.track(r.geo);
      const mesh = new THREE.Mesh(r.geo, mat);
      mesh.frustumCulled = false;
      r.geo.setDrawRange(0, 0);
      this.root.add(mesh);
      this.payOut.push({ mesh, count: r.count });
      const h = 0.27;
      const cz = this.barZ;
      padPos.push(bx - h, 0, cz - h, bx + h, 0, cz - h, bx + h, 0, cz - h, bx + h, 0, cz + h, bx + h, 0, cz + h, bx - h, 0, cz + h, bx - h, 0, cz + h, bx - h, 0, cz - h);
    });
    const padGeo = this.track(new THREE.BufferGeometry());
    padGeo.setAttribute("position", new THREE.Float32BufferAttribute(padPos, 3));
    const padMat = this.track(new THREE.LineBasicMaterial({ color: COLORS.wire, transparent: true, opacity: 0, toneMapped: false }));
    this.payPads = new THREE.LineSegments(padGeo, padMat);
    this.payPads.frustumCulled = false;
    this.root.add(this.payPads);
  }

  // ───────────────────────────── cámara ─────────────────────────────

  private frameFor(k: number, size: Size, heroTop: number): Frame {
    const m = this.mobile;
    const focus = this.nodes.find((n) => n.focus);
    const c = this.center;
    const b = this.block;
    // En mobile la lectura del paso ocupa la franja superior.
    const top = 134 / size.height;
    // [objetivo, caja a encuadrar (ancho, alto en unidades de mundo), región de pantalla x0 x1 y0 y1]
    const table: [number, number, number, number, number, [number, number, number, number]][] = m
      ? [
          [c.x + 0.3, 0.3, c.z + 0.15, 6.3, 4.1, [0, 1, 64 / size.height, Math.max(0.3, heroTop - 0.015)]],
          [focus?.x ?? 0, 0.3, focus?.z ?? 0, 3.6, 2.6, [0, 1, top, 0.53]],
          [c.x, 0.3, c.z, 6.2, 4.2, [0, 1, top, 0.53]],
          [b.x, 0.4, b.z, 3.7, 2.7, [0, 1, top, 0.53]],
          [b.x + 0.1, 0.3, b.z + 1.7, 6.2, 4.8, [0, 1, 90 / size.height, 0.53]],
        ]
      : [
          [c.x + 0.6, 0.3, c.z, 12, 7.1, [0.3, 1.04, 0, 0.72]],
          [focus?.x ?? 0, 0.3, focus?.z ?? 0, 5.6, 4.0, [0.4, 1, 0.06, 0.78]],
          [c.x, 0.3, c.z, 10.6, 6.4, [0.4, 1, 0.04, 0.8]],
          [b.x, 0.4, b.z, 4.8, 3.6, [0.4, 1, 0.06, 0.78]],
          [b.x + 0.1, 0.3, b.z + 1.7, 6.4, 5.2, [0.4, 1, 0.05, 0.82]],
        ];
    const [tx, ty, tz, bw, bh, region] = table[k];
    // En escritorio la escena de los pasos ocupa lo que deja libre la columna de texto.
    const gutter = Math.min(48, Math.max(16, size.width * 0.034));
    const rail = (gutter + Math.min(410, size.width * 0.34) + 72) / size.width;
    const [x0, x1, y0, y1] = !m && k > 0 ? [rail, region[1], region[2], region[3]] : region;
    const rw = (x1 - x0) * size.width;
    const rh = (y1 - y0) * size.height;
    return {
      tx,
      ty,
      tz,
      zoom: Math.min(rw / bw, rh / bh),
      px: ((x0 + x1) / 2 - 0.5) * size.width,
      py: ((y0 + y1) / 2 - 0.5) * size.height,
    };
  }

  private updateCamera(camera: THREE.OrthographicCamera, size: Size, s: number, heroTop: number) {
    const w = [
      easeInOut(ramp(s, 0.42, 1.0)),
      easeInOut(ramp(s, 1.8, 2.04)),
      easeInOut(ramp(s, 2.84, 3.03)),
      easeInOut(ramp(s, 3.88, 4.06)),
    ];
    const f = this.frameFor(0, size, heroTop);
    for (let k = 0; k < 4; k++) {
      if (w[k] <= 0) break;
      const g = this.frameFor(k + 1, size, heroTop);
      f.tx = lerp(f.tx, g.tx, w[k]);
      f.ty = lerp(f.ty, g.ty, w[k]);
      f.tz = lerp(f.tz, g.tz, w[k]);
      f.zoom = Math.exp(lerp(Math.log(f.zoom), Math.log(g.zoom), w[k]));
      f.px = lerp(f.px, g.px, w[k]);
      f.py = lerp(f.py, g.py, w[k]);
    }
    camera.position.set(f.tx + ISO.x * 60, f.ty + ISO.y * 60, f.tz + ISO.z * 60);
    camera.up.set(0, 1, 0);
    camera.lookAt(f.tx, f.ty, f.tz);
    camera.updateMatrixWorld();
    this.right.setFromMatrixColumn(camera.matrixWorld, 0);
    this.up.setFromMatrixColumn(camera.matrixWorld, 1);
    camera.position.addScaledVector(this.right, -f.px / f.zoom).addScaledVector(this.up, f.py / f.zoom);
    camera.zoom = f.zoom;
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
  }

  // ───────────────────────────── frame ─────────────────────────────

  update(camera: THREE.Camera, size: Size, tl: Timeline, dt: number) {
    if (!(camera instanceof THREE.OrthographicCamera)) return;
    this.time += dt;
    const s = tl.s;
    this.updateCamera(camera, size, s, tl.heroTop);

    const sheet = getCompanySheetState();
    const spread = easeInOut(ramp(s, CUES.breakUp[0], CUES.breakUp[1])) * (1 - easeInOut(ramp(s, CUES.rejoin[0], CUES.rejoin[1])));
    const pitch = CUBE + 0.34 * spread;
    const docs = ramp(s, CUES.docs[0], CUES.docs[1]);
    const verified = easeOut(ramp(s, CUES.verified, CUES.verified + 0.05));
    const receive = Math.sin(Math.PI * ramp(s, CUES.payIn[1] - 0.01, CUES.payIn[1] + 0.05));
    const liftK = 1 - Math.exp(-dt * 14);
    // Paso 01: el resto del tablero baja un tono para que se lea un solo cubo.
    const spot = easeInOut(ramp(s, 0.55, 1.0)) * (1 - easeInOut(ramp(s, 1.78, 1.9)));

    const dpos = this.decals.geometry.attributes.position as THREE.BufferAttribute;
    const dcol = this.decals.geometry.attributes.color as THREE.BufferAttribute;

    this.nodes.forEach((n, i) => {
      const intro = tl.reduced ? 1 : easeOut(clamp01((this.time - n.introDelay) / 0.7));
      const clear = easeInOut(ramp(s, CUES.clear[0] + n.stagger * 0.08, CUES.clear[0] + 0.12 + n.stagger * 0.08));
      let x = n.x;
      let z = n.z;
      let h = n.baseH;
      let size = CUBE;
      let decalA = n.kind === "wire" ? 0 : n.kind === "dimmed" ? 0.35 : n.kind === "pending" ? 0.6 : 0.92;
      this.tmpColor.copy(n.color);

      if (n.member >= 0) {
        const m = n.member;
        const t0 = CUES.dockStart + m * CUES.dockGap;
        const d = easeInOut(ramp(s, t0, t0 + CUES.dockDur));
        const tx = this.block.x + BLOCK_CELLS[m][0] * pitch;
        const tz = this.block.z + BLOCK_CELLS[m][1] * pitch;
        const dx = tx - n.x;
        const dz = tz - n.z;
        const dist = d * (Math.abs(dx) + Math.abs(dz));
        if (dist < Math.abs(dx)) {
          x = n.x + Math.sign(dx) * dist;
        } else {
          x = tx;
          z = n.z + Math.sign(dz) * (dist - Math.abs(dx));
        }
        let press = receive * 0.5;
        for (const t of CUES.signA) if (CUES.signAOrder[CUES.signA.indexOf(t)] === m) press += Math.sin(Math.PI * ramp(s, t, t + 0.04));
        press += Math.sin(Math.PI * ramp(s, CUES.signB[m], CUES.signB[m] + 0.035));
        h = CUBE * (1 - 0.09 * press);
      } else {
        if (n.focus) {
          const p = easeInOut(docs);
          h = lerp(PENDING_H, CUBE, p);
          this.tmpColor.copy(this.cPending).lerp(this.cBone, p);
          decalA = lerp(0.6, 0.92, p);
        }
        if (!n.focus && spot > 0) {
          this.tmpColor.lerp(this.cTile, spot * 0.72);
          decalA *= 1 - spot * 0.6;
        }
        if (clear > 0) {
          h = lerp(h, n.inPlaza ? 0 : TILE_H, clear);
          if (n.inPlaza) size = CUBE * (1 - clear);
          this.tmpColor.lerp(this.cTile, clear);
          decalA *= 1 - clear;
        }
      }
      h *= intro;

      const active = sheet.selectedId === n.company.id || sheet.hoveredId === n.company.id;
      n.lift += ((active && n.kind !== "wire" && clear < 0.5 ? 0.09 : 0) - n.lift) * liftK;
      const y = n.lift;

      n.cx = x;
      n.cy = y;
      n.cz = z;
      n.ch = h;
      n.cs = size;

      const visible = n.kind !== "wire" && h > 0.001 && size > 0.001;
      this.dummy.position.set(x, y, z);
      this.dummy.rotation.set(0, n.rot, 0);
      this.dummy.scale.set(visible ? size : 0, visible ? h : 0, visible ? size : 0);
      this.dummy.updateMatrix();
      this.cubes.setMatrixAt(i, this.dummy.matrix);
      this.cubes.setColorAt(i, this.tmpColor);

      // Volumen de selección: las sin reclamar se pueden tocar aunque sean huecas.
      const pickable = n.member >= 0 || !(n.inPlaza && clear > 0.5);
      const ph = n.kind === "wire" ? CUBE : Math.max(h, 0.28);
      this.dummy.scale.set(pickable ? CUBE : 0, pickable ? ph : 0, pickable ? CUBE : 0);
      this.dummy.updateMatrix();
      this.hit.setMatrixAt(i, this.dummy.matrix);

      // Ícono del rubro sobre la cara superior.
      const q = 0.25;
      const cos = Math.cos(n.rot) * q;
      const sin = Math.sin(n.rot) * q;
      const ty = y + h + 0.004;
      // esquinas rotadas alrededor de Y
      dpos.setXYZ(i * 4, x - cos + sin, ty, z + sin + cos);
      dpos.setXYZ(i * 4 + 1, x + cos + sin, ty, z - sin + cos);
      dpos.setXYZ(i * 4 + 2, x + cos - sin, ty, z - sin - cos);
      dpos.setXYZ(i * 4 + 3, x - cos - sin, ty, z + sin - cos);
      const da = visible ? decalA * intro : 0;
      for (let k = 0; k < 4; k++) dcol.setXYZW(i * 4 + k, 1, 1, 1, da);
    });

    this.cubes.instanceMatrix.needsUpdate = true;
    if (this.cubes.instanceColor) this.cubes.instanceColor.needsUpdate = true;
    this.hit.instanceMatrix.needsUpdate = true;
    this.hit.boundingSphere = null;
    dpos.needsUpdate = true;
    dcol.needsUpdate = true;

    // Sellos
    const cpos = this.chips.geometry.attributes.position as THREE.BufferAttribute;
    const ccol = this.chips.geometry.attributes.color as THREE.BufferAttribute;
    const ink = this.tmpColor.set(COLORS.tealInk);
    this.chipNodes.forEach((n, i) => {
      const r = 0.055;
      const ox = n.cx - HALF + 0.2;
      const oz = n.cz - HALF + 0.2;
      const ty = n.cy + n.ch + 0.005;
      cpos.setXYZ(i * 4, ox - r, ty, oz + r);
      cpos.setXYZ(i * 4 + 1, ox + r, ty, oz + r);
      cpos.setXYZ(i * 4 + 2, ox + r, ty, oz - r);
      cpos.setXYZ(i * 4 + 3, ox - r, ty, oz - r);
      const shown = n.cs > 0.7 && n.ch > CUBE * 0.8;
      const a = !shown
        ? 0
        : n.focus
          ? verified
          : (1 - spot) * (n.member >= 0 ? 1 : 1 - easeInOut(ramp(s, CUES.clear[0], CUES.clear[0] + 0.1)));
      for (let k = 0; k < 4; k++) ccol.setXYZW(i * 4 + k, ink.r, ink.g, ink.b, a);
    });
    cpos.needsUpdate = true;
    ccol.needsUpdate = true;

    // Marca local
    this.localNodes.forEach((n, i) => {
      const intro = tl.reduced ? 1 : easeOut(clamp01((this.time - n.introDelay - 0.3) / 0.5));
      const clear = easeInOut(ramp(s, CUES.clear[0] + n.stagger * 0.08, CUES.clear[0] + 0.12 + n.stagger * 0.08));
      let k = intro;
      if (n.member >= 0) k *= 1 - ramp(s, CUES.dockStart + n.member * CUES.dockGap, CUES.dockStart + n.member * CUES.dockGap + 0.03);
      else if (n.inPlaza) k *= 1 - clear;
      const cos = Math.cos(n.rot);
      const sin = Math.sin(n.rot);
      const off = HALF + 0.07;
      const side = -HALF + 0.17;
      this.dummy.position.set(n.x + sin * off + cos * side, 0.006, n.z + cos * off - sin * side);
      this.dummy.rotation.set(0, n.rot, 0);
      this.dummy.scale.set(0.34 * k, 1, 0.034);
      this.dummy.updateMatrix();
      this.localMarks.setMatrixAt(i, this.dummy.matrix);
    });
    this.localMarks.instanceMatrix.needsUpdate = true;

    // Huecas (sin reclamar)
    const wcol = this.wires.geometry.attributes.color as THREE.BufferAttribute;
    const wc = this.tmpColor.set(COLORS.wire);
    this.wireNodes.forEach((n, w) => {
      const intro = tl.reduced ? 1 : easeOut(clamp01((this.time - n.introDelay) / 0.7));
      const clear = easeInOut(ramp(s, CUES.clear[0] + n.stagger * 0.08, CUES.clear[0] + 0.12 + n.stagger * 0.08));
      const a = intro * (1 - spot * 0.55) * (n.inPlaza ? 1 - clear : lerp(1, 0.4, clear));
      for (let k = 0; k < WIRE_VERTS; k++) wcol.setXYZW(w * WIRE_VERTS + k, wc.r, wc.g, wc.b, a);
    });
    wcol.needsUpdate = true;

    // Contorno de sellado
    const sealN = Math.round((outlineFraction(s) * this.sealCount) / 6) * 6;
    this.seal.geometry.setDrawRange(0, sealN);

    // Pago: entra una línea y se divide en una por socio, con ancho proporcional.
    const pin = ramp(s, CUES.payIn[0], CUES.payIn[1]);
    this.payIn.geometry.setDrawRange(0, Math.round((pin * this.payInCount) / 6) * 6);
    const pout = easeInOut(ramp(s, CUES.payOut[0], CUES.payOut[1]));
    this.payOut.forEach((r) => r.mesh.geometry.setDrawRange(0, Math.round((pout * r.count) / 6) * 6));
    (this.payPads.material as THREE.LineBasicMaterial).opacity = ramp(s, CUES.payIn[0] - 0.08, CUES.payIn[0]);

    DEMO_UTE.members.forEach((m, i) => {
      const t0 = CUES.bars[0] + i * 0.025;
      const grow = easeOut(ramp(s, t0, t0 + 0.14));
      const h = (m.shareBps / 10000) * 2.7 * grow;
      this.dummy.position.set(this.barX[i], 0, this.barZ);
      this.dummy.rotation.set(0, 0, 0);
      this.dummy.scale.set(h > 0.001 ? 0.5 : 0, h, h > 0.001 ? 0.5 : 0);
      this.dummy.updateMatrix();
      this.bars.setMatrixAt(i, this.dummy.matrix);

      const el = barLabels[i];
      if (el) {
        this.v.set(this.barX[i], h, this.barZ).project(camera);
        const px = (this.v.x * 0.5 + 0.5) * size.width;
        const py = (-this.v.y * 0.5 + 0.5) * size.height;
        el.style.transform = `translate3d(${px.toFixed(1)}px, ${py.toFixed(1)}px, 0)`;
        el.style.opacity = String(ramp(s, t0 + 0.04, t0 + 0.1) * (1 - ramp(s, 4.9, 4.97)));
      }
    });
    this.bars.instanceMatrix.needsUpdate = true;
  }

  /** Devuelve el id de la PyME bajo el puntero (coordenadas NDC), o null. */
  pick(ndcX: number, ndcY: number, camera: THREE.Camera): string | null {
    this.raycaster.setFromCamera(new THREE.Vector2(ndcX, ndcY), camera);
    const hitResult = this.raycaster.intersectObject(this.hit, false)[0];
    if (!hitResult || hitResult.instanceId === undefined) return null;
    return this.nodes[hitResult.instanceId]?.company.id ?? null;
  }

  dispose() {
    this.disposed = true;
    this.atlas.dispose();
    this.disposables.forEach((d) => d.dispose());
    this.cubes.dispose();
    this.hit.dispose();
    this.bars.dispose();
    this.localMarks.dispose();
    this.root.clear();
  }
}
