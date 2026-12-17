import { Navigate } from 'react-router';
import { useSesion } from '@/features/auth';

/**
 * Provisional: PA-03 trae el layout (cabecera, menú por permisos) y un guard de rutas compartido.
 * Mientras tanto aplica aquí la misma regla: sin sesión → /login; sin local → /elegir-local.
 */
export function InicioPagina() {
  const sesion = useSesion();
  if (!sesion) return <Navigate to="/login" replace />;
  if (!sesion.local) return <Navigate to="/elegir-local" replace />;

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
