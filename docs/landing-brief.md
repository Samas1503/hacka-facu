# Brief — Landing "Cubos" (consorcios mineros B2B)

Brief cerrado para construir la landing en `apps/web/src/app/(landing)/page.tsx` (reemplaza el template de Next).
Leer antes: `README.md` (producto), `apps/web/AGENTS.md` (Next 16 tiene breaking changes: leer `node_modules/next/dist/docs/`), `packages/db/src/enums.ts` (estados de dominio).

## Idea en una línea

Cada **cubo es una PyME**. La landing muestra el ecosistema de PyMEs proveedoras del Triángulo del Litio y cómo, al hacer scroll, algunas se verifican, **encajan formando una UTE**, se sellan con escrow y cobran automáticamente su parte.

## Audiencia y tono

- **Principal:** dueño/a de PyME proveedora minera (Jujuy/Salta/Catamarca). No es cripto-nativo.
- **Secundaria:** operadora minera que necesita verificar un consorcio.
- Beneficio primero, tecnología después: "cobrás en < 1 s, nadie retiene tu plata", no "smart contract en Solana". Solana/USDC aparece como sello de confianza (footer / badge), no en el titular.
- Español rioplatense, voseo, frases cortas.

## Stack

- Next.js 16 + React 19 + Tailwind 4 (ya en el repo), shadcn/base-ui para UI plana.
- **Three.js vía `@react-three/fiber` + `@react-three/drei`** para la escena de cubos. Escena en un componente client-only cargado con `dynamic(..., { ssr: false })`.
- Scroll-driven: `ScrollControls`/`useScroll` de drei o GSAP ScrollTrigger (elegir uno, no los dos).
- `prefers-reduced-motion`: cubos estáticos en su estado final por sección, sin interpolaciones de cámara.
- Mobile: menos cubos (≈20 vs ≈60), DPR capado a 1.5, sin sombras en tiempo real (baked/contact shadows).

## Look

- Fondo **oscuro** (casi negro azulado), cubos **claros**, acento **cian litio** (`#5EEAD4`-ish) + un ocre/salar cálido como secundario.
- Cubos: estética limpia isométrica, bordes levemente redondeados (`RoundedBox`), material mate/glass sutil. *(La referencia de Pinterest no se pudo abrir: si hay captura, ajustar material y proporciones a ella.)*
- Cámara isométrica/ortográfica en el hero; puede acercarse en secciones siguientes.

## Semántica del cubo (lo importante para que se entienda)

| Estado (`COMPANY_STATUS`) | Visual |
|---|---|
| `UNCLAIMED` | Wireframe / hueco, gris |
| `PENDING_VERIFICATION` | Semitransparente, pulso lento |
| `VERIFIED` | Sólido, borde cian que brilla, mini-sello en una cara |
| `REVOKED` / `EXPIRED` | Opaco apagado, se separa del grupo |

- Cara superior: **ícono del rubro** (lucide: `Truck`, `Drill`, `HardHat`, `UtensilsCrossed`, `Zap`, `Wrench`, `FlaskConical`…). Nombre al hover.
- Cubos con origen **Jujuy** tienen un pequeño marcador (ocre) → alimentan la barra de **cupo local ≥ 30 %** (`REQUIRED_LOCAL_BPS = 3000`).
- Una UTE agrupa **2–8 cubos** (`MAX_MEMBERS = 8`).
- **Hover/click en cubo → ficha** (panel HTML, no 3D): nombre, rubro, localidad, estado KYB, documentos (`DOC_TYPE`: Libre deuda AFIP, ART, Reg. 290, ISO, Seguro…), hash de atestación abreviado.

## Narrativa de scroll (4 pasos = 4 pilares)

0. **Hero — el ecosistema.** Grilla/nube de ~60 cubos flotando suelto, mayoría `UNCLAIMED`/`PENDING`.
   Titular: *"Armá tu UTE minera en días, no en meses."*
   Bajada: *"Verificá a tus socios, firmá en conjunto y cobrá tu parte automáticamente. Sin papeles que se adulteran, sin socios que retienen pagos."*
   CTA primario: **Reclamá tu Pasaporte PyME** → `/dashboard` (o login). Secundario: **Soy operadora: verificar un certificado** → `/verify`.
1. **Pasaporte PyME.** Un cubo se acerca, sus caras se "llenan" con los documentos y pasa a `VERIFIED` (glow cian + sello). Copy: auditá a un socio en 1 clic sin exponer secretos comerciales.
2. **Sala de Armado + IA.** Aparece una licitación (tarjeta con rubros requeridos). 4–5 cubos verificados vuelan y **encajan** en un bloque. La barra "Integración local" se llena hasta pasar 30 %. Un chip "Agente IA: pliego validado · contrato Art. 1464 redactado".
3. **Firma + Escrow todo-o-nada.** Cada cubo del bloque se ilumina al firmar; el bloque se **sella** (contorno continuo, candado). Mostrar el caso negativo un instante: si un cubo no firma, el bloque se desarma y los fondos vuelven (reembolso). Termina en un **QR de certificado**.
4. **Liquidación atómica.** Entra un pago (partícula/haz) al bloque y se divide en hilos proporcionales que bajan a cada cubo con su %. Contador "< 1 s".
5. **Cierre.** Repetir CTA, badges de confianza (Solana, USDC, atestaciones SHA-256), mini FAQ (¿necesito saber de cripto? no · ¿qué pasa si un socio no firma? reembolso automático · ¿es legal? UTE Arts. 1463–1469 CCyCN).

## Datos de ejemplo (inventados, verosímiles)

Usar ~12 PyMEs nombradas para fichas, el resto anónimas. Ej.: *Transportes Puna SRL* (Transporte, Susques), *Perforaciones del Salar SA* (Perforación, Purmamarca), *Catering Altiplano* (Catering, Abra Pampa), *Electro Andina SRL* (Electricidad, Palpalá), *Metalúrgica Yala* (Metalmecánica, Yala), *Laboratorio Quebrada* (Análisis químico, Tilcara), *Seguridad Minera NOA* (EPP/HSE, San Salvador de Jujuy), *Logística Cauchari* (Logística, Olaroz) + algunas de Salta/Catamarca para que el 30 % local tenga sentido. Licitación de ejemplo: *"Servicio integral de campamento — Proyecto litio Cauchari"*.
Poner los datos en un único `landing-data.ts`.

## Cómo usar la skill `prototype`

Instalada en `.agents/skills/prototype` (symlink en `.claude/skills`). Es de **una pieza por corrida**: usarla para el **hero de cubos** primero, con 3 direcciones, por ejemplo:
- **Grilla isométrica** (orden, cubos en tablero, se elevan al verificarse)
- **Constelación** (cubos flotando libres con física suave, se atraen al formar UTE)
- **Torre/apilado** (las PyMEs caen y se apilan como bloques del consorcio)

Elegir ganador → `keep <variante>` → construir el resto de secciones sobre esa dirección.

## Fuera de alcance

Login real, conexión de wallet, lectura on-chain real. Todo en la landing es mock; los CTAs solo navegan.

## Definition of done

- `pnpm --filter @hacka/web build` y `typecheck` pasan.
- Lighthouse mobile performance razonable (escena no bloquea LCP: el titular renderiza antes que el canvas).
- Se entiende el producto sin leer el README: alguien que solo scrollea puede explicar "PyMEs verificadas se juntan, firman, y cobran su parte automáticamente".
