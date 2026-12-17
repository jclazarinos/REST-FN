import { useSesion } from '@/features/auth';

/** Inicio. El acceso (sesión y local) lo decide <RutaProtegida> en app/rutas.tsx; PA-03 (b) trae el layout y el menú. */
export function InicioPagina() {
  const sesion = useSesion();
  if (!sesion?.local) return null; // fuera del guard no se muestra nada

  return (
    <main className="mx-auto max-w-3xl space-y-2 p-6">
      <h1 className="text-2xl font-semibold">Hola, {sesion.usuario.nombre}</h1>
      <p className="text-muted-foreground">
        {sesion.local.nombre}
        {sesion.local.rol ? ` · ${sesion.local.rol}` : ''}
      </p>
      <p className="text-sm text-muted-foreground">El menú y las secciones llegan con PA-03.</p>
    </main>
  );
}
