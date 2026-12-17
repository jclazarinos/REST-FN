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

## Estructura

```
src/
  app/          router (rutas.tsx), QueryClient
  api/          cliente-http (mutator), error-api, generado/ (orval: no editar)
  components/ui componentes de shadcn/ui (se copian con `npx shadcn add <nombre>`; son código nuestro)
  lib/          utilidades (cn)
  paginas/      una pantalla por archivo
  test/         setup de Vitest y servidor MSW
```

## Decisiones de versiones

- **TypeScript 6.0 y no 7**: `typescript-eslint` aún declara `typescript < 6.1`. Subir cuando lo soporte.
- **Script `postinstall` de esbuild sin aprobar**: npm 11 bloquea los scripts de instalación no aprobados, y esbuild
  funciona igual (su binario llega como dependencia opcional). Un script menos que se ejecuta al instalar.

## Defectos conocidos del OpenAPI del backend

Detectados al generar el cliente (diciembre 2026); se corrigen en el backend, no aquí:

1. **Enums como `integer` sin valores** (`EstadoPedido`, `MetodoPago`…), aunque la API los envía como texto (`"Abierto"`).
   El `JsonStringEnumConverter` está registrado en las opciones de MVC, pero el generador de OpenAPI lee las de
   `ConfigureHttpJsonOptions`. Resultado hoy: `type EstadoPedido = number` (incorrecto).
2. **Números como `number | string`**: `JsonSerializerDefaults.Web` activa `NumberHandling.AllowReadingFromString`.
3. **`GET /api/documentos/{tipo}/{numero}`** declara los parámetros como `Tipo`/`Numero`. orval 8 rechaza el spec;
   `orval.config.ts` lo corrige con un parche acotado que avisa al generar y deja de aplicarse cuando el backend lo arregle.
