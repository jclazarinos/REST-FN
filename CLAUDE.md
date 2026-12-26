# RestSistem: Frontend

Interfaz web de RestSistem (gestión de restaurante). Consume la API de `../REST-BACKEND` (otro repo).
React 19 · Vite 8 · TypeScript 6 · React Router 8 · TanStack Query 5 · Tailwind 4 + shadcn/ui · orval 8 ·
Vitest 5 + Testing Library + MSW 3. Node 26 LTS (`.nvmrc`).

## Comandos

```bash
npm run dev              # http://localhost:5173 (puerto fijo: es el origen admitido por CORS del backend)
npm test                 # Vitest (jsdom + MSW; no necesita backend)
npm run lint             # ESLint (incluye las fronteras de la arquitectura)
npm run build            # tsc -b + vite build
npm run api:descargar    # baja el OpenAPI del backend en marcha → openapi/restsistem.json
npm run api              # regenera src/api/generado (nunca se edita a mano)
```

## Arquitectura por features

```
src/
  features/<modulo>/  un módulo de negocio por carpeta, espejo del backend (auth, categorias, pedidos…)
    index.ts          su puerta: lo único que se importa desde fuera
  compartido/         lo que usan varios módulos (config, utils; permisos, errores, formato)
  app/                arranque: rutas, QueryClient, configurar.ts, páginas del armazón
  components/ui/      shadcn/ui (copiados con `npx shadcn@latest add <nombre>`)
  api/                cliente-http (mutator de orval), error-api, generado/ (orval)
  test/               setup, servidor MSW, renderizarApp, datos de ejemplo
```

**Fronteras (ESLint las hace cumplir):** fuera de un módulo solo se importa `@/features/<modulo>`; dentro, rutas
relativas. `api/`, `compartido/` y `components/` no conocen `features/` ni `app/`. Un feature no importa `app/`.
Lo que `api/` necesita de un feature (p. ej. el token) se le inyecta desde `app/configurar.ts`.

Módulo de referencia: **`features/auth`**. Para crear uno nuevo usa la skill `/nuevo-feature`; para todo lo visual,
`/diseno-ui`; para cerrar una tarea, `/verificar-front`.

## Reglas

- **Idioma:** nombres, textos y mensajes en español (`LoginPagina`, `iniciarSesion`); términos técnicos estándar en inglés.
- **El contrato se genera (RF-05):** nunca se escribe un DTO ni un `fetch` a mano; se usan los hooks de `api/generado`.
  Si un tipo sale raro o orval falla, se corrige el OpenAPI en el backend, no se parcha aquí.
- **Sesión (RF-01):** access token solo en memoria; refresh token en localStorage; nada más persistido.
- **Errores (RF-04):** el mutator lanza `ErrorApi` (status + ProblemDetails). Las pantallas no hacen try/catch.
- **Permisos (RF-03):** las secciones y rutas se muestran por permiso del JWT, nunca por nombre de rol.
- **Fechas y montos (RF-06):** siempre en America/Lima y en soles (`S/ 12.50`).
- **Comanda (PA-61, RN-162):** toda pantalla que envíe platos llama a `imprimirLoEnviado(pedido)` (`@/features/salon`) con la
  respuesta del servidor. Solo imprime si el local no tiene pantalla de cocina, y en la impresora del equipo que envía.
  Lo que dependa de esa pantalla se decide con `usePantallaCocina()` (`@/features/auth`).
- **Seguridad:** prohibido `dangerouslySetInnerHTML` (regla de ESLint).

## Flujo: primero el Venn Board

Igual que el backend: cada pantalla (PA-xx) y regla del front (RF-xx) se diseña en el Venn Board (módulo "Frontend: base"
y siguientes), se crean sus tareas en el Kanban con subtareas verificables, se programa, y se cierra con `done` solo si
cumple la Definición de terminado; si falta algo, `review` con esa subtarea sin marcar. La skill `/venn-board` vive en
`../REST-BACKEND/.claude/skills/venn-board`.

## Definición de "terminado" (frontend)

1. `prettier --check`, `tsc -b`, `npm run lint` y `npm run build` sin errores.
2. `npm test` en verde, con un test por cada camino que la pantalla promete (feliz, y cada código HTTP que maneja).
3. Revisión visual (captura) de las pantallas nuevas o cambiadas, siguiendo `/diseno-ui`.
4. `npm audit` sin vulnerabilidades.
