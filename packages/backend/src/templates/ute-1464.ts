import "server-only";

// Copia embebida de `ute-1464.md` (fuente legible para revisión legal).
// Se embebe como string para no depender de lecturas de fs en serverless
// (file tracing de Next). `contract-template.test.ts` verifica que ambos
// archivos estén sincronizados: si editás el .md, actualizá este string.
export const TEMPLATE_UTE_1464 = `# Contrato Constitutivo de Unión Transitoria "{{consortiumName}}"

> **AVISO:** borrador generado con asistencia de IA; requiere revisión legal antes de su firma o inscripción. La conformidad expresada con una wallet de Solana no constituye firma digital ni firma electrónica en los términos de la Ley 25.506 y no reemplaza la firma de los representantes legales de cada socio.

Entre las sociedades que se individualizan a continuación (en adelante, los "Socios"):

{{socios}}

se celebra el presente contrato de Unión Transitoria (en adelante, la "UT"), conforme a los artículos 1463 a 1469 del Código Civil y Comercial de la Nación (CCyCN), sujeto a las siguientes cláusulas.

## Primera. Denominación

La UT se denomina "{{consortiumName}} - Unión Transitoria", en cumplimiento del artículo 1464 inciso b del CCyCN. La UT no constituye una persona jurídica distinta de los Socios (artículo 1463 CCyCN).

## Segunda. Objeto

La UT se constituye para presentarse y, en su caso, ejecutar la licitación "{{tenderTitle}}" convocada por {{miningCompany}} (en adelante, la "Comitente"), con el siguiente objeto (artículo 1464 inciso a del CCyCN):

{{objeto}}

Los Socios no podrán realizar por cuenta de la UT actividades ajenas a este objeto.

## Tercera. Duración

La UT tendrá una duración de {{plazoMeses}} meses contados desde la adjudicación, o la menor que resulte de la terminación de la obra, servicio o suministro objeto del contrato con la Comitente, incluidos los plazos de garantía y recepción definitiva (artículo 1464 inciso c del CCyCN). La fecha límite de presentación de la oferta es {{deadline}}. Si la licitación no es adjudicada a la UT, el presente contrato quedará extinguido de pleno derecho.

## Cuarta. Domicilio especial

Los Socios constituyen domicilio especial a todos los efectos derivados del presente contrato, incluidos los respecto de terceros, en {{domicilioEspecial}} (artículo 1464 inciso d del CCyCN).

## Quinta. Fondo común operativo

Se constituye un fondo común operativo (artículo 1464 inciso f del CCyCN), integrado en USDC por los Socios en los siguientes montos:

{{fondoComun}}

Total del fondo común operativo: {{totalFondoUsdc}} USDC. Los aportes se depositan en la cuenta de custodia (escrow) on-chain de la UT descripta en la cláusula Décima. Ningún Socio podrá disponer individualmente de los fondos aportados.

## Sexta. Participación de los Socios

Los Socios participan en los resultados, gastos y obligaciones de la UT en las siguientes proporciones (artículo 1464 incisos g y h del CCyCN), expresadas en porcentaje y en puntos básicos (bps), cuya suma es 100 % (10.000 bps):

{{participaciones}}

## Séptima. Representante

Se designa representante de la UT a {{representativeName}} (artículo 1465 del CCyCN), con facultades para ejercer los derechos y contraer las obligaciones que hacen al desarrollo y ejecución del objeto, incluida la presentación de la oferta y la suscripción del contrato con la Comitente. La designación no es revocable sin causa salvo decisión unánime de los Socios; en caso de justa causa, la revocación podrá decidirse por mayoría absoluta de participaciones.

## Octava. Obligaciones de los Socios

Cada Socio se obliga, sin perjuicio de lo que establezca el pliego, a las siguientes prestaciones:

{{obligaciones}}

## Novena. Responsabilidad, indemnidad y contribución

1. Salvo disposición en contrario del presente contrato, no se presume la solidaridad de los Socios por los actos y operaciones que realicen en la UT, ni por las obligaciones contraídas frente a terceros (artículo 1467 del CCyCN).
2. Sin perjuicio de lo anterior, los Socios reconocen que el pliego de la Comitente puede exigir responsabilidad solidaria e ilimitada de todos los integrantes de la UT frente a la Comitente por la ejecución del contrato; en tal caso, los Socios asumen esa solidaridad exclusivamente frente a la Comitente y en los términos del pliego.
3. En las relaciones internas, cada Socio responde en proporción a su participación (cláusula Sexta), salvo que el daño u obligación sea imputable a la culpa o dolo de uno o más Socios, en cuyo caso será soportado íntegramente por el o los responsables.
4. El Socio que, por efecto de la solidaridad frente a la Comitente, pague más de lo que le corresponde según su participación tendrá derecho de contribución contra los demás Socios en proporción a sus participaciones, y el Socio responsable se obliga a mantener indemnes a los demás.
5. Política de garantía de mantenimiento de oferta: {{bidGuaranteePolicy}}

## Décima. Mandato financiero: escrow on-chain y reparto de cobros

1. Los Socios instruyen que el fondo común operativo y los cobros que la Comitente realice a la UT se administren mediante un programa de custodia (escrow) en la red Solana, cuya cuenta queda asociada a este contrato mediante el hash SHA-256 de su versión aprobada.
2. Los Socios otorgan mandato irrevocable para que cada cobro acreditado en el escrow se distribuya automáticamente entre las wallets de los Socios en las proporciones de la cláusula Sexta, previa deducción de los gastos comunes debidamente aprobados.
3. Las operaciones del escrow son públicas, verificables y no requieren intervención discrecional del representante. La modificación de las proporciones requiere una nueva versión de este contrato aprobada por todos los Socios.
4. Los Socios declaran conocer los riesgos tecnológicos del uso de redes blockchain y de stablecoins, y que el entorno de demostración opera en Solana Devnet sin valor económico real.

## Undécima. Exclusión, separación y disolución

1. Serán causales de exclusión de un Socio: (a) el incumplimiento grave de sus obligaciones, previa intimación fehaciente por quince (15) días; (b) la falta de integración de su aporte al fondo común operativo en el plazo convenido; (c) la pérdida de la habilitación, certificación o registro exigido por el pliego; (d) la revocación de su attestation de verificación (KYB).
2. La quiebra, disolución o incapacidad de un Socio no extingue la UT, que continuará con los restantes si éstos acuerdan cumplir el contrato con la Comitente y ésta lo acepta (artículo 1468 del CCyCN).
3. La UT se disuelve por: (a) cumplimiento del objeto; (b) vencimiento del plazo; (c) no adjudicación de la licitación; (d) imposibilidad sobreviniente de cumplir el objeto; (e) decisión unánime de los Socios.
4. Disuelta la UT, el saldo del escrow se distribuirá entre los Socios en proporción a sus participaciones, una vez canceladas las obligaciones comunes.

## Duodécima. Decisiones e inscripción

Las decisiones se adoptarán por mayoría absoluta de participaciones, salvo las que modifiquen este contrato, que requieren unanimidad (artículo 1466 del CCyCN). El contrato y la designación del representante deberán inscribirse en el Registro Público correspondiente (artículo 1466 del CCyCN).

## Decimotercera. Jurisdicción

Para cualquier controversia derivada del presente contrato, los Socios se someten a la jurisdicción de los Tribunales Ordinarios de la Provincia de Jujuy, con sede en San Salvador de Jujuy, con renuncia a cualquier otro fuero o jurisdicción.

## Aviso legal

Este documento es un borrador generado con asistencia de IA; requiere revisión legal por un profesional matriculado antes de su firma o inscripción. Las cláusulas Primera a Decimotercera son fijas; la IA solo redactó el objeto, el plazo, el domicilio especial y el resumen de obligaciones. La conformidad expresada con una wallet no es firma digital (Ley 25.506).
`;
