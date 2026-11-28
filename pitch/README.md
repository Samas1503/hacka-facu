# Pitch deck — Consorcios PyME (Dev3pack 2026)

Este es un deck navegable hecho con [HyperFrames](https://hyperframes.heygen.com) (slideshow, no un video). Tiene 7 slides, fragmentos que se revelan de a uno, modo presentador con notas y un timer. El pitch completo dura **114 s**.

## Cómo abrirlo y presentarlo

Necesitás Node 22 o más nuevo. La primera vez el CLI se descarga solo.

```bash
cd pitch
npx hyperframes@0.9.104 present .        # sirve el deck en http://localhost:3004 (otro puerto: --port 3010)
```

1. Abrí `http://localhost:3004`: esa pestaña es la del **presentador**.
2. Tocá **Present** en la cápsula de abajo a la derecha (o apretá `P`). Se abre la pestaña de la **audiencia**, sincronizada con la del presentador.
3. En la vista de presentador ves las notas (se pueden editar y quedan guardadas en el navegador) y el timer.
4. Para compartir: en Google Meet compartí la **pestaña** de audiencia. En Zoom, arrastrá esa pestaña a su propia ventana y compartí esa ventana.

> `index.html` es la composición en sí. Si lo abrís con doble clic no funciona como deck: usá siempre `present`.

### Atajos de teclado

| Tecla | Acción |
|---|---|
| `→` / `Espacio` | Siguiente fragmento o slide |
| `←` / `Backspace` | Anterior |
| `P` | Abrir la ventana de audiencia (modo presentador) |
| `F` | Pantalla completa |

### Animaciones y transiciones

- Al avanzar (`→`), cada slide entra con un **barrido**: un velo oscuro con borde cian cruza de izquierda a derecha (0,55 s) y el contenido entra escalonado (bajada → título → elementos, 0,4–0,6 s cada uno). Cada fragmento tiene su propia entrada (contadores, cubos que vuelan y encajan, sello, haz de pago, etc.).
- Al retroceder (`←`), el slideshow salta a la slide anterior ya armada y el velo barre al revés (0,5 s), sin repetir las entradas.
- Las animaciones nunca bloquean: si apretás `→` en el medio de una, salta al paso siguiente.
- Sólo se animan dentro de `present`. En `check`/`snapshot` cada fragmento se ve en su estado final. Con *reducir movimiento* activado en el sistema (`prefers-reduced-motion`), el deck salta directo a cada estado sin animar.

### Antes de presentar

```bash
npx hyperframes@0.9.104 check            # lint, runtime, layout y contraste
npx hyperframes@0.9.104 snapshot --at 4,16,29.5,39,48.5,58,67   # PNG de cada slide
```

Las capturas de cada estado están en `snapshots/`.

## Guion completo (114 s)

Los números `[1]`, `[2]`… marcan cada vez que apretás `→` dentro de una slide.

### 1 · Hook — 12 s
Imaginate que sos una PyME de Jujuy y sale una licitación de litio. Sola no llegás: necesitás socios. Y armar una UTE hoy lleva meses de papeles. Nosotros hacemos que armes tu UTE minera en días, no en meses.

### 2 · Problema — 20 s
[1] Cada UTE tiene que tener al menos un 30 % de proveedores locales: lo pide el Decreto 290 de Jujuy.
[2] Y tenés apenas entre 15 y 30 días para ofertar.
[3] Cuando por fin cobran, el socio líder puede retener la plata de todos entre 30 y 90 días.
[4] ¿La respuesta de siempre? Más papel. Pero un PDF se adultera en minutos. Más papel no es más confianza.

### 3 · Solución — 25 s
[1] Primero, tu Pasaporte PyME: subís tus papeles una vez y cualquier socio los verifica en un clic, sin ver tus secretos comerciales.
[2] En la Sala de Armado, un agente de IA lee el pliego, controla el cupo local y redacta el contrato de la UTE según el Artículo 1464.
[3] Firman todos o no firma nadie: si falta una firma, cada uno recupera su plata. La minera recibe un QR para verificar la UTE.
[4] Y cuando entra un pago de 50 mil dólares, se divide solo en menos de un segundo: 45, 35 y 20 por ciento. Nadie retiene nada.

### 4 · Demo — 30 s (en vivo, pestaña de la app)
1. **Verificar un socio (≈7 s):** abrí el Pasaporte de Perforaciones del Salar. "Mirá: documentos vigentes y su atestación en Solana, en un clic."
2. **Armar la UTE con IA (≈9 s):** en la Sala de Armado, abrí la licitación "Campamento Cauchari". "La IA valida el pliego, el cupo local da 58 % y el contrato ya está redactado."
3. **Firmar y sellar (≈7 s):** firmá con los 5 socios. "Cinco de cinco firmas: el escrow se sella y sale el QR para la minera."
4. **Pagar y dividir (≈7 s):** pagá el certificado de avance (186.400 USDC). "Cada socio cobró su parte. Menos de un segundo."

**Si la demo falla:** apretá `→` una vez. Aparece el respaldo con los mismos 4 resultados (socio verificado, UTE armada, 5 de 5 firmas con QR, cobro dividido) y los contás igual, señalando cada tarjeta.

### 5 · Por qué confiar — 12 s
[1] ¿Por qué confiar? Corre en Solana: cada legajo queda atestado con un hash y el escrow no lo puede retener nadie, ni siquiera nosotros.
[2] Y somos claros: firmar con la wallet es conformidad, no firma digital; la garantía de oferta sigue siendo una póliza; y el pago en USDC de la minera hoy está simulado.

### 6 · Modelo de negocio — 8 s
Ganamos con una tarifa por cada UTE constituida, una suscripción mensual al Pasaporte y una comisión chica sobre cada cobro que dividimos.

### 7 · Cierre — 7 s
Somos Samuel, Mauricio, Mayko y Franco. Tu próxima UTE puede estar sellada antes de que cierre la licitación. Reclamá tu Pasaporte PyME. ¡Gracias!

## Estructura

```
pitch/
├── index.html          # composición: 7 escenas + isla JSON del slideshow (notas y fragmentos)
├── assets/fonts/       # Geist y Geist Mono (OFL), locales para que no dependan de la red
├── snapshots/          # PNG de cada slide y de cada fragmento
├── hyperframes.json, meta.json, package.json
└── AGENTS.md / CLAUDE.md   # guía de HyperFrames para agentes (la genera el scaffold)
```

Para editar las notas, los fragmentos o el orden de las slides, cambiá el bloque `<script type="application/hyperframes-slideshow+json">` al principio del `<body>`. Los fragmentos son tiempos absolutos del timeline: cada slide ocupa una franja (hook 0–8 s, problema 8–20, solución 20–34, demo 34–44, confianza 44–54, negocio 54–62, cierre 62–72).

Los datos de ejemplo (PyMEs, hashes, montos, código de certificado) son los mismos que usa la landing de Franco.
