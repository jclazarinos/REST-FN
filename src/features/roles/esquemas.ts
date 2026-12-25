import { z } from 'zod';
import type { PermisoDto, RolDto } from '@/api/generado/modelos';
import {
  postApiRolesBodyDescripcionMax,
  postApiRolesBodyNombreMax,
  postApiRolesBodyNombreMin,
} from '@/api/generado/zod/roles/roles.zod';

export const esquemaRol = z.object({
  nombre: z
    .string()
    .trim()
    .min(
      postApiRolesBodyNombreMin,
      `Escribe un nombre de ${postApiRolesBodyNombreMin} letras o más.`,
    )
    .max(postApiRolesBodyNombreMax, `Hasta ${postApiRolesBodyNombreMax} caracteres.`),
  descripcion: z
    .string()
    .trim()
    .max(postApiRolesBodyDescripcionMax, `Hasta ${postApiRolesBodyDescripcionMax} caracteres.`),
  permisos: z.array(z.string()),
});
export type ValoresRol = z.output<typeof esquemaRol>;

/** Siempre en el mismo orden: marcar y desmarcar deja el formulario como estaba. */
export const ordenar = (codigos: readonly string[]) => [...codigos].sort();

/** Lo que se escribe en el formulario a partir de un rol (null: uno nuevo). */
export const escritoDe = (rol: RolDto | null): ValoresRol => ({
  nombre: rol?.nombre ?? '',
  descripcion: rol?.descripcion ?? '',
  permisos: ordenar(rol?.permisos ?? []),
});

/** El cuerpo del POST y del PUT (que además lleva la versión). */
export const cuerpoDe = (v: ValoresRol) => ({ ...v, descripcion: v.descripcion || null });

/** Lo que se agrega y lo que se quita, en el orden del catálogo. */
export function diferencia(
  catalogo: PermisoDto[],
  antes: readonly string[],
  despues: readonly string[],
) {
  return {
    agregados: catalogo.filter((p) => despues.includes(p.codigo) && !antes.includes(p.codigo)),
    quitados: catalogo.filter((p) => antes.includes(p.codigo) && !despues.includes(p.codigo)),
  };
}
