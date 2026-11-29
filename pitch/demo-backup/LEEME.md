# Backup video demo — estado final y blockers (28-29 nov 2026)

## Resumen ejecutivo

**El video end-to-end en PRODUCCIÓN sigue siendo imposible hoy** por los bugs del
backend de attester approval documentados abajo. Este backup se grabó en el
**entorno local-espejo** (`/tmp/hacka-local`, `localhost:3000`) usando **Solana
Devnet real**, el mismo programa `4sVjyH5prxD77mueyixQ2kq2puHZ5MW7edBR4n19E4dZ`,
las mismas burner wallets demo y el mismo USDC mint devnet
`HMWqN6G6LeABBwdJvHEgvCKi3bBQNVncr6XAPFDjyozo`.

El flujo final quedó completado on-chain: creación del consorcio, fondeo de las
3 PyMEs, sellado, adjudicación, cobro de certificado y distribución del pago.

## Artefactos finales

| archivo | duración | contenido | estado |
|---|---:|---|---|
| `01-verificacion.mp4` | 68s | Cola attester, documentos KYB, checklist, aprobación/attestation real | usable |
| `02-sala-armado.mp4` | 21s | Sala de armado y compatibilidad | parcial pero usable como introducción |
| `03-consorcio-onchain.mp4` | 192.68s | Sala verificada → generación contrato IA → aprobaciones ×3 → creación on-chain → fondeo ×3 → consorcio SEALED | **final usable** |
| `04-cobro-verify.mp4` | 36.6s | certificado sellado → adjudicación → cobro minera 5.000 USDC → split real → verify público | **final usable** |
| `shots/` | — | capturas clave de los 4 tramos | final |

Nota técnica: `03-consorcio-onchain.mp4` concatena dos grabaciones consecutivas
del mismo consorcio. La primera parte capturó creación y primer fondeo; el modal
se desmontó al refrescar el estado aunque la tx sí confirmó. La segunda parte
continúa sobre el mismo consorcio y completa pyme2/pyme3/SEALED. No hay cambio
de consorcio ni estado paralelo.

## Consorcio final grabado

- UUID: `18c218ce-8e25-4c4f-b59c-7bae05f8a7f1`
- Nombre: `UTE Salar de Olaroz-Cauchari (Jujuy)`
- Estado final BD/backend: **AWARDED**
- PDA: `vmia2g6bqXL1pDcjYskdHNjVz7SEN6UE4JmRNhwi3tS`
- Fund vault: `6uSxwsvTCfCiTNbmNzQkA8xWbXAdHRXQtNsQSNCwwdbS`
- Contrato SHA-256: `b716a73a1c16667b3f515902acaeb04d588ef435c1df07b09a707d7804a08202`
- Reserve final: 0 bps (se forzó a 0 para evitar una inconsistencia conocida:
  el backend de create aún no propaga `reserveBps` ni `expensePayees` al builder on-chain).

## Txs reales confirmadas en Devnet

- CREATE_CONSORTIUM — slot `527420940`
  `hxM1CTtU9MAqaVvpELfAjn4DT7wkmhTQWj8xY8dUEequ49psxNXMxAsGjeEA7NuVXJHrHoKhMGXNkDPXAiNuWWR`
- SIGN_AND_FUND Metalúrgica 45% / 28.125 USDC — slot `527420981`
  `3NYUE4cjYgddC5Rukg7J8ywhJE6SfAfSq41i4t3vjEn3Rb3fkKL9F1JmHLDNV8hVcDV75oGnvEkWd9MzoVAgAXLD`
- SIGN_AND_FUND Logística 35% / 21.875 USDC — slot `527421629`
  `4hXZidsYQ4uozMFt9gtYnq5uNMJJX9m1VyQuqPeWfc4ZYUUBSrcjUvoLDfKCAavQmaFf3wws1HHdc8hhyuEkSzwD`
- SIGN_AND_FUND Vialidad 20% / 12.500 USDC — slot `527421689`
  `4TtGNhEkhpZ6Wc7kkiTsR7nkzFKFmk5ZG34FddtfC29d8PDfchaMC5GkZrMH4uiCT2ZzvCe45B21AQW3AVViFiVp`
- SET_OUTCOME AWARDED — slot `527421807`
  `3i4AFZrCpbsratuzxiGbd9KJdzhHVUDz1pmbUvKcquSfCykW6394ztKnU32hNi9w6TLaGqd5XUsHWwcWuWQZDv1U`
- DISTRIBUTE_PAYMENT `CERT-001`, 5.000 USDC — slot `527421853`
  `2dwywyap6VLna977dvZ87KWpoacAztAriJLD9Zd96NG6Kcu6udKxkfaKrhXNSa1x6JpHWVgyXnE97Zxh3PaJzf7y`

Reparto confirmado del cobro:

- fee plataforma: 25 USDC
- Metalúrgica Puna SRL: 2.238,75 USDC
- Logística Quebrada SA: 1.741,25 USDC
- Vialidad Humahuaca SRL: 995,00 USDC
- reserve: 0

Verify público usado en el video:
`http://localhost:3000/verify/vmia2g6bqXL1pDcjYskdHNjVz7SEN6UE4JmRNhwi3tS`

## Fixes indispensables aplicados solo en `/tmp/hacka-local`

Estos cambios **no** se aplicaron al repo principal:

1. `server/chain/solana-attester-signer.ts`: `signAndSend` espera confirmación on-chain.
2. `server/services/attestation.service.ts`: fallback a `REFRESH_ATTEST` si `ATTEST` falla por PDA existente.
3. `apps/web/src/app/api/companies/route.ts`: el listado completa `attestation` por empresa; sin esto la Sala marcaba empresas VERIFIED como no verificadas.
4. `server/services/tx-confirmation.service.ts`: serialización recursiva de BigInt antes de guardar eventos en `tx_log`; sin esto `/api/tx/confirm` devolvía 500 `Do not know how to serialize a BigInt` aunque la tx estuviera confirmada.
5. `packages/db/src/repos/users.ts`: `upsertByWallet` ya no resetea `is_demo_minera` en cada login; sin esto `/cobros` rechazaba payment prepare con 403.
6. `apps/web/src/app/(dashboard)/cobros/minera-view.tsx`: el formulario envía `amount` en micro-USDC según contrato API; antes mandaba `amountUsdc`, incompatible con `PreparePaymentRequest`.
7. `.gitignore` copiado al espejo para evitar loop de watcher/HMR de Next.

También se marcó `is_demo_minera=true` para la burner minera en la BD dev y se
limpiaron filas de `rate_limits` antes de las grabaciones.

## Blockers de producción (siguen abiertos)

### 1. Race condition en attester approval
`POST /api/attester/companies/:id/approve` envía la tx y verifica inmediatamente
sin esperar confirmación → 404 "Transacción no encontrada o aún no confirmada"
en ~1s. La tx confirma después on-chain. Evidencia: sig
`3rDR2eQmuA8zd4uqekFVsMD76dQQBNVL6Vk5ge7xnvrTqm29nxNXUBFzC82VPxPHEQC5VSn3qynMfWkff2J1pK6g`,
slot `527408346`, err null. Resultado: 0 empresas verificadas en producción.

### 2. PDAs huérfanas de attestation
Las PDAs de las 3 pymes ya existen on-chain pero sin attestation activa en BD;
`ATTEST init` falla con `already in use` y el backend no elegía refresh. PDAs:
- Metalúrgica `2Q7saFB82hxpk617eHyfjLMwTwQG5gVEybCbYXpYBUgV`
- Logística `CU149AQLxuVvBiuKiNYtcoPFVJimF2Y1aNyzHtnXCXh6`
- Vialidad `2h7gGnkCmEtnuP6DkSoAh8GCzFSd9EWq82AJpgocmEjK`

### 3. Contaminación diagnóstica
Quedó en producción `ZTest Smoke Diagnostico SRL` PENDING
`cd4c44fe-77bc-4499-b8d1-e2ebc11ae7b0`; los 9 docs KYB demo sí quedaron subidos.

## Limitaciones conocidas del backup

- El origen visual es `localhost:3000`; no se muestra barra de URL en la mayoría
  de las escenas, pero el banner superior identifica Devnet/datos sintéticos y
  este documento deja explícito que es local-espejo.
- En `/cobros` aparecen 403 esperados al consultar detalles de consorcios como
  minera (la minera no es miembro). No impiden listar adjudicados ni cobrar.
- El primer fondeo tardó bastante por RPC público de Devnet; por eso el segmento
  3 quedó largo. No se cortó para preservar evidencia continua.
