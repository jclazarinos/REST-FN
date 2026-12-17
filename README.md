# RestSistem: Frontend

Interfaz web de RestSistem (gestión de restaurante). Consume la API de [`../REST-BACKEND`](../REST-BACKEND).

React 19 · Vite 8 · TypeScript 6 · React Router 8 · TanStack Query 5 · Tailwind 4 + shadcn/ui ·
orval 8 (cliente generado del OpenAPI) · Vitest 5 + Testing Library + MSW 3.

## Requisitos

- **Node 26 LTS** (`.nvmrc`: 26.15.0). Con nvm-windows: `nvm install 26.15.0` y `nvm use 26.15.0`.
- El backend corriendo para usar la app (no para compilar ni para los tests).

## Levantar backend + frontend

```bash
# 1) Backend (en ../REST-BACKEND)
docker compose up -d db                       # PostgreSQL en localhost:5433
dotnet run --project src/RestSistem.Api       # API en http://localhost:5241 (Swagger: /swagger)

# 2) Frontend (aquí)
cp .env.example .env.local                    # ajusta VITE_API_URL si el backend no está en :5241
npm install
npm run dev                                   # http://localhost:5173
```

El puerto 5173 es fijo (`strictPort`): es el origen que el backend admite en CORS (`Cors:Origenes`).
Si el backend corre en Docker (`docker compose up -d --build`), usa `VITE_API_URL=http://localhost:8080`.

## Scripts

| Comando                           | Qué hace                                                          |
| --------------------------------- | ----------------------------------------------------------------- |
| `npm run dev`                     | Servidor de desarrollo con recarga en caliente                    |
| `npm run build`                   | Revisa tipos (`tsc -b`) y compila a `dist/`                       |
| `npm test` / `npm run test:watch` | Tests con Vitest (jsdom + MSW; no necesitan backend)              |
| `npm run lint` / `npm run format` | ESLint / Prettier                                                 |
| `npm run api:descargar`           | Baja el OpenAPI del backend en marcha a `openapi/restsistem.json` |
| `npm run api`                     | Regenera el cliente en `src/api/generado` a partir de esa copia   |

## El contrato con el backend se genera, no se escribe (RF-05)

```
backend /openapi/v1.json ──api:descargar──▶ openapi/restsistem.json ──api──▶ src/api/generado/
                                              (versionado: el diff        ├─ modelos/   tipos de los DTO
                                               muestra qué cambió)        ├─ endpoints/ hooks de TanStack Query
                                                                          └─ zod/       esquemas de validación
```

- **Nunca** se edita `src/api/generado` a mano ni se escribe un DTO: si el backend cambia, `npm run api:descargar && npm run api`
  y TypeScript marca lo que se rompió.
- Todas las llamadas generadas pasan por el _mutator_ [`src/api/cliente-http.ts`](src/api/cliente-http.ts): URL base, JSON y
  errores (`ErrorApi` con el ProblemDetails del backend). Ahí se agregan el token (RF-01) y el refresh (RF-02).

## Estructura (por features)

```
src/
  features/        un módulo de negocio por carpeta, espejo del backend (auth, categorias, pedidos…)
    auth/
      index.ts     la "puerta": lo único que otros módulos y app/ pueden importar
      paginas/     pantallas (y sus tests al lado)
      sesion.ts    lógica propia del módulo
  compartido/      lo que usan varios módulos (config, utilidades; luego permisos, errores, formato)
  app/             arranque: rutas, QueryClient, configurar.ts (conecta api/ con features/), páginas del armazón
  components/ui/   componentes de shadcn/ui (se copian con `npx shadcn add <nombre>`; son código nuestro)
  api/             cliente-http (mutator), error-api, generado/ (orval: no editar)
  test/            setup de Vitest, servidor MSW, renderizarApp y datos de ejemplo
```

Dependencias permitidas (ESLint las hace cumplir con `no-restricted-imports`):

```
app/ ──▶ features/<modulo> (solo su index.ts) ──▶ compartido/, api/, components/ui/
api/, compartido/, components/ ──✗──▶ features/ o app/
```

Para crear un módulo nuevo usa la skill `/nuevo-feature`; las reglas visuales están en `/diseno-ui`, y para cerrar una tarea `/verificar-front`.

## Decisiones de versiones

- **TypeScript 6.0 y no 7**: `typescript-eslint` aún declara `typescript < 6.1`. Subir cuando lo soporte.
- **Script `postinstall` de esbuild sin aprobar**: npm 11 bloquea los scripts de instalación no aprobados, y esbuild
  funciona igual (su binario llega como dependencia opcional). Un script menos que se ejecuta al instalar.

## Qué garantiza el OpenAPI del backend

Lo verifica `OpenApiTests` en REST-BACKEND (sobre el documento que realmente sirve `/openapi/v1.json`):

- **Enums como texto con sus valores** (`type: string`, `enum: ["Abierto", …]`): orval genera un objeto `as const`
  y su tipo unión. Un enum nullable se documenta en cada uso como `oneOf: [null, $ref]`.
- **Números como números**: el backend rechaza con 400 un número enviado como texto, y el tipo generado es `number`.
- **Parámetros de ruta con el nombre de su segmento** (`{tipo}` → `tipo`): el documento es válido y orval lo acepta
  sin parches.

Si un `npm run api` falla o un tipo sale raro, el problema está en el contrato: corrígelo en el backend, no aquí.
