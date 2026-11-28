---
tags: [solana, kyb-attestations]
sources: [web: solana.com/docs/tools/attestations, web: github.com/solana-foundation/solana-attestation-service]
created: 2026-11-28
updated: 2026-11-28
---

# Solana Attestation Service

SAS es un programa abierto y sin permisos de Solana (Solana Foundation + Solana Identity Group, en mainnet) para emitir, verificar y revocar credenciales verificables asociadas a una wallet. Es el equivalente en Solana del Ethereum Attestation Service.

## Modelo
- **Credential:** el emisor, con su lista de firmantes autorizados.
- **Schema:** la estructura de campos de la credencial.
- **Attestation:** la cuenta on-chain que crea un firmante autorizado; tiene `expiry` opcional y se revoca cerrando la cuenta.
- **Tokenización opcional:** un token soulbound Token-2022. El token solo no prueba nada; hay que leer la cuenta Attestation y verificar la credential, el schema y el vencimiento.

## Uso en el proyecto
- Resuelve el vacío de quién emite el [[Pasaporte PyME KYB]]: emisor explícito, vencimiento y revocación incluidos.
- [[Consortium Builder]] puede leer las attestations de los socios en `create_consortium` y sumar el cupo local del [[Decreto 290 DEyP 2024]].
- Límite: la attestation vale lo que vale el emisor. Si el emisor es la plataforma, el jurado va a preguntar igual por qué confiar en ella (ver [[Vacios Priorizados]]).

Fuente: documentación web (no está en raw/).
