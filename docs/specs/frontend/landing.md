# Frontend — Landing

Responsable: **Mauri**. Rutas `src/app/(landing)/` (pública, SSG) y `src/app/verify/[pda]/` (pública, la que abre la minera desde el QR).

## 1. Base común (también la usa el dashboard)
- Next.js App Router + TypeScript + Tailwind + shadcn/ui. Fuente y paleta: tierra/minería (ocre del salar, gris piedra, acento verde "verificado").
- Componentes base en `src/components/ui` (shadcn) y de marca en `src/components/brand`: `Logo`, `StatusBadge` (Verificado / Autodeclarado / Vencido / Revocado), `OnchainLink` (link a Solscan con `?cluster=devnet`), `HashChip` (hash corto + copiar), `DemoBanner` ("Demo en Solana Devnet · datos sintéticos").
- Responsive (mobile-first), accesible (contraste AA, foco visible, `alt`), en español.
- SEO: metadata, OpenGraph con una imagen del producto, `sitemap.ts` y `robots.ts`.

## 2. Secciones de la landing (`/`)
| # | Sección | Contenido | Prioridad |
|---|---|---|---|
| 1 | Hero | "Armá tu UTE minera en horas, no en semanas." Subtítulo: confianza programable entre PyMEs. CTAs **Entrar al dashboard** (conecta la wallet) y **Ver demo** (scroll al cómo funciona) | P0 |
| 2 | La paradoja del papeleo | "Más papel ≠ más confianza": 3 tarjetas (un PDF se adultera, el contrato no frena la retención de 60–90 días, se vence la ventana de 15–30 días) | P0 |
| 3 | Problema real en Jujuy | Cifras (≥70% compre local, ≥30% local por UTE, Dec. 290/24) y las 4 fricciones. Las cifras sin fuente se marcan como estimadas | P0 |
| 4 | Cómo funciona | Línea de tiempo de 4 pasos: Pasaporte KYB → Sala de Armado con IA → Firma y Fondo Común en escrow → Cobro dividido al instante, con ícono y una línea cada uno | P0 |
| 5 | Para quién | Dos columnas: **PyMEs proveedoras** (se asocian sin miedo, cobran sin intermediarios) y **operadora minera** (carpetas pre-validadas, QR verificable, cupo local auditable) | P0 |
| 6 | Qué es real y qué no (transparencia legal) | Tabla honesta: firma con wallet = conformidad y mandato financiero, no firma digital (Ley 25.506) · la solidaridad del pliego sigue vigente · el contrato IA requiere revisión de un abogado · la Garantía de Oferta sigue siendo una póliza · el cobro de la minera en USDC es una simulación en la demo | P0 (pedido del debate) |
| 7 | Alcance | Solo UTE por licitación = 100% hoy; Consorcio de Cooperación y ACE como "próximamente" | P1 |
| 8 | Precios | Fee de constitución USD 250–500 · SaaS Pasaporte USD 50–120/mes · comisión 0,5–1% sobre cobros (*cuando se liquide on-chain*) · Yield sobre el Fondo Común: roadmap (en la demo se muestra simulado) | P1 |
| 9 | FAQ | ¿Por qué no DocuSign + banco? · ¿Necesito saber de cripto? · ¿Quién ve mis documentos? · ¿Qué pasa si un socio se baja? (reembolso todo-o-nada) · ¿Es válido legalmente? | P1 |
| 10 | Footer | Dev3pack Hackathon · Build Station Jujuy · Superteam AR · sponsors (Solana, Supabase, Firecrawl, ElevenLabs) · link al repo | P0 |

Animaciones discretas (fade/slide al hacer scroll, sin librerías pesadas). Lighthouse ≥ 90 en performance y accesibilidad.

## 3. Página pública de verificación `/verify/[pda]` (QR de la minera)
Server component que llama a `GET /api/verify/:pda`, más lecturas del RPC desde el cliente para mostrar la prueba en vivo.

Muestra:
- Nombre del consorcio y licitación (lo que el backend devuelva como público), **estado on-chain** (`Sealed`/`Awarded`...) con `StatusBadge`.
- Socios: razón social enmascarada o completa según lo que devuelva la API, % de participación, ✓ si firmó y fondeó, badge de attestation vigente y "Local Jujuy".
- Cupo local calculado (por ejemplo 70% ≥ 30% ✓).
- Fondo Común: total requerido frente al saldo real del vault (leído del RPC).
- `contract_hash` + **verificador drag & drop**: el usuario suelta el PDF del contrato, se calcula `SHA-256` en el navegador (`crypto.subtle.digest`) y se muestra ✓ o ✗ contra el hash on-chain.
- Links a Solscan (cuenta del consorcio, vault y cada tx) y "Verificado contra Solana ✓ hace N min" (de la reconciliación).
- Número de póliza de la Garantía de Oferta (dato informado, "no custodiado por la plataforma").
- Botón para imprimir o descargar el certificado (layout de impresión con el QR).

El QR (generado en el dashboard) apunta a `${NEXT_PUBLIC_APP_URL}/verify/<consortiumPda>`.

## 4. Criterios de aceptación
- [ ] La landing P0 está completa y es responsive, desplegada en Vercel.
- [ ] La sección "qué es real y qué no" está presente.
- [ ] `/verify/[pda]` muestra datos on-chain reales en Devnet y el drag & drop de hash funciona (✓ con el PDF correcto, ✗ con uno modificado).
- [ ] Lighthouse ≥ 90 (performance y accesibilidad) en `/`.
