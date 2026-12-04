# El backend es un paquete, no una app separada

El backend vive en `packages/backend` y lo consumen los route handlers de `apps/web/src/app/api`, que son una capa HTTP fina junto con `apps/web/src/http` (withApi y cookies, lo único que depende de Next). Así los tres pilares (web, backend, contratos) se ven en el árbol, el backend queda libre de Next y testeable solo, y se mantiene un único deploy en Vercel con la sesión por cookie en el mismo dominio.

## Considered Options

- **App separada (`apps/api` con Hono o Fastify):** descartada porque obliga a un segundo deploy, CORS y cookies de sesión entre dominios, y migrar los 42 endpoints sin ganancia funcional para el MVP.
- **Dejarlo en `apps/web/src/server`:** descartada porque el backend no se distinguía de la web en la estructura del repo y nada impedía que importara Next.
