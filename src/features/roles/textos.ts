/**
 * El backend cuenta filas usuario-local: una persona con el mismo rol en dos locales suma 2. Por eso "asignaciones" y no
 * "personas".
 */
export const contarAsignaciones = (n: number) => (n === 1 ? '1 asignación' : `${n} asignaciones`);

export const contarPermisos = (n: number) =>
  n === 0 ? 'Sin permisos' : n === 1 ? '1 permiso' : `${n} permisos`;
