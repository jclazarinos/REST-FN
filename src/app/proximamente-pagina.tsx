import type { Seccion } from './secciones';

/** Sección del menú cuyo módulo aún no se programa (PA-03). Se reemplaza al crear el módulo con /nuevo-feature. */
export function ProximamentePagina({ seccion }: { seccion: Seccion }) {
  return (
    <main className="mx-auto flex max-w-3xl flex-col items-center gap-3 p-10 text-center">
      <seccion.icono className="size-10 text-muted-foreground" aria-hidden />
      <h1 className="text-2xl font-semibold">{seccion.etiqueta}</h1>
      <p className="text-muted-foreground">Esta sección llega pronto.</p>
    </main>
  );
}
