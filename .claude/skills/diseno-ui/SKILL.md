---
name: diseno-ui
description: Reglas de diseño de la interfaz de RestSistem - colores por tokens, componentes shadcn/ui, formularios (React Hook Form + Zod), tablas paginadas, estados de carga/vacío/error, accesibilidad y uso en tablet. Úsala antes de crear o cambiar cualquier pantalla o componente del frontend, y al revisar una captura.
argument-hint: '[pantalla o componente]'
---

# Diseño de la interfaz

RestSistem se usa **de pie y con prisa**: meseros y cocina en tablet (táctil, a veces con las manos ocupadas), caja y
administración en escritorio. Toda regla de aquí sale de eso: claridad antes que decoración, una acción principal por
pantalla, objetivos táctiles grandes y estados siempre visibles.

## 1. Color: solo tokens

> **Paleta: PENDIENTE de elección por el usuario.** La actual (ámbar sobre crema) es provisional. Hasta que el usuario
> elija, **no cambies los valores de `src/index.css`** ni propongas colores nuevos en el código.

- Los colores se usan **solo por su token semántico**: `bg-primary`, `text-primary-foreground`, `bg-muted`,
  `text-muted-foreground`, `border-border`, `bg-destructive`, `ring-ring`, `bg-card`, `bg-accent`.
- **Prohibido** en componentes: clases de paleta cruda (`bg-orange-500`, `text-red-600`), hex/rgb/oklch en línea y
  `style={{ color }}`. Si hace falta un color que no existe (p. ej. "éxito" o "advertencia" para estados de cocina),
  se agrega como **token nuevo** en `src/index.css` (`--exito`, `--advertencia` y su `-foreground`, en `:root` y `.dark`,
  más su `--color-*` en `@theme inline`), previa aprobación del usuario.
- Significado fijo: `primary` = la acción principal (una por vista); `destructive` = borrar/anular/cancelar;
  `muted` = texto secundario y fondos neutros. **El color nunca es la única señal**: un estado lleva también texto o
  icono (accesible para daltonismo y pantallas con reflejo).
- Contraste mínimo WCAG AA (4.5:1 en texto normal), comprobado en claro y en oscuro.

## 2. Componentes (shadcn/ui)

- Se agregan con `npx shadcn@latest add <componente>` y quedan en `src/components/ui/` como código nuestro.
  Hoy hay: `button`, `input`, `label`. Antes de crear un componente, revisa si shadcn ya lo tiene (`dialog`,
  `alert-dialog`, `select`, `table`, `badge`, `card`, `skeleton`, `tabs`, `sheet`, `dropdown-menu`, `tooltip`).
- Se personalizan con **variantes** (`cva`), no copiando el componente con otro nombre.
- Iconos: `lucide-react`. Decorativos con `aria-hidden`; un botón solo con icono lleva `aria-label` (o un `Tooltip`).
- Notificaciones de acciones completadas: `toast` de `sonner` (ya montado en `main.tsx`), en pasado y breve
  ("Categoría creada."). Los errores de un formulario van en el formulario, no en un toast.
- Acciones destructivas: `AlertDialog` de confirmación que nombra el objeto ("¿Anular la boleta B001-123?") y un
  botón `variant="destructive"` con el verbo ("Anular"), nunca "Aceptar".

## 3. Formularios

Referencia: `src/features/auth/paginas/login-pagina.tsx`.

- **React Hook Form + Zod** (`zodResolver`). El esquema vive en `esquemas.ts` del módulo. Si `src/api/generado/zod`
  trae el esquema del Request, parte de él para validar lo mismo que el backend.
- `<form noValidate>`: valida Zod, no el navegador. Mensajes en español, que digan qué hacer ("Escribe tu correo.").
- Cada campo: `Label` visible (el placeholder **no** reemplaza a la etiqueta), `aria-invalid` y `aria-describedby`
  apuntando a su error, que va debajo en `text-sm text-destructive`.
- Errores del backend (`ErrorApi` en `onError`, sin try/catch):
  - **400** → `setError` en cada campo de `problema.errors` (claves sin distinguir mayúsculas).
  - **409** → "Otra persona modificó este registro. Se recargaron los datos." + invalidar la query (RN-73).
  - **422** → el `detail` del backend tal cual (es el mensaje de la regla), como error general del formulario.
  - **403** → "No tienes permiso para esta acción." · **status 0** → aviso de conexión y opción de reintentar.
  - Error general: `setError('root', …)` y se muestra en un `<p role="alert">`.
- Botón de envío: `disabled` mientras `isPending`, con el texto en gerundio ("Guardando…"). Un solo botón primario.
- Montos: `inputMode="decimal"`, 2 decimales, prefijo `S/`. Fechas y horas como las espera el endpoint (RF-06).

## 4. Tablas y listados

- **Paginación en el servidor**, igual que `PaginarAsync`: se envían `Pagina`, `Tamano` (máx. 100) y `Buscar`; vuelve
  `{ items, pagina, tamano, total, totalPaginas }`. Nunca se pide todo para paginar en el navegador.
- `placeholderData: keepPreviousData` al cambiar de página o de búsqueda (sin parpadeo), y la búsqueda con un
  retardo de ~300 ms. La página y la búsqueda van en la URL (`?pagina=2&buscar=pollo`) para que se puedan compartir
  y sobrevivan a una recarga.
- Componente `table` de shadcn. Encabezados cortos; números y montos **alineados a la derecha** con `tabular-nums`;
  montos y fechas formateados (RF-06); estados como `Badge` con texto.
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
