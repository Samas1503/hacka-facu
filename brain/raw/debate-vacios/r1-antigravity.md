# Ronda 1: Análisis Independiente de Vacíos y Riesgos (Antigravity)

**Proyecto:** `hacka-facu` — Plataforma B2B para Armado Express y Trazabilidad de Consorcios Mineros (UTEs) en Solana  
**Documentos analizados:** `README.md` y `docs/PROPUESTA_HACKATHON_CONSORCIOS_MINEROS_SOLANA.pdf` (`propuesta.txt`)

A continuación se presenta el análisis crítico de **25 vacíos técnicos, legales, de negocio, de MVP y de seguridad**, priorizados por severidad (Alta → Media → Baja), seguido por el **Top 5 de puntos críticos a blindar antes de la demo**.

---

## 🔴 Severidad ALTA

### 1. Oráculo de Identidad y Autoridad en `attest_company`: ¿Quién verifica y firma que una PyME es real?
- **Dimensión:** Técnica / Solana / Anchor
- **Evidencia:** Línea 111 ("Cada empresa carga su carpeta legal una vez") y línea 221 (`1. attest_company: Registra PyME con hash de carpeta legal, vencimiento y flag is_local_jujuy`). No se especifica qué cuenta (`Signer`) tiene permiso para invocar o aprobar `attest_company`.
- **Por qué importa:** Es la primera pregunta de cualquier juez técnico o de negocio. Si la propia PyME ejecuta `attest_company` autofirmando que tiene `is_local_jujuy = true` y libre deuda AFIP ("self-attestation"), el lema *"Cero Empresas Fantasma"* (línea 109) se derrumba por completo. Si lo firma un administrador centralizado (la plataforma), pasamos a ser un cuello de botella manual y asumimos responsabilidad legal por certificar documentos falsos.
- **Propuesta concreta:** Definir explícitamente en el contrato Anchor un rol de **`AttesterAuthority`** (PDA o multisig de auditores autorizados: plataforma en MVP, extensible a Cámaras Mineras / Escribanos / Secretaría de Minería en producción) y usar o referenciar el estándar **Solana Attestation Service (SAS)**. En el MVP, separar el flujo en: PyME sube legajo → Agente IA + Validador verifica → `authority` emite la attestation on-chain vinculada al PDA `CompanyProfile [b"company", cuit_hash]`.

---

### 2. Brecha Financiera Real: Las mineras pagan en ARS/USD bancario a 60–90 días, no en USDC on-chain al Vault
- **Dimensión:** Producto / Negocio & Técnica
- **Evidencia:** Líneas 127–130 ("Adjudicada la obra, cada pago en USDC que entra al Vault del consorcio se reparte atómicamente en 1 segundo") y línea 246 ("Simulamos el pago de $50,000 USDC de un certificado de obra").
- **Por qué importa:** Ninguna operadora minera multinacional (Sales de Jujuy, Exar, Arcadium Lithium) paga facturas locales enviando USDC desde Phantom a un smart contract en Solana. Pagan por transferencia bancaria (CBU) en pesos (o MEP/dólar oficial al tipo de cambio del día) a la CBU de la UTE tras retener impuestos. Si el pago entra al banco tradicional de la UTE, el socio representante sigue pudiendo retener la plata antes de que llegue al Vault, rompiendo la promesa central del producto.
- **Propuesta concreta:** Explicitar la arquitectura de **Rampa B2B Automatizada (On-Ramp Virtual CBU/CVU → USDC)**: al constituir la UTE, se asigna un CVU/CBU dedicado mediante un proveedor regulado (ej. Pomelo / Manteca / Bitso Business / Ripio B2B). La minera paga en ARS por transferencia bancaria normal a ese CVU; el proveedor convierte automáticamente a USDC y deposita directo en el PDA Vault del consorcio en Solana, disparando `distribute_payment` sin que el socio líder toque el CBU.

---

### 3. Imposibilidad Fiscal del "Split Bruto" en 1 Segundo (Facturación, IVA, Ingresos Brutos y Retenciones AFIP/ARCA)
- **Dimensión:** Legal / Regulatoria & Producto
- **Evidencia:** Línea 97 ("Cobro dividido 45% / 35% / 20%"), línea 128 ("se reparte atómicamente en 1 segundo a la wallet de cada PyME según su % pactado") y línea 233 (`distribute_payment`).
- **Por qué importa:** En Argentina, una UTE inscripta tiene **CUIT propio**, factura a la minera, es sujeto de IVA y sufre retenciones de Ganancias, SUSS e Ingresos Brutos de Jujuy. Además, la UTE tiene costos comunes (tasas, seguros, personal propio) antes de repartir a los socios, y cada socio debe facturarle a la UTE o liquidar su participación según su posición fiscal. Si `distribute_payment` reparte el 100% bruto al instante según `% de participación estático`, desfinancia las obligaciones fiscales de la UTE y genera una contingencia tributaria grave ante ARCA (ex-AFIP) y Rentas de Jujuy.
- **Propuesta concreta:** Modificar la lógica de `distribute_payment` (y explicarlo en el pitch) para contemplar un **`TaxAndOpExReserveVault` (Bolsillo Fiscal/Operativo de la UTE)**: cada cobro entrante deduce primero el `%` o monto de reserva fiscal/operativa parametrizado en la orden de liquidación (o certificado de obra aprobado) y reparte el **neto distribuible** según los `bps` de cada socio.

---

### 4. Firma con Wallet ≠ Firma Digital Válida (Ley 25.506) ni Inscripción en Registro Público (Art. 1466 CCyCN)
- **Dimensión:** Legal / Regulatoria
- **Evidencia:** Líneas 180–185 ("Objeción 3 — Validez frente a IGJ / Registro Público: Defensa: El Art. 1463 CCyCN habilita instrumento privado y libertad de formas... Nuestra plataforma otorga fecha cierta inmutable (SHA-256)... mientras corre la inscripción registral").
- **Por qué importa:** Un jurado con perfil legal detectará dos errores en esa defensa:
  1. Bajo la **Ley 25.506**, una firma criptográfica con clave privada de Solana (Ed25519) **no es "Firma Digital"** (que requiere certificado emitido por Certificador Licenciado por ONTI), sino a lo sumo *Firma Electrónica*, cuya autoría debe probarse en juicio si alguien la desconoce.
  2. El **Art. 1466 CCyCN** exige que el contrato de UTE y la designación del representante se inscriban en el Registro Público correspondiente (en Jujuy, Dirección Provincial de Sociedades Comerciales / RPC). Sin inscripción o firmas certificadas, la minera suele rechazar la oferta en la apertura de sobres.
- **Propuesta concreta:** Aclarar que el PDF generado por la IA incluye un bloque para **Firma Digital con Token / Plataforma Homologada (Ley 25.506)** o certificación notarial digital de los apoderados societarios antes de hashearse (`contract_pdf_hash`). La firma en Solana ejecuta el **mandato fiduciario on-chain y el bloqueo de garantías**, mientras el hash SHA-256 sella exactamente el documento firmado digitalmente por los representantes legales acreditados.

---

### 5. Destino y Beneficiario de la Garantía de Oferta / Fondo Común en `sign_and_fund_vault`
- **Dimensión:** Técnica / Solana & Producto
- **Evidencia:** Líneas 57–59 ("constituir un Fondo Común Operativo y cubrir la Garantía de Oferta 1%–5%"), líneas 124–131 ("abre un Vault multiparte en USDC para integrar la Garantía de Oferta / Fondo Operativo... Mientras la minera evalúa el pliego 60–90 días...") y líneas 227–230 (`sign_and_fund_vault`).
- **Por qué importa:** Mezcla dos conceptos jurídicos y financieros distintos:
  1. La **Garantía de Mantenimiento de Oferta (1%–5%)** es a favor de la **operadora minera** (usualmente mediante Póliza de Caución, aval bancario o depósito en cuenta de la minera): si la UTE gana y no firma el contrato, la minera ejecuta la garantía.
  2. El **Fondo Común Operativo (Art. 1464 inc. f CCyCN)** es capital de trabajo propio de la UTE para operar.
  En las 4 instrucciones del contrato Anchor (`attest_company`, `create_consortium`, `sign_and_fund_vault`, `distribute_payment`) **no existe ninguna instrucción para usar, liberar, devolver o ejecutar el dinero depositado en el Vault de caución** una vez que el consorcio pasa a `SEALED`. ¡Los USDC de la caución quedan atrapados para siempre en el contrato!
- **Propuesta concreta:** Agregar (o documentar en la máquina de estados del contrato Anchor) la transición post-`SEALED` del Vault de caución:
  - `release_or_allocate_capital`: Si no ganan la licitación (o termina la obra), devuelve la caución + yield a cada PyME proporcionalmente; si ganan, permite transferir la prima a la aseguradora de caución o liberar el Fondo Común Operativo mediante aprobación M-de-N o hitos.

---

### 6. Contradicción Crítica entre "Abstracción de Wallets para PyMEs" (FODA) y "Solana Wallet Adapter" (MVP)
- **Dimensión:** MVP / Demo de 30h & Producto
- **Evidencia:** Líneas 170–176 ("Objeción 2 — Fricción de Wallets en PyMEs tradicionales... Defensa: Abstracción de cuentas (login corporativo con correo / passkeys)") vs. Línea 238 ("App Web: Next.js + Wallet Adapter + Supabase + IA") y línea 237 ("Los 3 socios firman con sus wallets").
- **Por qué importa:** En la diapositiva 05 prometemos abstracción de cuentas (email/passkeys sin frases semilla) como defensa clave ante el jurado, pero en la diapositiva 07 del MVP usamos `Wallet Adapter` clásico (Phantom/Solflare), y en una demo de 2 minutos en vivo cambiar entre 3 cuentas de Phantom distintas en el mismo navegador es propenso a fallar, lento y contradice la defensa de UX empresarial.
- **Propuesta concreta:** En el MVP, o bien integrar login social embebido (ej. **Privy / Web3Auth / Crossmint / Turnkey**) o implementar en la UI de demo un **"Selector de Rol / Multi-Signer Simulator"** que permita alternar en 1 clic entre las 3 PyMEs (con keypairs pre-fondeados en Devnet bajo capó o Wallet Adapter opcional) explicando cómo se conecta con Passkeys en producción.

---

### 7. Verificación de Vigencia y Revocación On-Chain de Attestations en `create_consortium` y `sign_and_fund_vault`
- **Dimensión:** Técnica / Solana / Anchor
- **Evidencia:** Líneas 221–226 (`1. attest_company: Registra PyME con hash de carpeta legal, vencimiento y flag is_local_jujuy. 2. create_consortium: ... valida on-chain local_share_bps >= 3000`).
- **Por qué importa:** Si `create_consortium` solo recibe un parámetro `local_share_bps` pasado por el frontend o no valida criptográficamente las cuentas `CompanyAttestation` de cada socio en el momento de crear y sellar la UTE, una PyME con la póliza de ART vencida ayer o con una attestation revocada por deuda fiscal podría sellar igual un consorcio.
- **Propuesta concreta:** Especificar que `create_consortium` y `sign_and_fund_vault` reciben por ` remaining_accounts` (o cuentas fijas de los socios) los PDAs `CompanyAttestation` de cada miembro y ejecutan en Rust:
  1. `require!(!attestation.is_revoked, ErrorCode::AttestationRevoked)`
  2. `require!(attestation.expires_at > Clock::get()?.unix_timestamp, ErrorCode::AttestationExpired)`
  3. Cálculo on-chain real de `local_share_bps` sumando únicamente los `share_bps` de las wallets cuyos PDAs tengan `is_local_jujuy == true`. Incluir también la instrucción `revoke_attestation`.

---

## 🟠 Severidad MEDIA

### 8. Ataque de Diccionario / Fuerza Bruta sobre Hashes SHA-256 de Documentos Estándar
- **Dimensión:** Seguridad y Privacidad
- **Evidencia:** Línea 115 ("en Solana se publica solo la Attestation firmada con hashes SHA-256 y fechas de vigencia") y línea 192 ("únicamente hashes criptográficos y flags booleanos en Solana").
- **Por qué importa:** Muchos certificados fiscales o registrales (constancia de CUIT, libre deuda estándar, certificados con plantillas fijas) tienen baja entropía. Si se publica el `SHA-256(archivo)` directo o el hash de campos como `(CUIT + estado)`, un competidor puede precomputar hashes de CUITs conocidos de Jujuy para inferir información o rastrear qué PyMEs están armando consorcios juntas antes de que cierre la licitación (filtración de estrategia comercial en una licitación competitiva).
- **Propuesta concreta:** Usar **Salted Hashes (`SHA-256(documento || cryptographic_salt_256bit)`)** o un **Merkle Tree con salts por hoja**, donde el `salt` se almacena cifrado en Supabase y solo se revela a los socios autorizados en la Sala de Armado o a la minera mediante el token incluido en el código QR.

---

### 9. Filtración de Inteligencia Competitiva On-Chain antes de la Apertura de Sobres
- **Dimensión:** Seguridad y Privacidad & Negocio
- **Evidencia:** Líneas 223–226 (`create_consortium: Crea la UTE anclando el contract_pdf_hash, wallets socias, % de participación (bps), caución requerida...`).
- **Por qué importa:** En una licitación minera privada o pública, **quién se asocia con quién y qué monto de caución están integrando** (que revela indirectamente el monto de la oferta económica, ya que la caución suele ser exactamente el 1% al 5% de la oferta) es **información ultraconfidencial** hasta el día de apertura de sobres. Si `create_consortium` publica en texto plano en Solana las wallets de las PyMEs (vinculadas a sus CUITs) y la caución, la competencia puede espiar todas las UTEs rivales y calcular cuánto van a ofertar.
- **Propuesta concreta:** No vincular públicamente el CUIT en texto plano en el PDA de Solana (usar un `company_commitment = SHA256(cuit || secret_salt)`) y explicar que para la caución las PyMEs pueden usar **wallets efímeras de consorcio** cuya vinculación con la identidad real solo se desencripta mediante la clave embebida en el **Certificado QR entregado dentro del sobre cerrado** a la minera.

---

### 10. Riesgo en Integración de Yield DeFi (Kamino/Marginfi): Liquidez, Slippage, Smart Contract Risk y Mock en Devnet
- **Dimensión:** Técnica / DeFi & MVP
- **Evidencia:** Línea 131 ("Mientras la minera evalúa el pliego (60–90 días), la caución bloqueada puede generar Yield DeFi seguro") y líneas 209–214 ("Colocados opcionalmente en protocolos DeFi auditados ~5%–8% APY").
- **Por qué importa:**
  1. En **producción**, si ocurre un exploit o crisis de liquidez en el protocolo externo de lending, la UTE pierde la Garantía de Oferta y queda descalificada de la licitación.
  2. En **Devnet (MVP 30h)**, los protocolos como Kamino o Marginfi muchas veces no tienen pools de USDC de Devnet compatibles con el mismo mint de USDC que usamos en el hackathon, por lo que una CPI real a Kamino en Devnet puede fallar o bloquear el desarrollo.
- **Propuesta concreta:** En la arquitectura del MVP, implementar un adaptador de Yield modular (`YieldVaultAdapter`) en nuestro programa Anchor que en Devnet calcule yield determinístico basado en `Clock::get()?.unix_timestamp` (o deposite en un mock pool propio en Devnet) y documentar que en Mainnet se integra vía CPI con **Kamino Lend / Save** exclusivamente en pools de USDC colateralizados con bonos del Tesoro (RWA como Ondo USDY / Mountain USDM) con flag opt-in por consorcio.

---

### 11. Responsabilidad Legal del Agente IA ante Errores de Redacción y la Trampa de Solidaridad
- **Dimensión:** Legal / Regulatoria & Producto
- **Evidencia:** Líneas 113–115 ("Redacta en segundos el Contrato Constitutivo de UTE (Art. 1464 CCyCN) con cláusulas de indemnidad cruzada ante solidaridad") y líneas 52–55 ("Como el pliego exige solidaridad, si te asociás con una empresa que tiene deuda... respondés con tu patrimonio").
- **Por qué importa:**
  1. Las cláusulas de **indemnidad cruzada** en el contrato interno de la UTE **son inoponibles frente a la minera y frente a trabajadores (Ley de Contrato de Trabajo) o el fisco**: la minera igual le cobra el 100% al socio solvente, y este luego debe demandar a su socio insolvente. El pitch debe ser cuidadoso en no vender que la cláusula de indemnidad elimina la solidaridad externa, sino que la **previene ex-ante** (con el KYB) y **cubre internamente ex-post** (con retención automática de cobros futuros en el smart contract).
  2. Si la IA alucina o redacta mal una cláusula del Art. 1464 CCyCN, ¿quién responde legalmente y qué pasa con el ejercicio ilegal de la abogacía?
- **Propuesta concreta:**
  - Aclarar que el Agente IA **no inventa cláusulas desde cero en texto libre**, sino que completa y parametriza **plantillas jurídicas pre-auditadas por abogados especialistas en derecho minero argentino**, verificando los 12 incisos obligatorios del Art. 1464 CCyCN.
  - Agregar una ventaja competitiva brutal: la **indemnidad programable on-chain** (si un socio pierde su Attestation de libre deuda durante la obra, el contrato puede pausar/redirigir su porcentaje de cobro a un escrow de contingencia hasta que regularice).

---

### 12. Gestión de Claves de Cifrado y Permisos de Lectura en Supabase (¿Quién tiene la llave?)
- **Dimensión:** Seguridad y Privacidad
- **Evidencia:** Línea 114 ("Los PDFs quedan cifrados en privado (Supabase)") y línea 118 ("Cualquier potencial socio verifica en 1 clic que el otro está en regla sin espiarle balances ni clientes").
- **Por qué importa:** Hay una tensión de diseño: si ningún socio puede ver los PDFs del otro ("sin espiarle balances"), ¿quién los lee para verificar que el PDF subido no es una foto en blanco antes de emitir la Attestation? Y cuando se arma el sobre para la minera, la minera **sí necesita ver los PDFs reales** (balances, libre deuda, certificados). Si Supabase cifra con una clave del servidor, un administrador de la plataforma podría robar todos los secretos comerciales de las PyMEs mineras del NOA.
- **Propuesta concreta:** Definir un modelo de acceso de 3 niveles con **Row Level Security (RLS) + Cifrado por Sobres (Envelope Encryption AES-256-GCM)**:
  1. **Nivel Público / Entre Pares:** Solo ven los metadatos verificados y la Attestation on-chain (`is_local_jujuy`, fecha de expiración, score de capacidad, hashes).
  2. **Nivel Auditoría (IA / Validador):** Acceso efímero en memoria durante la homologación para extraer fecha de vencimiento, CUIT y validar autenticidad (ej. QR de AFIP).
  3. **Nivel Sobre Licitatorio (Minera):** El Certificado QR contiene un *capability token* con expiración que permite al comité de compras de la minera descargar el dossier documental desencriptado de la UTE.

---

### 13. Gobernanza Post-Sellado: ¿Cómo se modifican porcentajes (Adendas) o se reemplaza a un socio en incumplimiento?
- **Dimensión:** Técnica / Solana & Legal
- **Evidencia:** Línea 96 ("4. TRAZABILIDAD & SPLIT: Adendas y Remitos Sellados") vs. Líneas 220–236 (las 4 instrucciones del contrato Anchor no incluyen ninguna instrucción para registrar adendas, remitos ni modificar los `bps` de participación).
- **Por qué importa:** La caja 4 del diagrama principal promete *"Adendas y Remitos Sellados"*, pero el diseño técnico del smart contract de la página 4 lo ignora por completo. Además, en obras mineras de 6 a 24 meses es habitual que un socio aporte más maquinaria a mitad de obra y cambie el reparto del 35% al 45% para un certificado específico, o que haya que congelar a un socio incumplidor.
- **Propuesta concreta:** Agregar al diseño del programa Anchor (o al menos documentar su firma e incluir una función ligera) la instrucción `propose_and_seal_addendum` (o permitir que `distribute_payment` acepte un `milestone_id` / `remito_hash` o lea los `bps` actualizados tras firma M-de-M de una adenda on-chain).

---

### 14. Regulación Cambiaria y Cripto en Argentina (CNV PSAV, UIF y Restricciones BCRA para Empresas)
- **Dimensión:** Legal / Regulatoria
- **Evidencia:** Líneas 175–176 ("rampas locales ARS ↔ USDC integradas"), línea 194 ("Ingresos Reales en USDC"). Ausente cualquier mención a la Ley 27.739 (Registro PSAV de CNV) o normativas del BCRA sobre tenencia de activos externos/cripto para sociedades.
- **Por qué importa:** Si la plataforma ofrece directamente rampas ARS ↔ USDC o custodia fondos, entra bajo la regulación de **Proveedor de Servicios de Activos Virtuales (PSAV)** ante la **CNV** y es Sujeto Obligado ante la **UIF** (prevención de lavado). Además, bajo ciertas restricciones del BCRA (MULC), las empresas que compran dólar cripto (CCL/MEP indirecto) pueden perder acceso al mercado oficial de cambios si importan insumos.
- **Propuesta concreta:** Blindar la respuesta ante el jurado en dos frentes:
  1. **No Custodial + Partner PSAV:** Nuestro protocolo en Solana es **100% no-custodial** (smart contracts puros); la conversión ARS ↔ USDC la ejecuta un partner local ya inscripto como PSAV en CNV.
  2. **RIGI y Minería Exportadora:** Las operadoras de litio (y proyectos adheridos al RIGI / régimen exportador) operan crecientemente con libre disponibilidad de divisas y contratos dolarizados, donde el pago directo o dolarizado a proveedores críticos tiene encaje natural.

---

### 15. Límites de Tamaño de Cuenta, PDAs y Redondeo de "Dust" en `distribute_payment`
- **Dimensión:** Técnica / Solana / Anchor
- **Evidencia:** Líneas 223–236 (`create_consortium`, `sign_and_fund_vault`, `distribute_payment`). No se definen semillas de PDAs, límite máximo de socios (`MAX_MEMBERS`), ni cómo se maneja el resto aritmético (`dust`) al dividir USDC por `bps`.
- **Por qué importa:**
  1. En Solana, el tamaño de una cuenta (`space`) debe fijarse al inicializarla (o usar `realloc`). Además, una transacción tiene un límite de 1232 bytes y 64 cuentas: si una UTE tiene demasiados socios, `distribute_payment` fallaría al pasar todas las Associated Token Accounts (ATAs) en una sola instrucción.
  2. Al dividir montos en `bps` (ej. 3333 + 3333 + 3334 = 10000, o un pago impar), la división entera en Rust (`amount * share_bps / 10000`) deja micro-centavos de USDC (`dust`) en el Vault, o peor, si está mal programada puede intentar transferir más del saldo disponible.
- **Propuesta concreta:**
  - Fijar `MAX_MEMBERS = 8` (en la vida real el 99% de las UTEs mineras tienen entre 2 y 5 socios), lo que garantiza `space` fijo predecible y ejecución atómica en 1 sola transacción sin problemas de límite de cuentas.
  - Documentar las semillas exactas de los PDAs:
    - `CompanyAttestation`: `[b"company", company_authority.key().as_ref()]`
    - `Consortium`: `[b"consortium", consortium_id.to_le_bytes().as_ref()]`
    - `EscrowVault`: ATA del PDA `Consortium` para el mint de USDC.
  - En `distribute_payment`: descontar primero el `protocol_fee_bps`, calcular la cuota de los primeros `N-1` socios por división entera y asignar al último socio (o al socio líder/tesorería) el remanente exacto (`remaining_amount`) para que el Vault quede en 0 y nunca falle por redondeo.

---

### 16. Dependencia Frágil de Firecrawl para Pliegos Mineros (que en la vida real son PDFs privados de +100 páginas)
- **Dimensión:** MVP / Demo de 30h & Técnica
- **Evidencia:** Línea 11 ("Sponsors: Solana • Supabase • Firecrawl • ElevenLabs") y línea 110 ("Lee el pliego de licitación (vía PDF o Firecrawl)").
- **Por qué importa:** Las mineras privadas en Jujuy (Sales de Jujuy, Exar) rara vez publican sus pliegos completos en URLs públicas abiertas al scraping web (suelen enviarse por portales cerrados como Ariba o por correo en PDF bajo NDA). Si en la demo dependemos en vivo de que Firecrawl scrapee una web externa que puede tardar 20 segundos, bloquear por Cloudflare o caerse el Wi-Fi del venue en Jujuy, la demo de 2 minutos se arruina.
- **Propuesta concreta:** Usar **Firecrawl** para un caso de uso 100% real, público y verificable en segundos:
  1. Scrapear portales públicos de licitaciones / boletines oficiales mineros de Jujuy o páginas web públicas de las PyMEs proveedoras para **autocompletar su Pasaporte PyME y capacidades técnicas (flota, certificaciones ISO, antecedentes)** al hacer onboarding.
  2. Para el pliego en la demo en vivo, tener una URL pública alojada por nosotros (que Firecrawl extrae en `<2s`) **con fallback instantáneo en caché/PDF local** por si falla la red del hackathon.

---

### 17. Paradoja de Adopción (Go-To-Market): ¿Quién impulsa la plataforma si al "Socio Líder" le conviene el sistema viejo?
- **Dimensión:** Producto / Negocio
- **Evidencia:** Líneas 62–64 ("En la UTE clásica, el representante recibe el 100% del pago de la minera y suele demorar 30–90 días en girar su parte a las PyMEs más chicas") y líneas 199–214 (Modelo de Negocios).
- **Por qué importa:** Un jurado de negocios preguntará: *"Si tradicionalmente la empresa más grande de la UTE es la que lidera la licitación y se beneficia financieramente de retener el dinero de las PyMEs chicas durante 60 días (jineteando la tasa de interés), ¿por qué aceptaría usar esta plataforma que le quita ese poder?"*
- **Propuesta concreta:** Incluir en la narrativa de Go-To-Market que el dolor del Socio Líder es **no llegar al 30% de cupo local jujeño (Decreto 290/24) a tiempo** o comerse un **juicio millonario por solidaridad laboral** de una subcontratista local desordenada. Para el Socio Líder, la plataforma es su seguro contra empresas fantasma y la llave para cumplir el Decreto 290/24 en 48 horas; para las PyMEs locales jujeñas (nucleadas en **CASEMI Jujuy / CAPMIN**), es la condición estándar exigida por la Cámara para asociarse con empresas de afuera.

---

### 18. Mecanismo de `refund_if_expired`: ¿Quién paga el gas/ejecución y cómo se evita un bloqueo en el último segundo?
- **Dimensión:** Técnica / Solana / Anchor
- **Evidencia:** Línea 97 ("Todo-o-Nada (Refund si falta 1)"), líneas 127–129 ("si falta 1 firma o depósito al vencer el plazo, cada PyME retira el 100% de sus fondos automáticamente") y línea 230 (`refund_if_expired`).
- **Por qué importa:** En Solana los smart contracts no se auto-ejecutan solos al llegar un timestamp ("automáticamente" requiere un crank/keeper o que cada usuario invoque `refund_if_expired`). Además, si 2 socios depositaron, falta 1 minuto para que venza el plazo (`deadline_ts`), ¿qué pasa si el 3er socio intenta firmar después de `deadline_ts` pero antes de que alguien llame a `refund_if_expired`?
- **Propuesta concreta:**
  - En `sign_and_fund_vault`: validar estrictamente `require!(Clock::get()?.unix_timestamp <= consortium.deadline_ts, ErrorCode::ConsortiumExpired)`.
  - Hacer que `refund_if_expired` sea **permissionless** (cualquier socio o un crank de nuestro backend puede ejecutarlo en una sola transacción que devuelve de golpe los USDC a las ATAs de todos los socios que habían aportado, cerrando el Vault y recuperando el rent en SOL).

---

### 19. Autoridad de Upgrade del Programa Anchor y Riesgo de Rug-Pull / Backdoor Administrativo
- **Dimensión:** Técnica / Solana & Seguridad
- **Evidencia:** Ausente en el documento.
- **Por qué importa:** Si el contrato custodia cauciones y cobros de licitaciones de USD 150.000 a USD 2.000.000+ (línea 196), pero la `UpgradeAuthority` del programa en Solana está en una single-wallet de los desarrolladores, un atacante que comprometa esa clave (o un insider) puede actualizar el contrato y vaciar todos los Escrow Vaults activos.
- **Propuesta concreta:** Documentar que en producción la `UpgradeAuthority` del programa `consortium_builder` y la tesorería del protocolo residen en un **Squads Multisig v4 (3-de-5 con Timelock de 48h)**, mientras que cada Vault de UTE es un PDA sin función de retiro administrativo (`no admin backdoor`).

---

### 20. Protección de Datos Personales (Ley 25.326) e Inmutabilidad en Blockchain
- **Dimensión:** Seguridad y Privacidad & Legal
- **Evidencia:** Línea 111 ("Cada empresa carga su carpeta legal una vez: CUIT, libre deuda fiscal/laboral, póliza ART...") y línea 221 (`attest_company`).
- **Por qué importa:** Las carpetas legales de PyMEs (especialmente empresas unipersonales, SAS o SRLs familiares muy comunes en Jujuy, más las nóminas de personal en los certificados de ART y AFIP F.931) contienen **datos personales de trabajadores y socios**. Bajo la **Ley 25.326 de Protección de Datos Personales**, existe el derecho de rectificación y supresión. Si se guarda cualquier dato personal identificable on-chain en Solana, es imposible borrarlo.
- **Propuesta concreta:** Establecer por diseño que **jamás se escribe un dato personal ni nómina en Solana**: las nóminas de ART/F.931 viven exclusivamente en Supabase Storage (donde pueden eliminarse o actualizarse cumpliendo la Ley 25.326), y en Solana solo se almacena el PDA derivado de un identificador opaco (`company_id_hash`), el root hash salteado y timestamps de vigencia.

---

## 🟢 Severidad BAJA

### 21. Justificación y Latencia de ElevenLabs dentro de una Demo de 120 Segundos
- **Dimensión:** MVP / Demo de 30h & Producto
- **Evidencia:** Línea 11 ("Sponsors: ... ElevenLabs"), líneas 116–117 ("Con ElevenLabs genera un resumen de voz claro con las obligaciones de cada socio antes de firmar") y líneas 220–249 (Guion de 2:00 min, donde ElevenLabs ni siquiera se menciona).
- **Por qué importa:**
  1. En el guion cronometrado de 2 minutos (líneas 220–248) **se olvidaron de incluir el momento en que suena ElevenLabs**. Si no se muestra en la demo, no suma puntos con el sponsor.
  2. Si se reproduce un audio largo en vivo durante un pitch de 120 segundos, consume 20–30 segundos valiosos o se pisa con la voz del presentador.
- **Propuesta concreta:** Incluir en el minuto `0:50–1:00` del guion un **"Briefing Ejecutivo de Voz de 7 segundos"** generado con ElevenLabs (ej. *"Alerta legal UTE Litio Olaroz: Cupo jujeño validado al 40%. Cláusula de solidaridad activa: se requiere caución de 15.000 USDC antes del viernes"*), con botón de Play y ondas de audio visibles en la Sala de Armado, y pre-cachear el MP3 por si la API de ElevenLabs tiene latencia durante el pitch.

---

### 22. Validación de Autenticidad de los PDFs Subidos (Basura entra → Attestation sale)
- **Dimensión:** Producto & Seguridad
- **Evidencia:** Líneas 111–116 ("Cada empresa carga su carpeta legal una vez... Los PDFs quedan cifrados en privado y en Solana se publica solo la Attestation").
- **Por qué importa:** El documento critica en la línea 19 que *"un PDF se adultera en minutos"*, pero luego en la línea 111 dice que la PyME *"carga su carpeta legal"* (en PDF) a nuestra plataforma para obtener la Attestation. Un juez atento retrucará: *"Si un PDF se adultera en minutos, ¿qué impide que la PyME suba un PDF adulterado a su plataforma y ustedes le sellen un hash SHA-256 en Solana dándole apariencia de válido?"*
- **Propuesta concreta:** Explicar que la homologación del **Pasaporte PyME** no hashea ciegamente cualquier PDF subido, sino que el motor de validación verifica la fuente primaria:
  1. Extrae y valida el **código de verificación / QR oficial de AFIP (ARCA), SRT (ART) y Registro Minero de Jujuy** (usando Firecrawl / scraper de validación contra los endpoints oficiales de consulta pública de constancias).
  2. Solo cuando la fuente oficial confirma la validez del certificado se firma la Attestation en Solana.

---

### 23. Verificación Criptográfica Real en la Página del Certificado QR para la Minera
- **Dimensión:** Técnica / MVP
- **Evidencia:** Líneas 123–126 ("emite un Certificado QR Auditable On-Chain que se adjunta al sobre de licitación"), línea 244 ("página pública QR de verificación para la minera").
- **Por qué importa:** Muchos equipos de hackathon hacen una página de verificación QR que simplemente lee de Supabase (`SELECT * FROM consortiums WHERE id = ...`). Si un juez técnico pide ver el código o el link a Solana Explorer desde la página del QR y ve que solo lee de la base de datos Web2, se pierde toda la credibilidad Web3.
- **Propuesta concreta:** Asegurar que la ruta pública `/verify/[consortiumPda]` haga `connection.getAccountInfo(consortiumPda)` directamente contra **Solana Devnet RPC** desde el cliente, muestre en vivo el estado on-chain (`SEALED`), el balance real de USDC del Vault ATA, las firmas (tx hashes clickeables a **Solscan / Solana Explorer ?cluster=devnet**) y permita arrastrar el PDF del contrato UTE para recalcular su `SHA-256` en el navegador (`crypto.subtle.digest`) y comprobar en vivo que coincide bit a bit con `consortiumAccount.contract_pdf_hash`.

---

### 24. Manejo de Cancelación Unilateral Antes del Vencimiento (`cancel_before_sealed`)
- **Dimensión:** Técnica / Solana & Producto
- **Evidencia:** Líneas 127–129 ("si falta 1 firma o depósito al vencer el plazo, cada PyME retira el 100% de sus fondos automáticamente").
- **Por qué importa:** ¿Qué pasa si el plazo para armar la UTE vence en 10 días, la PyME A ya depositó $20.000 USDC hoy, y a las 2 horas la PyME C avisa por teléfono que no va a participar de la licitación? Si el contrato solo tiene `refund_if_expired`, la PyME A tiene sus $20.000 USDC secuestrados durante 10 días hasta que expire el reloj, impidiéndole usar ese capital para armar otra UTE con otro socio para la misma licitación.
- **Propuesta concreta:** Permitir que mientras el estado sea `PENDING` (no `SEALED`), un socio que aún no firmó pueda emitir `reject_consortium` (o que cualquier socio que ya depositó pueda ejecutar `withdraw_before_seal` antes de que se complete la última firma), destrabando el capital de inmediato si una negociación se cae.

---

### 25. Economía de Costos y Fricción de `SOL` para Gas/Rent en PyMEs que Solo Tienen USDC
- **Dimensión:** Técnica / Solana & Producto
- **Evidencia:** Línea 168 ("Solana lo hace en 1 segundo y por $0.001") y líneas 175–176 ("rampas locales ARS ↔ USDC integradas para operar como una cuenta fintech común").
- **Por qué importa:** Aunque el fee de Solana sea $0.001 y el rent de una cuenta PDA sea ~0.002 SOL, una PyME que convierte ARS a USDC vía rampa fintech tiene **USDC, pero 0 SOL** en su wallet. Si al intentar ejecutar `sign_and_fund_vault` la transacción rebota con `Insufficient funds for fee/rent` porque no compraron `SOL`, la experiencia "como una cuenta fintech común" fracasa.
- **Propuesta concreta:** Mencionar el uso de un **Fee Payer / Gasless Relayer patrocinado por la plataforma** (la plataforma firma como `feePayer` en Solana y absorbe los centavos de `SOL` de gas y rent de los PDAs dentro del Fee de Constitución de $250–$500 USD), y en la demo de Devnet incluir un botón o auto-funding silencioso de SOL + Devnet USDC para que ninguna firma falle en vivo.

---

## 🏆 Top 5 para Arreglar Antes de la Demo

Si solo tenemos tiempo de blindar 5 cosas en el código, la UI y el pitch antes de pararnos frente al jurado de Dev3pack, son estas:

1. **Verificación On-Chain Real de Attestations y Cupo ≥30% en el Smart Contract (#1 y #7):**  
   Que `create_consortium` / `sign_and_fund_vault` en Anchor no acepten un simple número pasado por frontend, sino que lean las cuentas PDA `CompanyAttestation` de los socios, verifiquen on-chain que no estén vencidas (`expires_at > now`), que estén emitidas por una autoridad verificadora (no autofirmadas sin control) y sumen los `bps` de las empresas con `is_local_jujuy == true` exigiendo `>= 3000` (30%).

2. **Página del Certificado QR con Verificación Criptográfica en Vivo contra Solana Devnet (#23):**  
   Que la vista `/verify/[pda]` para la minera lea directo del RPC de Solana Devnet, muestre links reales a Solscan Devnet de cada firma/depósito y tenga un validador drag-and-drop donde al soltar el PDF del contrato generado por la IA calcule el `SHA-256` en el navegador y muestre el match verde contra el hash guardado en el PDA de Solana.

3. **Simulador Multi-Socio Fluido + Momento ElevenLabs de 7s + Fallback de Firecrawl (#6, #16 y #21):**  
   Para que la demo de 2 minutos sea infalible:
   - Poder firmar como las 3 PyMEs sin trabarse cambiando extensiones de navegador.
   - Tener el scraping de Firecrawl apuntando a una URL controlada con fallback instantáneo por si falla el Wi-Fi.
   - Incluir en el minuto `0:50` el resumen de voz de 7 segundos de ElevenLabs leyendo la alerta de solidaridad y cupo local.

4. **Narrativa Sólida del Flujo Bancario y Fiscal para la Minera (#2 y #3):**  
   Tener preparada la respuesta exacta (y un diagrama visual o badge en la UI de Split) para cuando el jurado pregunte *"¿Pero la minera paga en USDC?"* y *"¿Y los impuestos de la UTE?"*:
   - **On-Ramp B2B:** La minera transfiere ARS/USD a un **CVU/CBU corporativo dedicado (PSAV regulado)** que convierte automáticamente a USDC y deposita en el Vault PDA.
   - **Bolsillo Fiscal:** `distribute_payment` separa automáticamente el `%` de reserva fiscal/operativa del CUIT de la UTE antes de liquidar el neto en 1 segundo a cada PyME.

5. **Cierre del Ciclo del Capital en el Vault y Claridad Legal sobre Solidaridad + Ley 25.506 (#4, #5 y #11):**  
   Explicar claramente que:
   - La plataforma verifica autenticidad contra fuentes oficiales (QR AFIP/ART/Registro Minero) antes de emitir la Attestation (#22).
   - El PDF generado por la IA sobre plantillas legales auditadas es compatible con **Firma Digital Ley 25.506** para inscripción en el Registro Público, mientras Solana ejecuta la custodia atómica del Fondo Común / Garantía y permite tanto el reembolso automático (`refund_if_expired`) como la liberación post-licitación.
