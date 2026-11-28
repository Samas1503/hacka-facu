# Debate de vacíos — Ronda 2 (Cursor): crítica cruzada

Fuentes: `/tmp/hacka-debate/r1-cursor.md`, `r1-antigravity.md`, `r1-devin.md` + `propuesta.txt`. No se editó el repo ni los r1 ajenos.

---

## A. Desacuerdos

### 1. Antigravity #2 — CVU/CBU + PSAV como “propuesta concreta” que cierra el vacío
- **Objeción:** El diagnóstico (la minera no paga USDC) es correcto y de severidad alta. La **solución propuesta no cierra** el vacío: la trata como arquitectura lista (“convierte automáticamente… sin que el socio líder toque el CBU”) cuando en realidad abre un problema mayor (PSAV, titularidad del CVU, CUIT UTE, retenciones antes de convertir, quién manda la orden de sweep). Presentarlo como cierre ante jurado invita a una segunda pregunta que hoy no tienen respuesta.
- **Corrección:** Mantener el vacío abierto. Respuesta honesta: *demo mockea wallet Minera*; *producción = partner PSAV + UTE inscripta — roadmap, no feature*. Un diagrama de rampa es válido como hipótesis, no como “propuesta concreta resuelta”.

### 2. Antigravity #3 / Top 5 #4 — `TaxAndOpExReserveVault` como fix del split fiscal
- **Objeción:** Bien el problema (split bruto es inviable). Mal priorizar un bolsillo fiscal on-chain como respuesta de pitch: complica el contrato, no genera facturas AFIP/ARCA ni calcula retenciones reales, y da falsa sensación de compliance. El jurado fiscal no se convence con otro PDA.
- **Corrección:** El cierre correcto es **scope**: MVP = pre-adjudicación; post-cobro = liquidación neta off-chain / ledger fiscal; on-chain solo reparte un monto ya neto que un humano/ERP cargó. Reserva on-chain es fase 3, no blindaje de demo.

### 3. Antigravity #7 + Top 5 #1 — validar `local_share_bps` leyendo attestations como #1 a blindar
- **Objeción:** Es buena ingeniería (evitar que el frontend mienta el número), pero **no eleva la verdad del cupo local**. Si el emisor del flag `is_local_jujuy` es la plataforma (#1 de todos), la suma on-chain sigue siendo tautológica. Ponerlo como el #1 pre-demo **mal prioriza** frente a pago/garantía/alcance legal.
- **Corrección:** Implementar la lectura de PDAs si hay tiempo (anti-trampas de UI), pero el mensaje al jurado debe ser: *“enforceamos consistencia sobre attestations de emisor X; la fuente de verdad del Registro 290/24 sigue off-chain”*. Prioridad demo detrás de emisor explícito + flujo de pago + mock matrix.

### 4. Antigravity #10 — YieldAdapter + pools RWA (Ondo/Mountain) en el cierre
- **Objeción:** Mezcla un mock sensato (yield determinístico en Devnet) con narrativa Mainnet de RWA que el doc no soporta y el MVP no construirá. “Yield DeFi seguro” + bonos del Tesoro tokenizados es **escalada de overclaim**, no mitigación.
- **Corrección:** Mock etiquetado o corte del pitch. Cero CPI a Kamino en 30h. Roadmap genérico “opt-in lending USDC auditado” sin nombrar RWA como si estuviera diseñado.

### 5. Antigravity #14 — RIGI / libre disponibilidad de divisas como defensa de pago cripto
- **Objeción:** Exagerado. Que un proyecto esté en RIGI no implica que la tesorería de compras a proveedores locales deje de pagar en ARS con retenciones a la CBU de la UTE. Usarlo como blindaje ante jurado local suena a handwaving.
- **Corrección:** Separar: (a) régimen cambiario del exportador ≠ (b) modalidad de pago a PyMEs proveedoras. No invocar RIGI salvo evidencia de un pliego/piloto concreto.

### 6. Antigravity #11 — “indemnidad programable on-chain” como “ventaja competitiva brutal”
- **Objeción:** Retener cobros futuros si cae una attestation es interesante, pero **no mitiga la solidaridad externa** ante minera/trabajadores/fisco (el propio Antigravity lo admite en el mismo ítem). Venderlo como “brutal” recrea el overclaim que criticamos en el doc.
- **Corrección:** Presentarlo como mejora inter-partes opcional post-MVP. Value prop estable: KYB reduce mala selección; escrow/split reduce abuso de cobros; solidaridad del pliego sigue intacta.

### 7. Antigravity Top 5 #3 — ElevenLabs 7s como uno de los 5 blindajes críticos
- **Objeción:** Útil para puntos del sponsor, **mal priorizado** frente a agujeros que tumban credibilidad (pago, garantía vs fondo, firma, attestations). El propio Antigravity #21 lo marca baja; contradice al subirlo al Top 5.
- **Corrección:** Audio precacheado como nice-to-have del guion. Top 5 debe ser sustancia, no checklist de sponsor.

### 8. Devin #12 — % del Fondo Común como colateral de indemnidad cruzada
- **Objeción:** Confunde finalidades del capital: el Fondo Común es capital de trabajo / caución entre socios, no seguro de solidaridad. Inmovilizar un % para indemnidad puede dejar la UTE sin operar; y ante quiebra del socio, el colateral suele ser insuficiente frente a un claim laboral/fiscal.
- **Corrección:** Indemnidad = proceso legal + (opcional) retención de *distribuciones futuras* (más cerca de Antigravity), no reuso del fondo de oferta. No prometer colateral on-chain como solución a solidaridad.

### 9. Devin #15 — “faltan LOIs / entrevistas” como vacío del dossier de hackathon
- **Objeción:** Deseable para un pitch seed, **exagerado como gap del documento de 30h**. El vacío real de adopción ya está cubierto por incentivo del líder (Antigravity #17) e incentivo de la minera (Devin #16 / Cursor #14). Exigir LOIs diluye el foco.
- **Corrección:** Si hay tiempo, una cita informal de cámara/proveedor. No entra al Top consolidado.

### 10. Devin #4 — severidad solo MEDIA para el modelo de confianza “1 clic sin espiar”
- **Objeción:** Subpriorizado. Es la tensión central del producto KYB: o hay verificador confiable (y entonces el “sin espiar” es fe en el attester), o hay revelación selectiva de docs. Sin esto, attestation + hash son teatro.
- **Corrección:** Subir a **alta/media-alta** y cerrar con el modelo de 3 niveles que Antigravity #12 esboza (metadatos / auditor / sobre minera), no solo “aclarar en texto”.

### 11. Antigravity #9 — severidad implícita como vacío grave de inteligencia competitiva
- **Objeción:** El fenómeno es real en mainnet con datos en claro; **exagera gravedad relativa** frente a “el dinero nunca entra” o “la garantía no es garantía”. En Devnet/demo el leak es irrelevante; en producción hay mitigaciones (commitments, wallets efímeras) sin rediseñar todo el producto.
- **Corrección:** Catalogar como **media** (producción, licitaciones competitivas). Mitigar con `company_commitment` + revelación vía QR al sobre; no desplazar a pago/KYB/garantía del Top.

---

## B. Posición en los puntos en disputa

### 1. ¿`local_share_bps >= 3000` on-chain leyendo attestations aporta algo real o es tautológico?
**Es mayormente tautológico respecto de la verdad del Decreto 290/24, y parcialmente útil como integridad de protocolo.**  
Si el emisor de `is_local_jujuy` es la plataforma (o self-attest), sumar flags on-chain **no audita el Registro Provincial**: solo impide que el frontend invente un 30% distinto del que la plataforma ya “certificó”. Ese anti-fraude de UI/parametros sí vale la pena en un programa serio.  
Ante jurado hay que decir exactamente eso: *consistencia criptográfica sobre un root of trust centralizado*, no *cumplimiento regulatorio on-chain*. El salto de verdad real exige attester externo (cámara / autoridad) o API del registro — fuera del MVP.

### 2. ¿CVU/CBU + PSAV ARS→USDC→vault resuelve la retención del líder? ¿Es viable con UTE+CUIT+BCRA/CNV?
**Resuelve la retención solo bajo un diseño muy específico; no es “viable listo” con UTE fiscal argentina.**  
Sí ayuda *si* el CVU es del partner PSAV/plataforma, el sweep a vault es automático y el representante **no** tiene poder de giro discrecional. Si el CVU está a nombre de la UTE/representante, el líder sigue pudiendo no convertir o desviar.  
Además: la minera paga contra factura de UTE con CUIT; hay retenciones; el neto bancario ≠ bruto; PSAV implica CNV/UIF; BCRA complica cripto en sociedades. Por eso **no** cierro el vacío con esta arquitectura: es hipótesis de partnership post-inscripción, no feature del hackathon. Demo = mock; pitch = “partner PSAV + liquidación neta”, sin vender cumplimiento.

### 3. ¿Recortar MVP/pitch a pre-adjudicación y dejar el split como roadmap?
**Sí al reframing del pitch; no a borrar el split de la demo.**  
El producto defendible en 30h es: Pasaporte KYB + sala/IA + firma/escrow de aportes entre socios + QR. El split es el gancho DeFi y el cierre emocional del guion, pero hoy cuelga del supuesto más débil (pago minera en USDC + fiscalidad).  
Posición: mantener `distribute_payment` en demo como **settlement simulado** (wallet “Minera Devnet”), etiquetado en UI/pitch; ingresos take-rate y “cobro sin intermediarios en producción” pasan a roadmap. Cursor #4/#10 y Devin Top #3 alinean; Antigravity al insistir en on-ramp+bolsillo fiscal como blindaje de demo empuja al equipo a sobre-construir narrativa.

### 4. ¿Escrow USDC puede ser Garantía de Oferta ante la minera?
**No. Hay que separar Garantía de Oferta de Fondo Común.**  
Devin #6 y Antigravity #5 tienen razón; en R1 Cursor lo subpesé al mezclarlos bajo “pago/vault”. La garantía de mantenimiento de oferta es a favor de la **minera** (póliza/aval/depósito ejecutable si la UTE se baja). Un vault todo-o-nada con refund a las PyMEs es lo opuesto de una garantía ejecutable por la minera; además post-`SEALED` el doc no define release/forfeit.  
Acción: Fondo Común / coordinación de aportes = escrow Solana; Garantía de Oferta = póliza tradicional (o, a futuro, diseño explícito de beneficiario minera). El QR prueba solvencia/coordinación entre socios, no sustituye la póliza del pliego.

### 5. Yield DeFi sobre cauciones: ¿eliminar, mockear o mantener?
**Mockear con label o eliminar del pitch de ingresos; no mantener como pilar.**  
Razones: riesgo de principal sobre algo que debería ser garantía; contradicción con MVP (4 ixs sin yield); posible ángulo regulatorio; “seguro” es marketing vacío.  
Si el track DeFi exige menciones: una línea “opt-in futuro / simulado en UI”. Sacarlo del modelo de negocios (20% del yield) hasta tener diseño de custody + protocolo. Acuerdo amplio Cursor #6 / Devin #7; rechazo al RWA-name-dropping de Antigravity #10.

### 6. ¿“Filtración de inteligencia competitiva on-chain” (Antigravity #9) es vacío real y grave?
**Real; grave en producción competitiva; no grave como bloqueante de demo.**  
Publicar wallets ligadas a PyMEs + monto de caución (proxy del 1–5% de la oferta) **sí** filtra estrategia antes de la apertura de sobres. Mitigaciones (commitment de CUIT, wallets efímeras, revelación vía QR del sobre) son coherentes.  
Pero frente a “no hay camino de dinero”, “garantía mal modelada” y “quién atesta”, es **segundo orden**. Severidad justa: media (alta solo si alguien pretende mainnet en licitaciones reales sin commitments). No merece Top 5 pre-demo.

---

## C. Vacíos que nadie detectó (o apenas rozó)

1. **Freeze / blacklist de USDC (Circle) sobre fondos de PyMEs argentinas**  
   Nadie trató el riesgo de que el mint USDC congele cuentas del vault o ATAs de socios por compliance. Custodia “neutral” en un stablecoin centralizado no es neutral ante sanctions/AML. Cierre: mencionar counterparty risk de USDC; plan B (PYUSD/otro) o aceptación explícita en disclaimer.

2. **Quién llama `distribute_payment` y qué prueba el “certificado de obra”**  
   Se habla del split y del crank de refund, pero no del **oracle de derecho a cobrar**: ¿permissionless sobre cualquier depósito? ¿solo el representante? ¿quién evita double-pay o un depósito fake? Sin hito/remito verificado, el split es un transfer splitter, no liquidación de obra. Cierre: `distribute_payment` solo mueve saldo ya depositado; la autorización del monto es off-chain (ERP) en MVP; documentar que no hay oracle de avance de obra.

3. **Rol on-chain del Representante (Art. 1465 CCyCN)**  
   El doc y los tres R1 centran socios/firmas/%, pero la UTE tiene representante frente a terceros. ¿Quién sube el QR al sobre, habla con la minera, inicia claims? Sin `representative` pubkey + permisos, el modelo legal no mapea al programa. Cierre: campo `representative` en PDA Consortium + scope de authority.

4. **Conflicto de interés: la plataforma como attester + cobrador del fee de constitución**  
   Si la misma entidad firma el “pasaporte verde” y cobra USD 250–500 por UTE sellada, tiene incentivo a aprobar legajos dudosos para cerrar fee. Nadie lo nombró como riesgo de gobernanza/confianza. Cierre: separar roles (o dual control), publicar criterios de rechazo, o attester externo en roadmap; en demo: badge “attested by hackathon issuer — no independent audit”.

5. **Umbral de firmas ambiguo (M-de-N vs N-de-N)**  
   El doc dice “Firma M-de-M” / multiparte y “si falta 1”. No define si siempre es unanimidad, si hay socio opcional, ni quorum para adendas futuras. Impacta UX y código (`sign_and_fund_vault`). Cierre: fijar N-de-N para sellado de oferta en MVP; M-de-N solo en fase adendas.

---

## D. Top 10 consolidado

| # | Vacío | Por qué | Acción concreta |
|---|--------|---------|-----------------|
| 1 | **Camino del pago de la minera (ARS/USD → vault)** (Cursor #2, Anti #2, Devin #1) | Sin esto, el split estrella y el take-rate son ficción. | Demo con wallet Minera mock; slide “producción = PSAV partner + neto”; no vender on-ramp como hecho. |
| 2 | **Garantía de Oferta ≠ Fondo Común / escrow** (Anti #5, Devin #6; subpesado en Cursor R1) | El vault con refund no es garantía ejecutable por la minera; post-SEALED sin release/forfeit. | Separar en pitch y máquina de estados; QR ≠ póliza; documentar `release`/`forfeit` o sacar “garantía de oferta” del vault. |
| 3 | **Emisor, vigencia y revocación de attestations** (Cursor #1, Anti #1/#7, Devin #3) | Sin attester, “cero fantasmas” es self-report. | `AttesterAuthority` + `expires_at`/`revoked`; badge self vs verified; revoke en diseño aunque mock. |
| 4 | **Fiscalidad UTE (CUIT, retenciones, split bruto)** (Cursor #4, Anti #3, Devin #2) | Split 45/35/20 del bruto es contingencia ARCA/Rentas. | Declarar MVP pre-adjudicación; liquidación neta off-chain; no `TaxVault` como teatro de compliance. |
| 5 | **Firma wallet ≠ Ley 25.506 / inscripción Art. 1466** (Cursor #3, Anti #4, Devin #5) | Defensa IGJ del doc es débil ante jurado legal. | Capas: mandato on-chain vs PDF con firma digital/certificación; slide “qué es vinculante”. |
| 6 | **Alcance MVP 30h + matriz mock/real** (Cursor #10/#20, Devin #20, Anti #6/#16) | Stack completo sin mocks explícitos = demo frágil u overpromise. | Tabla mock vs real; multi-signer simulator; Firecrawl fallback; cortar yield/ElevenLabs si aprieta. |
| 7 | **USDC / PSAV / BCRA / UIF** (Cursor #5, Anti #14, Devin #10) | Rampas y AA sin partner licenciado = riesgo regulatorio. | “No custodial + partner PSAV TBD”; USDC = escrow entre socios, no cobro minera en prod. |
| 8 | **Yield DeFi sobre caución** (Cursor #6, Anti #10, Devin #7) | Riesgo de principal + ausente del MVP + ingreso inventado. | Sacar del modelo de ingresos; mock label o silencio en demo. |
| 9 | **Solidaridad / indemnidad overclaim** (Cursor #8, Anti #11, Devin #12) | El pliego sigue siendo solidario; vender “resolvemos solidaridad” miente. | Reformular: KYB+escrow reducen riesgo de asociarse; solidaridad externa intacta. |
| 10 | **Modelo de cuentas + ciclo de capital (PDAs, refund crank, post-SEALED)** (Cursor #7/#17, Anti #15/#18, Devin #8/#18) | Sin PDAs/estados, no hay custody story ni salida de fondos. | Diagrama PDA/ATA; `deadline` + refund permissionless; estados OPEN→SEALED→AWARDED/LOST→RELEASED. |

**Menciones conscientes fuera del Top 10:** filtración competitiva (Anti #9) = media; IA liability (todos) = slide disclaimer + plantilla; cifrado/claves (Cursor #11, Anti #12) = disclaimer hackathon; incentivo socio líder (Anti #17) = narrativa GTM; freeze USDC y rol del representante (§C) = backlog post-ronda.

---

*Fin ronda 2 — Cursor. Archivo: `/tmp/hacka-debate/r2-cursor.md`*
