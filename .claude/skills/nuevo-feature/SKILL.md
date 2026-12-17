---
name: nuevo-feature
description: Crea un módulo nuevo del frontend (features/<modulo>) con la arquitectura por features de RestSistem - puerta index.ts, páginas, componentes, esquemas Zod, rutas en app/ y tests con MSW - usando los hooks generados por orval. Úsala cuando el usuario pida una pantalla o sección nueva del frontend (Categorías, Mesas, Pedidos, Cocina, Caja…).
argument-hint: <modulo> [pantallas y casos de uso]
---

# Nuevo módulo del frontend: $ARGUMENTS

El módulo de referencia es **`src/features/auth`**. Antes de escribir, léelo entero (index.ts, paginas/, sesion.ts y sus
tests) para copiar su estilo, y aplica `/diseno-ui` en todo lo visual.

## 0. Antes del código (obligatorio)

1. **Board:** la pantalla debe existir en el Venn Board como `PA-xx` (actor = el permiso que la protege) con sus subtareas
   en el Kanban. Si no existe, diséñala con `/venn-board` (en `../REST-BACKEND`) y espera el OK. Sin tareas no se programa.
2. **Contrato:** confirma que los endpoints existen en `src/api/generado/endpoints/<tag>/`. Si el backend cambió:
   `npm run api:descargar && npm run api`. Si un tipo está mal (enum como `number`, `number | string`), se corrige en
   el backend, no aquí.
3. Presenta al usuario un plan corto (archivos y orden) y espera el OK.

## 1. Estructura

El nombre del módulo es el del backend en minúsculas y plural (`categorias`, `mesas`, `pedidos`, `cocina`, `caja`).

```
src/features/<modulo>/
  index.ts                     puerta: exporta SOLO lo que app/ u otros módulos usan (páginas, hooks públicos)
  paginas/
    <modulo>-pagina.tsx        una pantalla por archivo (listado, detalle, formulario)
    <modulo>-pagina.test.tsx   sus tests, al lado
  componentes/                 piezas propias del módulo (tabla, formulario, tarjeta)
  esquemas.ts                  esquemas Zod de los formularios (si hay)
  <logica>.ts                  lógica propia sin UI (cálculos, mapeos), con su .test.ts
```

Reglas (ESLint las hace cumplir):

- Dentro del módulo, imports **relativos** (`../esquemas`). Desde fuera, solo `@/features/<modulo>`.
- Un módulo no importa el interior de otro: si necesita algo de `auth` (la sesión), usa `@/features/auth`.
- Lo que usen dos o más módulos va a `src/compartido/`, no se duplica ni se importa en cruz.
- Nunca importes `@/app/*` desde un feature.

## 2. Datos (TanStack Query + hooks generados)

- Lecturas: `useGetApi<Recurso>(params)`. Mutaciones: `usePostApi…`, `usePutApi…`, `useDeleteApi…`.
- Tras una mutación, invalida con la query key generada, nunca con un string escrito a mano:
  ```ts
  const qc = useQueryClient();
  const crear = usePostApiCategorias({
    mutation: {
      onSuccess: () => qc.invalidateQueries({ queryKey: getGetApiCategoriasQueryKey() }),
    },
  });
  ```
- Listados paginados: ver "Tablas" en `/diseno-ui` (`Pagina`, `Tamano`, `Buscar`; `placeholderData: keepPreviousData`).
- Nada de `fetch` ni de tipos escritos a mano: si falta un endpoint, falta en el backend.
- Errores: llegan como `ErrorApi` (`status`, `problema`). Sin try/catch en las páginas: usa `onError` y las reglas de
  formularios de `/diseno-ui` (400 → campos, 409 → recargar, 422 → mensaje de la regla).

## 3. Rutas

Agrega las páginas en `src/app/rutas.tsx`, importándolas de `@/features/<modulo>`. Cada ruta declara el permiso que la
protege (RF-03, el mismo que el backend exige en ese endpoint; nunca un nombre de rol). Mientras no exista el guard
compartido de PA-03, aplica en la página la regla de acceso de `app/inicio-pagina.tsx`.

## 4. Tests (Vitest + Testing Library + MSW)

- Monta la app real con `renderizarApp('/ruta')` (`src/test/renderizar.tsx`) y responde con `servidor.use(http.get(…))`.
  `onUnhandledFrame: 'error'`: una petición sin respuesta definida rompe el test.
- Un test por cada camino que el PA promete: el feliz y **cada código HTTP que la pantalla maneja** (400, 403, 404, 409,
  422…). Nombres en español con guiones bajos, iguales a los del Kanban (`Crear_categoria_duplicada_muestra_409`).
- Busca por rol y texto visible (`getByRole('button', { name: 'Guardar' })`, `getByLabelText('Nombre')`), como lo usa
  una persona; nunca por clases CSS.
- Datos de ejemplo tipados con los modelos generados (`src/test/datos.ts` o un `datos.ts` del módulo).

## 5. Cerrar

1. `/verificar-front` en verde (incluye la captura de las pantallas nuevas).
2. Kanban: `ok:true` solo en las subtareas comprobadas; `done` si cumple la Definición de terminado de `CLAUDE.md`, si no
   `review` con lo que falta. En el board, la descripción del PA empieza con `✅ Implementado.`
3. Commit local con un mensaje que nombre el PA (`Categorías: listado y alta (PA-10)`). Push solo si el usuario lo pide.
