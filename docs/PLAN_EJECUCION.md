# Plan de ejecución — decisiones tomadas

> **TL;DR: La idea va. Dejamos de dar vueltas y codeamos.** Lo legal no nos frena en una hackathon. Se resuelve en producción y lo respondemos en la ronda de preguntas. Lo que sí nos puede hacer perder es llegar con la demo rota.

## La idea en un párrafo

**Consorcios Mineros B2B sobre Solana** es una plataforma para que PyMEs proveedoras del litio en Jujuy armen una UTE en días y no en semanas, sin tener que confiar a ciegas en sus socios. Cada PyME carga su legajo (CUIT, constancia de ARCA, ART, inscripción en el Registro de Proveedores del Dec. 290/24). Los documentos quedan cifrados en Supabase, y la plataforma, como única emisora autorizada, registra en Solana una attestation con el hash del legajo, la fecha de vencimiento y si es proveedor local jujeño, así nadie se certifica a sí mismo. En la Sala de Armado, un agente de IA lee el pliego, verifica que el grupo cumpla los requisitos y el ≥30% local, y redacta un borrador del contrato de UTE (Art. 1464). Al crear el consorcio on-chain se guarda el hash del contrato, las wallets de los socios y sus porcentajes, y el programa rechaza el consorcio si la participación local es menor al 30%. Después cada socio firma y deposita su parte del Fondo Común Operativo en USDC en un vault con regla todo-o-nada: si al vencer el plazo falta una firma o un depósito, cada uno recupera el 100% de lo que puso. Si se completa, la UTE queda sellada y se emite un certificado QR verificable para la minera. Mientras los fondos están inmovilizados generan un rendimiento (simulado en la demo). Una vez adjudicada la obra, la minera paga cada certificado directo en USDC al vault y el programa lo distribuye en cascada, en un solo paso: primero los gastos comunes aprobados (subcontratistas, impuestos), después la reserva del fondo común, y el resto a cada PyME según su porcentaje. Así se termina el problema del socio líder que retiene los cobros.

## Decisiones

| Tema | Decisión |
|---|---|
| Pago de la minera | Paga **directo on-chain en USDC** al vault. En la demo lo simulamos. |
| Reparto de cobros | **En cascada:** 1) gastos comunes aprobados, 2) reserva del Fondo Común, 3) el resto por bps. No se reparte el bruto. |
| Attestations / KYB | **Propias en nuestro programa.** Solo la wallet de la plataforma puede ejecutar `attest_company`. La PyME no se autocertifica. **SAS queda afuera** (si preguntan: "a futuro migramos a Solana Attestation Service"). |
| Regla del 30% local | **Va.** `create_consortium` suma los bps de los socios locales y exige `>= 3000`; si no, falla con `LocalShareTooLow`. |
| Qué custodia el vault | El **Fondo Común Operativo**. La garantía de oferta solo "si el pliego lo admite" (hoy se suele hacer con un seguro de caución). |
| Rendimiento (yield) | **Va, simulado** en devnet. En producción, protocolo auditado (ej. Kamino). |
| Privacidad on-chain | **No la resolvemos ahora.** Si preguntan: wallet nueva por consorcio y publicar recién al presentar la oferta. |

## Prioridades (en este orden)

1. **Programa Anchor** (`consortium_builder`) en devnet:
   - `attest_company`: solo la plataforma. Guarda el hash del legajo, el vencimiento y `is_local_jujuy`.
   - `create_consortium`: guarda el hash del contrato, los socios, los bps y el monto requerido. Valida el ≥30% local.
   - `sign_and_fund`: cada socio firma y deposita. Con el último, queda `SEALED`.
   - `refund_if_expired`: si venció el plazo sin completarse, devuelve el 100% a cada socio.
   - `add_expense`: registra un gasto común aprobado.
   - `distribute_payment`: hace la cascada (gastos → reserva → bps). La puede ejecutar cualquiera.
2. **Front** (Next.js + Wallet Adapter + Supabase): directorio de PyMEs, sala de armado, panel de firma y depósito, página QR pública.
3. **Si sobra tiempo:** agente IA (pliego → borrador del contrato), yield simulado, ElevenLabs.

**En la demo tienen que lucirse dos cosas:** un socio que no firma y la plata vuelve sola (refund), y un pago de la minera que se reparte en cascada en 1 segundo.

## Respuestas para las preguntas del jurado

- **Facturación/impuestos:** la factura se sigue emitiendo por ARCA. Guardamos su hash on-chain. Los impuestos entran como gasto común en la cascada.
- **Cripto en Argentina:** la conversión ARS↔USDC la hace un PSAV registrado en CNV (partner).
- **Validez legal:** la UTE se puede hacer por instrumento privado (Art. 1463 CCyCN) y se inscribe en el Registro Público (Art. 1466). Mientras se tramita, la plataforma ejecuta lo acordado. Hablamos de "prueba de existencia e integridad", no de "fecha cierta".
- **Agente IA:** genera un borrador con checklist del Art. 1464, revisado por un abogado. No es el contrato final.
- **Firma:** firmar con la wallet es firma electrónica, no firma digital (Ley 25.506).

## Pendientes a verificar

- [ ] Confirmar en el texto del Dec. 290/24 el 30% de UTE y el 70% de contratación local.
- [ ] Cambiar "AFIP" por **"ARCA"** en el PDF y en la UI.
