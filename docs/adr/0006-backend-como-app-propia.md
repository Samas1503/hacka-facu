# El backend es una app propia detrás del proxy de la web

El backend vive en `apps/backend` como una app Hono con su propio deploy en Vercel, y la web reenvía `/api/*` hacia él con un rewrite (`BACKEND_URL`). Separarlo hace explícita la frontera de deploy entre web y API y deja al backend libre de Next; el proxy mantiene el mismo origen, así que no hace falta CORS y la cookie de sesión no cambia.

## Considered Options

- **Backend como paquete (`packages/backend`) consumido por los route handlers de Next:** lo hicimos primero y lo dejamos porque la web y la API seguían compartiendo deploy y ciclo de vida.
- **Subdominio `api.` llamado directo desde el front:** descartado por ahora porque obliga a CORS con credenciales y a una cookie con `Domain` compartido, sin beneficio mientras la web sea el único cliente.

## Consequences

- `BACKEND_URL` tiene que estar disponible en el build de la web: Next resuelve los rewrites al compilar.
- El rate limit toma la IP de `x-forwarded-for`; detrás del proxy hay que verificar que llegue la IP del cliente y no la del proxy.
