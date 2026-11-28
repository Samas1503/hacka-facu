# Debate de vacíos — Ronda 1 (Cursor)

Fuente: `README.md`, `docs/PROPUESTA_HACKATHON_CONSORCIOS_MINEROS_SOLANA.pdf` (texto en `/tmp/hacka-debate/propuesta.txt`). Solo lectura del repo. Priorizado por severidad (alta → media → baja). Máx. 25 ítems.

---

## 1. Quién atesta el KYB y cómo se revoca/vence

- **Dimensión:** Técnica / Solana / Anchor
- **Evidencia:** §03 paso 1 (L111–118): “Attestation firmada con hashes SHA-256 y fechas de vigencia”; instrucción `attest_company` (L221–222). No define firmante (self-attest vs. emisor vs. plataforma), PDA, ni instrucción de revoke/update.
- **Por qué importa:** Sin emisor confiable, un “pasaporte verde” es autoafirmación. Ante jurado: “¿quién garantiza que el libre deuda AFIP es real?”. En producción: attestation vencida o falsa sigue siendo válida on-chain.
- **Severidad:** alta
- **Cierre:** Definir emisor (plataforma / notario / API AFIP mock), PDA `["attestation", cuit]`, campos `issuer`, `expires_at`, `revoked`, e instrucciones `revoke_attestation` / `refresh_attestation`. En demo: mock issuer firmado por keypair del equipo + badge “self-reported vs verified”.

## 2. Cómo entra el pago de la minera al vault (ARS/USD bancario → USDC)

- **Dimensión:** Técnica + Producto
- **Evidencia:** L127–130 y demo L245–248 asumen “pago en USDC que entra al Vault”; FODA Objeción 2 (L175–176) promete “rampas ARS ↔ USDC” pero no hay flujo ni actor que deposite.
- **Por qué importa:** Las operadoras pagan por transferencia bancaria / cheque / factura en ARS o USD. Si el split solo funciona con USDC on-chain, el caso de uso estrella no existe sin on-ramp de la minera o del representante.
- **Severidad:** alta
- **Cierre:** Diagrama explícito: (A) minera paga USDC a vault (improbable hoy), (B) socio representante convierte y deposita con proof off-chain, (C) demo mockea `distribute_payment` con wallet “Minera Devnet”. Declarar (C) en el pitch y dejar (B) como roadmap Q1.

## 3. Firma con wallet ≠ firma digital Ley 25.506 / instrumento privado oponible

- **Dimensión:** Legal / regulatoria
- **Evidencia:** L122–126 “Firma Multiparte”; defensa IGJ (L180–185) cita Art. 1463/1446 y “fecha cierta” por SHA-256. Ausente: Ley 25.506, certificado de firma digital, oponibilidad frente a terceros/IGJ.
- **Por qué importa:** Un `ed25519` de Solana no es firma digital certificada en Argentina. El jurado legal/product preguntará si el PDF “firmado” sirve para inscribir la UTE o solo es acuerdo interno.
- **Severidad:** alta
- **Cierre:** Separar capas: (1) mandato financiero on-chain (escrow/split), (2) contrato PDF con firma electrónica simple + hash anclado, (3) camino a firma digital / escribano para inscripción. Una slide “qué es vinculante hoy vs. qué no”.

## 4. UTE sin CUIT / inscripción: ¿quién factura, retiene e ingresa a AFIP/ARCA?

- **Dimensión:** Legal / regulatoria
- **Evidencia:** Mapa de alcance UTE 100% (L139–141); defensa “mientras corre la inscripción registral” (L183–185). Ausente: CUIT de UTE, representante fiscal, facturación, retenciones IVA/Ganancias/IIBB, responsabilidad solidaria tributaria.
- **Por qué importa:** Sin vehículo fiscal, el pago de la minera no puede “entrar al vault” legalmente; el split USDC no reemplaza comprobantes. Riesgo de demo que ignora el cuello de botella real post-adjudicación.
- **Severidad:** alta
- **Cierre:** Aclarar que el MVP cubre fase pre-adjudicación (caución + oferta); post-adjudicación requiere UTE inscripta + facturación off-chain. Mostrar checklist AFIP como fuera de alcance 30h.

## 5. USDC, BCRA / UIF / CNV: régimen cambiario y compliance cripto

- **Dimensión:** Legal / regulatoria
- **Evidencia:** Modelo de negocios “Ingresos Reales en USDC” (L194–214); caución y cobros en USDC en todo el doc. Ausente: PSP, proveedor VASPs, KYC/AML UIF, restricciones BCRA a tenencia/pago en cripto para PyMEs argentinas.
- **Por qué importa:** Un jurado local o sponsor enterprise preguntará si operar cauciones y cobros en USDC es lícito para sociedades argentinas. Sin respuesta, el DeFi track se ve naïf.
- **Severidad:** alta
- **Cierre:** Posicionar USDC como medio de escrow interno entre socios (acuerdo privado) + disclaimer regulatorio; nombrar partner on/off-ramp con licencia (o “TBD post-hackathon”). No vender “cobro de la minera en USDC” como listo para producción.

## 6. Yield DeFi sobre caución: protocolo, custodia, riesgo de principal y autoridad

- **Dimensión:** Técnica / DeFi
- **Evidencia:** L131 “Yield DeFi seguro”; negocio L209–214 “20% del Yield… ~5%–8% APY… protocolos auditados”. MVP (L219–233) **no** incluye deposit/stake/yield. Ausente: protocolo, quién firma el CPI, slashing/IL, quién puede retirar.
- **Por qué importa:** “Seguro” sin diseño es bandera roja. Si el yield puede perder principal, la caución de oferta deja de ser garantía. Contradicción MVP vs. pitch DeFi.
- **Severidad:** alta
- **Cierre:** Sacar yield del camino crítico de la demo o mockear APY en UI con label “simulado”. Roadmap: vault → Kamino/Marinade con `authority = PDA consortium` y policy “solo yield, principal intacto” (si aplica) + kill-switch.

## 7. Modelo de cuentas Anchor ausente (PDAs, seeds, authority, upgradeability)

- **Dimensión:** Técnica / Solana / Anchor
- **Evidencia:** Lista de 4 instrucciones (L221–236). Ausente: seeds de PDA, quién es `update_authority` del program, si es upgradeable, roles (admin plataforma vs. socios), account discriminators, token accounts ATA del vault.
- **Por qué importa:** Sin esto, no hay arquitectura auditable; un jurado técnico no puede evaluar custody risk ni rug de upgrade.
- **Severidad:** alta
- **Cierre:** Media página: `Consortium` PDA `["consortium", id]`, `Vault` token account owned by PDA, `ConsortiumAuthority` bump signer, program upgradeable solo en Devnet / freeze authority plan para mainnet, admin multisig para fees.

## 8. Solidaridad: la indemnidad cruzada no elimina la solidaridad ante la minera

- **Dimensión:** Legal
- **Evidencia:** Diagnóstico L52–55 (miedo a solidaridad); agente IA redacta “cláusulas de indemnidad cruzada ante solidaridad” (L114–115). No explica límites: la minera sigue cobrando a cualquier socio; la indemnidad es solo inter-partes y requiere solvencia del incumplidor.
- **Por qué importa:** Vender “resolvemos la trampa de solidaridad” es overclaim. El producto mitiga asimetría de cobros e información KYB, no la solidaridad del pliego.
- **Severidad:** alta
- **Cierre:** Reformular value prop: “reducimos riesgo de asociarse (KYB + escrow + split), no anulamos la solidaridad legal”. En contrato IA: cláusula de contribución + procedimiento de claim, no “protección mágica”.

## 9. Responsabilidad del agente IA por el contrato UTE

- **Dimensión:** Legal + Producto
- **Evidencia:** L109–117 y demo L229–234: IA “redacta en segundos el Contrato Constitutivo”. Ausente: disclaimer, revisión humana obligatoria, liability, alucinaciones de cláusulas, jurisdiction.
- **Por qué importa:** Un error en % de participación, objeto o representante puede generar litigio. Track Agentic sin governance del output es frágil ante jurado.
- **Severidad:** alta
- **Cierre:** Flujo “IA redacta → humano edita checklist Art. 1464 → hash solo del PDF aprobado”. Disclaimer en UI + log de prompt/version. Demo: mostrar diff editable antes de firmar.

## 10. Alcance MVP 30h vs. superficie real (todo mockeado sin decirlo)

- **Dimensión:** MVP / demo
- **Evidencia:** L164–167 “100% construible… 30h… redondo”; stack L238–244: Anchor + Next.js + Wallet Adapter + Supabase + IA + Firecrawl + ElevenLabs + QR. Ausente: tabla mock vs. real.
- **Por qué importa:** Integrar 4 instrucciones + KYB cifrado + agente + voz + QR en 30h es irreal sin mocks agresivos. Riesgo de demo a medias o vapourware técnico.
- **Severidad:** alta
- **Cierre:** Matriz explícita: on-chain real (4 ixs Devnet), IA (Claude/GPT con pliego hardcodeado), Firecrawl/ElevenLabs opcionales, AFIP/ART = fixtures, yield = off. Cortar ElevenLabs si aprieta el tiempo.

## 11. Cifrado en Supabase y gestión de claves (quién descifra)

- **Dimensión:** Seguridad y privacidad
- **Evidencia:** L117–118 / L191–193: “PDFs cifrados en privado (Supabase)” / “documentos cifrados off-chain”. Ausente: cifrado client-side vs. at-rest de Supabase, KMS, rotación, acceso de la plataforma al plaintext.
- **Por qué importa:** Si la plataforma tiene la key, el claim “nadie ve secretos comerciales” es falso respecto del operador. Filtración = balances/clientes expuestos.
- **Severidad:** alta
- **Cierre:** Decidir: (A) ciphertext client-side con key por empresa (plataforma solo ve hash), o (B) RLS + storage encryption y admitir trust en operador. Para hackathon: (B) con disclaimer; slide de roadmap a (A).

## 12. Hash SHA-256 de documentos predecibles / sin firma del emisor

- **Dimensión:** Seguridad
- **Evidencia:** Attestations = hashes SHA-256 (L117–118, L221–222). Ausente: salting, canonicalización PDF, firma del emisor del documento, commitment binding a CUIT.
- **Por qué importa:** Hash de un PDF público o de plantilla conocida no prueba legitimidad; colisiones de contenido o re-upload de doc ajeno. Verificación “1 clic” puede ser teatro.
- **Severidad:** media
- **Cierre:** `hash = SHA256(cuit || doc_type || issued_at || sha256(file))` + firma `issuer` ed25519. Preferir hash del contenido normalizado. UI: mostrar emisor y tipo doc, no solo “verde”.

## 13. On/off-ramp y onboarding wallet: prometido en FODA, ausente en MVP

- **Dimensión:** Producto / negocio
- **Evidencia:** Objeción 2 (L171–176): abstracción de cuentas + rampas locales. MVP (L217–248): Wallet Adapter clásico, depósitos USDC. Ausente: passkeys, email login, partner ramp.
- **Por qué importa:** La objeción más fuerte del usuario objetivo queda “defendida” en papel y no construida; jurado de producto lo nota en la demo.
- **Severidad:** media
- **Cierre:** Demo con 3 wallets prefundeadas + guion “en producción: embedded wallet X + ramp Y”. No afirmar passkeys en vivo si no hay.

## 14. Go-to-market: cómo convencer a la minera y a la primera UTE

- **Dimensión:** Producto / negocio
- **Evidencia:** Beneficio a operadora (L187–193, certificado QR L124–126). Ausente: canal de venta, piloto con minera/cámara, incentivo para que el pliego acepte el QR, cold-start del directorio.
- **Por qué importa:** Sin demanda de la minera por el QR, el “pasaporte” no desbloquea licitaciones; solo queda herramienta entre PyMEs.
- **Severidad:** media
- **Cierre:** 3 bullets GTM: (1) cámara de proveedores Jujuy, (2) piloto con 1 operadora que acepte anexo QR, (3) land-and-expand desde gestorías que ya arman UTEs.

## 15. Modelo de ingresos vs. dependencia de flujo de cobros on-chain

- **Dimensión:** Producto / negocio
- **Evidencia:** Take-rate 0.5–1% sobre `distribute_payment` (L199–204); fee constitución $250–500 (L199–205). Si la minera no paga on-chain (§2), el take-rate es $0.
- **Por qué importa:** El unit economics recurrentes cuelgan del supuesto más débil. Competencia bancaria/fideicomiso no necesita que la minera use cripto.
- **Severidad:** media
- **Cierre:** Priorizar fee de constitución + SaaS pasaporte como ingresos primarios; take-rate como upside si hay settlement on-chain. Sensibilizar números con % de cobros off-chain.

## 16. Oráculos / fuentes de verdad para cupo local y vencimientos

- **Dimensión:** Técnica
- **Evidencia:** `local_share_bps >= 3000` on-chain (L225–226); flag `is_local_jujuy` en attestation (L221–222). Ausente: oracle o registro oficial on-chain del Decreto 290/24; solo flag booleano.
- **Por qué importa:** La “regla en contrato” es tautológica: confía en quien seteó el flag. No audita el Registro Provincial real.
- **Severidad:** media
- **Cierre:** Documentar que el ≥30% es validación sobre attestations self/platform-asserted; roadmap: API/registro oficial → attestation firmada por autoridad. En demo: dataset de 3 PyMEs con flags conocidos.

## 17. `refund_if_expired` / todo-o-nada: quién dispara el clock y race conditions

- **Dimensión:** Técnica
- **Evidencia:** L128–129, L230–231: refund si falta firma al vencer. Ausente: `Clock` sysvar, permissionless crank, partial funds lock, cancelación voluntaria, qué pasa si 2 de 3 fondearon.
- **Por qué importa:** Sin crank permissionless, fondos quedan trabados. Edge cases son exactamente el miedo del Fondo Común (diagnóstico L57–60).
- **Severidad:** media
- **Cierre:** Especificar `deadline: i64`, `refund_if_expired` callable por cualquiera, estado `Partial` → todos retiran su depósito, eventos para indexador.

## 18. Datos personales y legajos (Ley 25.326) en directorio B2B

- **Dimensión:** Seguridad y privacidad
- **Evidencia:** Carga de CUIT, libre deuda, ART, ISO, flota (L111–112); directorio de PyMEs (L240). Ausente: base legal, consentimiento, minimización, derechos ARCO, DPA con Supabase (región).
- **Por qué importa:** Legajos laborales/fiscales son datos sensibles/personales de socios y empleados. Multas y desconfianza enterprise.
- **Severidad:** media
- **Cierre:** Política breve + consentimiento al subir; store solo metadatos necesarios en claro; docs cifrados; hosting región declarada. Fuera de demo: banner “datos sintéticos”.

## 19. Competencia Squads / multisig y fideicomisos: matriz incompleta

- **Dimensión:** Producto
- **Evidencia:** Tabla L70–88 marca Squads como “Manual (votos)” en escrow/split. No compara costo real, time-to-open de cuenta escrow bancaria en Jujuy, ni tools legales locales.
- **Por qué importa:** Jurado DeFi puede decir “monté esto en Squads + memo en 1h”. Diferenciador real es KYB+IA+cupo local+UX sectorial, no el vault en sí.
- **Severidad:** media
- **Cierre:** Una fila honesta: “Squads = infra genérica; nosotros = workflow vertical UTE + compliance docs + regla 30%”. No sobre-vender el vault como inimitable.

## 20. Dependencias de sponsors sin plan B (Firecrawl, ElevenLabs, Supabase, Solana)

- **Dimensión:** MVP / demo
- **Evidencia:** L11–12 sponsors; IA vía Firecrawl (L110); voz ElevenLabs (L116–117); Supabase storage.
- **Por qué importa:** Rate limits, keys o demos offline rompen el guion de 2 min.
- **Severidad:** media
- **Cierre:** Pliego PDF local si Firecrawl falla; audio pre-renderizado si ElevenLabs falla; Supabase seed SQL; Devnet USDC mint propio documentado en README de demo.

## 21. Adendas, remitos y “sellado” post-constitución sin modelo de estado

- **Dimensión:** Técnica + Producto
- **Evidencia:** Paso 4 header L96 “Adendas y Remitos Sellados”; cuerpo L122–130 solo split + QR. Instrucciones MVP no incluyen adendas.
- **Por qué importa:** Inconsistencia alcance: el header promete ciclo de obra; el diseño solo cubre constitución + payment split.
- **Severidad:** media
- **Cierre:** Marcar adendas/remitos como fase 2. QR = prueba de UTE sellada + caución, no de ejecución de obra.

## 22. Autoridad de upgrade / admin de fees y take-rate on-chain

- **Dimensión:** Técnica / Seguridad
- **Evidencia:** Take-rate automático en `distribute_payment` (L199–204). Ausente: cuenta fee, quién cambia el %, pausabilidad.
- **Por qué importa:** Sin multisig/timelock, el deployer puede drenar o subir fees. Trust assumption oculta.
- **Severidad:** media
- **Cierre:** `Config` PDA con `fee_bps` + `fee_treasury`; en demo hardcode 50 bps; documentar upgrade authority del team keypair Devnet.

## 23. Números de mercado sin fuente (USD 150k–2M, 6+15+40 proyectos)

- **Dimensión:** Producto / negocio
- **Evidencia:** L28–31 “6+15+40”; L196 “USD 150.000 a USD 2.000.000+”. Sin cita.
- **Por qué importa:** Jurado local conoce el mercado; cifra inventada destruye credibilidad del resto del dossier.
- **Severidad:** baja
- **Cierre:** Citar informe (Secretaría de Minería / CAEM / pliego ejemplo) o bajar a “orden de magnitud, ej. pliego X”.

## 24. Consorcio de Cooperación / ACE al 90–95% “IDEAL” sin diseño

- **Dimensión:** Legal + Producto
- **Evidencia:** L143–149 marcados casi ideales; MVP e instrucciones solo modelan UTE puntual con caución y ≥30%.
- **Por qué importa:** Overclaim de cobertura jurídica diluye el “alcance limpio” que el FODA celebra (L164–167).
- **Severidad:** baja
- **Cierre:** Dejar UTE licitación como único 100%; Cooperación/ACE como “mismo motor, distinto template legal — no en demo”.

## 25. Abstracción de wallet / custodial vs. non-custodial y recuperación

- **Dimensión:** Seguridad + Producto
- **Evidencia:** L173–176 login correo/passkeys. Ausente: custodial (quién tiene keys), social recovery, pérdida de passkey, separación de fondos de caución.
- **Por qué importa:** PyME que pierde acceso pierde caución bloqueada; custodial implica licencia/VASPs (§5).
- **Severidad:** baja
- **Cierre:** Elegir stack (p.ej. embedded non-custodial) y escribir threat model de 5 líneas; fuera de MVP.

---

## Top 5 para arreglar antes de la demo

1. **Matriz mock vs. real + recorte MVP** (§10, §20): qué corre en Devnet de verdad y qué es fixture (AFIP, yield, ramp, ElevenLabs). Evita overpromise en vivo.
2. **Emisor/revocación de attestations** (§1, §16): aunque sea “Platform Mock Issuer”, que el jurado vea quién firma el verde y que puede vencerse.
3. **Historia honesta del pago de la minera** (§2, §15): demo con wallet Minera simulada + slide “producción = ramp/representante”; no fingir que Exar paga USDC mañana.
4. **Disclaimers legales en una slide** (§3, §4, §5, §8, §9): wallet ≠ firma digital 25.506; solidaridad intacta ante la minera; IA con revisión humana; USDC = escrow entre socios, no compliance BCRA resuelto.
5. **Diagrama de cuentas Anchor** (§7, §17, §22): PDAs, vault ATA, deadline/refund permissionless, fee account — una figura basta para el track técnico/DeFi.

---

*Fin ronda 1 — análisis independiente Cursor. Archivo: `/tmp/hacka-debate/r1-cursor.md`*
