---
name: diseno-ui
description: Reglas de diseño de la interfaz de RestSistem - colores por tokens, componentes shadcn/ui, formularios (React Hook Form + Zod), tablas paginadas, estados de carga/vacío/error, accesibilidad y uso en tablet. Úsala antes de crear o cambiar cualquier pantalla o componente del frontend, y al revisar una captura.
argument-hint: '[pantalla o componente]'
---

# Diseño de la interfaz

RestSistem se usa **de pie y con prisa**: meseros y cocina en tablet (táctil, a veces con las manos ocupadas), caja y
administración en escritorio. Toda regla de aquí sale de eso: claridad antes que decoración, una acción principal por
pantalla, objetivos táctiles grandes y estados siempre visibles.

## 1. Color: paleta oficial "Marino y vino", solo por tokens

Elegida por el usuario el 2026-12-17 (canvas "RestSistem: paletas para elegir", tablero D). Los valores viven
**solo** en `src/index.css`; `src/compartido/paleta.test.ts` comprueba el contraste AA y la distinción de "anular".
**Colores planos: sin degradados** (tampoco sombras decorativas; se separa con bordes). Cambiar un valor requiere
el OK del usuario y que el test siga en verde.

| Token (Tailwind)                                                                  | Claro                                                                       | Para qué                                                           |
| --------------------------------------------------------------------------------- | --------------------------------------------------------------------------- | ------------------------------------------------------------------ |
| `primary` / `primary-foreground`                                                  | `#1e3a64` marino / `#ffffff`                                                | la acción principal (una por vista), enlaces, iconos de marca      |
| `secondary` / `secondary-foreground`                                              | `#fce9ef` ciruela claro / `#6d1f42` vino                                    | etiquetas informativas, ítem de menú seleccionado, filtros activos |
| `accent` / `accent-foreground`                                                    | `#e2e9f3` marino claro / `#1e3a64`                                          | hover de menús y botones `ghost`, fila seleccionada de una tabla   |
| `destructive` / `destructive-foreground`                                          | `#d01d21` / `#ffffff`                                                       | anular, borrar, cancelar, errores                                  |
| `exito` / `exito-foreground`                                                      | `#1d7d3e` / `#ffffff`                                                       | estados terminados (plato listo, pedido pagado)                    |
| `advertencia` / `advertencia-foreground`                                          | `#eab532` / `#161a2b`                                                       | estados en espera (en preparación, por cobrar)                     |
| `background`, `foreground`, `card`, `muted`, `muted-foreground`, `border`, `ring` | `#fbfafc`, `#161a2b`, `#ffffff`, `#f2f1f5`, `#5e6072`, `#e2e0e6`, `#2f5490` | fondo, texto, tarjetas, texto secundario, bordes, foco             |

Reglas:

- **Solo tokens**: `bg-primary`, `text-secondary-foreground`, `border-border`… **Prohibido** en componentes: clases de
  paleta cruda (`bg-blue-900`, `text-red-600`), hex/rgb/oklch en línea, `style={{ color }}` y degradados
  (`paleta.test.ts` falla si aparecen). Un color nuevo es un **token nuevo** en `src/index.css` (`:root` y `.dark`, más
  su `--color-*` en `@theme inline`), con OK del usuario y agregado a los pares del test.
- **El vino se usa en tono claro** (`bg-secondary text-secondary-foreground`): etiquetas y menú seleccionado. El vino
  oscuro aparece como texto sobre ese fondo, no como fondo grande.
- **El peligro va siempre sólido o con borde**, nunca en tinte claro: etiqueta "Cancelado" = `bg-destructive
text-destructive-foreground`; alerta de formulario = `border border-destructive bg-card text-destructive`. El vino está a
  ~30° del rojo: un rojo claro se confundiría con el ciruela claro (medido: ΔE 0.01–0.03, indistinguibles).
- `primary` contra `destructive`: 129° de tono y 0.20 de luminosidad de diferencia; no se acercan.
- **El color nunca es la única señal**: un estado lleva también texto o icono (daltonismo y pantallas con reflejo).
- Contraste mínimo WCAG AA (4.5:1 en texto; 3:1 en el anillo de foco), en claro y en oscuro (el oscuro está
  derivado de la misma paleta y aún no tiene selector en la interfaz).

## 2. Componentes (shadcn/ui)

- Se agregan con `npx shadcn@latest add <componente>` y quedan en `src/components/ui/` como código nuestro.
  Hoy hay: `button`, `input`, `label`. Antes de crear un componente, revisa si shadcn ya lo tiene (`dialog`,
  `alert-dialog`, `select`, `table`, `badge`, `card`, `skeleton`, `tabs`, `sheet`, `dropdown-menu`, `tooltip`).
- Se personalizan con **variantes** (`cva`), no copiando el componente con otro nombre.
- Iconos: `lucide-react`. Decorativos con `aria-hidden`; un botón solo con icono lleva `aria-label` (o un `Tooltip`).
- Notificaciones de acciones completadas: `toast` de `sonner` (el `Toaster` de `components/ui/sonner.tsx`, con
  tokens, montado en `app/raiz-app.tsx`), en pasado y breve ("Categoría creada."). Los errores de un formulario van
  en el formulario, no en un toast.
- Acciones destructivas: `AlertDialog` de confirmación que nombra el objeto ("¿Anular la boleta B001-123?") y un
  botón `variant="destructive"` con el verbo ("Anular"), nunca "Aceptar".

## 3. Formularios

Referencia: `src/features/auth/paginas/login-pagina.tsx`.

- **React Hook Form + Zod** (`zodResolver`). El esquema vive en `esquemas.ts` del módulo. Si `src/api/generado/zod`
  trae el esquema del Request, parte de él para validar lo mismo que el backend.
- `<form noValidate>`: valida Zod, no el navegador. Mensajes en español, que digan qué hacer ("Escribe tu correo.").
- Cada campo: `Label` visible (el placeholder **no** reemplaza a la etiqueta), `aria-invalid` y `aria-describedby`
  apuntando a su error, que va debajo en `text-sm text-destructive`.
- Errores del backend (RF-04, sin try/catch): en `onError`, `mostrarEnFormulario(error, form.setError, CAMPOS)` de
  `@/compartido/errores`, y la mutación lleva `meta: { errorEnPantalla: true }` para que el toast global no lo repita.
  - **400** → cada mensaje de `problema.errors` junto a su campo (claves sin mayúsculas ni `$.`); el resto, al general.
  - **409** → el `detail` del backend ("Ya existe…" u "Otra persona modificó…", RN-73). Las queries activas se
    recargan solas (app/query-client.ts).
  - **422** → el `detail` del backend tal cual (es el mensaje de la regla), como error general del formulario.
  - **403** → `detail` o "No tienes permiso para esta acción." · **status 0** → aviso de conexión y opción de reintentar.
  - **401** → nada (la sesión ya se cerró y el login avisa). El `title` nunca se muestra (puede venir en inglés).
  - Solo los casos propios de una pantalla van en `porCodigo` (p. ej. el 401 ciego del login).
  - Error general: `setError('root', …)` y se muestra en un `<p role="alert">`.
- Fuera de un formulario: `mensajeDeError(error)` para el aviso de la pantalla; una mutación sin
  `meta.errorEnPantalla` ya avisa con un toast (ningún botón falla en silencio).
- Botón de envío: `disabled` mientras `isPending`, con el texto en gerundio ("Guardando…"). Un solo botón primario.
- Montos: `inputMode="decimal"`, 2 decimales, prefijo `S/`. Fechas y horas como las espera el endpoint (RF-06).

## 4. Tablas y listados

- **Paginación en el servidor**, igual que `PaginarAsync`: se envían `Pagina`, `Tamano` (máx. 100) y `Buscar`; vuelve
  `{ items, pagina, tamano, total, totalPaginas }`. Nunca se pide todo para paginar en el navegador.
- `placeholderData: keepPreviousData` al cambiar de página o de búsqueda (sin parpadeo), y la búsqueda con un
  retardo de ~300 ms. La página y la búsqueda van en la URL (`?pagina=2&buscar=pollo`) para que se puedan compartir
  y sobrevivan a una recarga.
- Componente `table` de shadcn. Encabezados cortos; números y montos **alineados a la derecha** con `tabular-nums`;
  montos y fechas formateados con `@/compartido/formato` (RF-06: `formatearSoles` → "S/ 12.50", `formatearFecha`,
  `formatearHora` en 24 h, `formatearDia` para un DateOnly; ESLint prohíbe `Intl` y `toLocale*String` fuera de ahí);
  estados como `Badge` con texto.
- Acciones de fila a la derecha (botones de icono con `aria-label`, o un `DropdownMenu` si son más de dos).
- En pantallas angostas (tablet vertical, móvil) la tabla pasa a **lista de tarjetas**, no a scroll horizontal.
- TanStack Table solo si una pantalla necesita ordenar/ocultar columnas; se decide entonces, no por defecto.

## 5. Estados de toda pantalla con datos

| Estado            | Cómo se ve                                                                                            |
| ----------------- | ----------------------------------------------------------------------------------------------------- |
| Cargando          | `Skeleton` con la forma del contenido (filas, tarjetas), no un spinner a pantalla completa            |
| Vacío             | Mensaje que explica y, si se puede, la acción para empezar ("Aún no hay categorías. Crear categoría") |
| Error             | Mensaje del error + botón "Reintentar" (`refetch`)                                                    |
| Sin permiso (403) | "No tienes permiso para ver esta sección." (el backend es el guardián; ocultar no es proteger)        |

## 6. Tablet, tipografía y espacio

- Objetivos táctiles de **44 px** como mínimo (botones `h-10`/`h-12` en salón y cocina; `size="lg"` para la acción
  principal). Separación mínima de 8 px entre botones.
- Escala de Tailwind, sin tamaños arbitrarios: título de página `text-2xl font-semibold`, secciones `text-lg font-medium`,
  cuerpo `text-sm`/`text-base`, secundario `text-muted-foreground`. Espaciado en múltiplos de 4 (`gap-2`, `p-4`, `space-y-6`).
- Diseña primero para tablet horizontal (1024 px), luego verifica 768 px y escritorio.

## 7. Revisión visual

Toda pantalla nueva o cambiada se mira antes de cerrar (paso visual de `/verificar-front`): jerarquía clara (una acción
primaria), estados de la sección 5, foco visible al navegar con teclado, textos en español sin cortar, y nada de color
fuera de los tokens.
