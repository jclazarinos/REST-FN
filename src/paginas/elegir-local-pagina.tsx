import { Navigate } from 'react-router';
import { useSesion } from '@/auth/sesion';

/** Provisional: PA-02 agrega la elección (POST /api/auth/cambiar-local) y el cambio de sede. */
export function ElegirLocalPagina() {
  const sesion = useSesion();
  if (!sesion) return <Navigate to="/login" replace />;

  return (
    <main className="mx-auto max-w-md space-y-4 p-6">
      <h1 className="text-2xl font-semibold">Elige tu local</h1>
      <ul className="divide-y rounded-lg border">
        {sesion.localesDisponibles.map((local) => (
          <li key={local.id} className="flex justify-between px-4 py-3">
            <span>{local.nombre}</span>
            <span className="text-sm text-muted-foreground">{local.rol ?? 'Super admin'}</span>
          </li>
        ))}
      </ul>
      <p className="text-sm text-muted-foreground">La elección de local llega con PA-02.</p>
    </main>
  );
}
