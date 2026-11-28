# R2 - Devin

## A. Desacuerdos
- **antigravity Top5 #5**: "el PDF de la IA es compatible con Firma Digital 25.506" no cierra el vacío. Que un PDF *pueda* firmarse digitalmente no dice nada si el flujo no incluye un certificador licenciado. Hay que mostrar el flujo real: firma digital/certificación por fuera y hash del PDF ya firmado anclado on-chain.
- **antigravity #22**: validar QR oficiales de AFIP/SRT con Firecrawl suena bien pero es frágil (captchas, sin API pública estable). En 30h hay que presentarlo como roadmap, con verificación manual por la plataforma en el MVP.
- **antigravity #2**: el CVU vía PSAV se presenta como una solución ya resuelta. Ver B2.
- **cursor #4**: "el MVP cubre la pre-adjudicación" contradice el guion de demo (el cierre es el split). Está bien como recomendación, pero tiene que decir que cambia el pitch.
- **cursor #23 (baja)**: las cifras sin fuente deberían ser media. El jurado es local (Jujuy) y conoce el sector.

## B. Posiciones
1. **Tautológico pero útil**: aporta composabilidad y auditabilidad (cualquiera recalcula el 30% desde cuentas públicas), no veracidad. Vale la pena hacerlo porque es barato, pero el pitch no tiene que venderlo como "verificación del Decreto 290".
2. **Lo resuelve en parte**: saca el dinero del CBU del líder, pero el CVU tiene que ser de titularidad de la UTE (su CUIT) y un PSAV que convierta ARS->USDC para una persona jurídica en forma automática tiene fricción BCRA/UIF. Para la demo alcanza como diagrama; no hay que afirmar que existe un proveedor listo.
3. **Sí, en parte**: el núcleo construible y defendible es la pre-adjudicación. El split puede quedar en la demo como "simulación", con un aviso explícito.
4. **Hay que separar**: la Garantía de Oferta sigue siendo una póliza/aval a favor de la minera. El escrow cubre el Fondo Común y, como mucho, la contragarantía interna entre socios (quién paga la prima o responde si un socio se cae).
5. **Mockear o eliminar**: fuera del camino crítico; en todo caso, una línea de roadmap.
6. **Real pero menor**: montos y socios on-chain antes de la apertura revelan información; se mitiga con un hash/commitment de la composición, sin publicar en claro hasta la adjudicación. Severidad media.

## C. Vacíos que nadie detectó
- **Conflicto con el representante legal (Art. 1465)**: la ley exige un representante con poderes y el contrato on-chain le quita el control de los cobros. Hay que redactar el mandato del representante para que sea compatible con el split automático.
- **Moneda del contrato vs. moneda de la obra**: certificados en ARS ajustables y escrow en USDC generan riesgo cambiario y diferencias en el cálculo del % pactado.
