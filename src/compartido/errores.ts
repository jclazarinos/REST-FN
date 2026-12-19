import type { FieldValues, Path, UseFormSetError } from 'react-hook-form';
import { ErrorApi } from '@/api/error-api';

/**
 * RF-04 · El ÚNICO lugar que convierte un error del backend en un mensaje para la persona.
 *
 * El backend (ManejadorExcepciones) responde ProblemDetails con un `detail` SIEMPRE en español para sus errores
 * (404, 409, 403, 422, 503, 500): se muestra tal cual. El `title` nunca se muestra: en los 400 de validación y en los
 * 403/404 automáticos de ASP.NET llega en inglés ("One or more validation errors occurred.", "Forbidden").
 * Las pantallas no hacen try/catch: usan estas funciones en su `onError`, o dejan que el toast global de app/ avise.
 */

/** Mensaje para cuando no hay `detail`, por código HTTP (0 = sin respuesta del servidor). */
const POR_CODIGO: Record<number, string> = {
  0: 'No hay conexión con el servidor. Revisa tu red e inténtalo de nuevo.',
  400: 'Revisa los datos ingresados.',
  403: 'No tienes permiso para esta acción.',
  404: 'No se encontró lo que buscas. Puede que otra persona lo haya eliminado.',
  409: 'Otra persona modificó estos datos. Se recargaron: inténtalo de nuevo.',
  422: 'La operación no cumple una regla del negocio.',
  503: 'Un servicio externo no responde. Puedes seguir a mano e intentarlo más tarde.',
};

const GENERICO = 'Ocurrió un error inesperado. Inténtalo de nuevo.';

export interface OpcionesDeMensaje {
  /**
   * Los casos propios de una pantalla, que reemplazan al mensaje común (p. ej. el 401 "ciego" del login).
   * `null` = no mostrar nada para ese código.
   */
  porCodigo?: Partial<Record<number, string | null>>;
  /** Lo que se muestra si el backend no explicó nada (sin `detail` ni mensaje común), en vez del genérico. */
  generico?: string;
}

/**
 * El mensaje que ve la persona, o `null` si no hay que mostrar nada: un 401 llega cuando la sesión ya se cerró
 * (RF-02 no pudo renovarla) y el login ya avisa que venció.
 */
export function mensajeDeError(error: unknown, opciones: OpcionesDeMensaje = {}): string | null {
  const { porCodigo = {}, generico = GENERICO } = opciones;
  if (!(error instanceof ErrorApi)) {
    console.error(error); // un fallo propio (no del backend): se registra y se muestra el genérico
    return generico;
  }
  if (error.status in porCodigo) return porCodigo[error.status] ?? null;
  if (error.status === 401) return null;
  return error.problema?.detail || POR_CODIGO[error.status] || generico;
}

/** Sin red o error del servidor: lo único que puede cambiar al reintentar (un 403 o un 404 no cambia). */
export function esErrorTransitorio(error: unknown): boolean {
  return error instanceof ErrorApi && (error.status === 0 || error.status >= 500);
}

/** RN-73 y duplicados: lo que hay en pantalla puede estar viejo. */
export function esConflicto(error: unknown): boolean {
  return error instanceof ErrorApi && error.status === 409;
}

/**
 * Muestra el error en un formulario de React Hook Form (/diseno-ui):
 *  - 400 con `errors` → cada mensaje junto a su campo. Las claves del backend se comparan sin mayúsculas y sin el
 *    prefijo "$." de System.Text.Json ("Email", "$.email" → `email`; "Items[0].Cantidad" → `items.0.cantidad`).
 *  - Lo que no corresponde a un campo del formulario, y todo otro error → error general (`root`).
 * `campos`: los campos del formulario que el backend puede nombrar.
 */
export function mostrarEnFormulario<T extends FieldValues>(
  error: unknown,
  setError: UseFormSetError<T>,
  campos: readonly Path<T>[],
  opciones: OpcionesDeMensaje = {},
): void {
  const errores =
    error instanceof ErrorApi && error.status === 400 ? error.problema?.errors : undefined;
  let marcados = 0;
  let sinCampo: string | undefined;

  for (const [clave, mensajes] of Object.entries(errores ?? {})) {
    const mensaje = mensajes[0];
    if (!mensaje) continue;
    const campo = campos.find((c) => c.toLowerCase() === normalizarClave(clave));
    if (campo) {
      setError(campo, { message: mensaje });
      marcados++;
    } else {
      sinCampo ??= mensaje;
    }
  }
  if (marcados > 0 && !sinCampo) return;

  const mensaje = sinCampo ?? mensajeDeError(error, opciones);
  if (mensaje) setError('root', { message: mensaje });
}

function normalizarClave(clave: string): string {
  return clave
    .replace(/^\$\./, '')
    .replace(/\[(\d+)\]/g, '.$1')
    .toLowerCase();
}

/**
 * `meta` de las mutaciones (TanStack Query). `errorEnPantalla: true` = la pantalla muestra el error ella misma
 * (en el formulario o en un aviso), así que el toast global de app/query-client.ts no lo repite.
 */
export type MetaDeMutacion = { errorEnPantalla?: boolean };

declare module '@tanstack/react-query' {
  interface Register {
    mutationMeta: MetaDeMutacion;
  }
}
