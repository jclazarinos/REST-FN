import { useMutation } from '@tanstack/react-query';
import { Check, LoaderCircle, LogOut, Store } from 'lucide-react';
import { Link, useNavigate } from 'react-router';
import { ErrorApi } from '@/api/error-api';
import type { LocalDisponibleDto } from '@/api/generado/modelos';
import { cn } from '@/compartido/utils';
import { Button } from '@/components/ui/button';
import { cambiarLocal } from '../renovacion';
import { useSalir } from '../salir';
import { useSesion } from '../sesion';

/**
 * PA-02 · Ruta /elegir-local. POST /api/auth/cambiar-local (CU-03), dentro del candado del refresh (ver cambiarLocal).
 * Se llega recién logueado (sin local) o desde la cabecera (con local: ese aparece "Actual").
 * Al terminar va al inicio, donde el menú ya muestra los permisos del local elegido.
 * El acceso lo decide <RutaProtegida requiereLocal={false}> en app/rutas.tsx.
 */
export function ElegirLocalPagina() {
  const sesion = useSesion();
  const navigate = useNavigate();
  const cambio = useMutation({
    mutationFn: cambiarLocal,
    onSuccess: () => navigate('/', { replace: true }),
  });
  const salida = useSalir();

  if (!sesion) return null; // fuera del guard no se muestra nada

  const error = mensajeDeError(cambio.error);
  const sinRed = cambio.error instanceof ErrorApi && cambio.error.status === 0;

  return (
    <main className="mx-auto max-w-lg space-y-6 p-6">
      <header className="space-y-1">
        <h1 className="text-2xl font-semibold">Elige tu local</h1>
        <p className="text-muted-foreground">Hola, {sesion.usuario.nombre}</p>
      </header>

      <ul className="space-y-2">
        {sesion.localesDisponibles.map((local) => (
          <li key={local.id}>
            <BotonLocal
              local={local}
              actual={local.id === sesion.local?.id}
              entrando={cambio.isPending && cambio.variables === local.id}
              deshabilitado={cambio.isPending}
              onElegir={() => cambio.mutate(local.id)}
            />
          </li>
        ))}
      </ul>

      {error && (
        <div
          role="alert"
          className="flex items-center justify-between gap-3 rounded-md border border-destructive bg-card px-3 py-2 text-sm text-destructive"
        >
          <span>{error}</span>
          {sinRed && cambio.variables && (
            <Button
              variant="outline"
              className="text-foreground"
              disabled={cambio.isPending}
              onClick={() => cambio.mutate(cambio.variables)}
            >
              Reintentar
            </Button>
          )}
        </div>
      )}

      <footer className="flex justify-center">
        {sesion.local ? (
          <Button asChild variant="ghost">
            <Link to="/">Volver</Link>
          </Button>
        ) : (
          // Recién logueado y sin local: sin esta salida, quedaría atrapado aquí.
          <Button
            variant="ghost"
            disabled={cambio.isPending || salida.isPending}
            onClick={() => salida.mutate()}
          >
            <LogOut aria-hidden />
            Cerrar sesión
          </Button>
        )}
      </footer>
    </main>
  );
}

interface BotonLocalProps {
  local: LocalDisponibleDto;
  actual: boolean;
  entrando: boolean;
  deshabilitado: boolean;
  onElegir: () => void;
}

/** Toda la fila es el botón (≥ 44 px, tablet). El rol va como etiqueta en ciruela claro (secundario, /diseno-ui). */
function BotonLocal({ local, actual, entrando, deshabilitado, onElegir }: BotonLocalProps) {
  return (
    <button
      type="button"
      onClick={onElegir}
      disabled={actual || deshabilitado}
      aria-current={actual ? 'true' : undefined}
      className={cn(
        'flex min-h-14 w-full items-center gap-3 rounded-lg border bg-card px-4 py-3 text-left transition-colors outline-none',
        'focus-visible:ring-[3px] focus-visible:ring-ring/50',
        'enabled:hover:bg-accent enabled:hover:text-accent-foreground',
        actual && 'border-primary',
        deshabilitado && !actual && !entrando && 'opacity-50',
      )}
    >
      <Store className="size-5 shrink-0 text-primary" aria-hidden />
      <span className="min-w-0 flex-1">
        <span className="block truncate font-medium">{local.nombre}</span>
      </span>
      <span className="rounded-full bg-secondary px-2.5 py-0.5 text-xs font-medium text-secondary-foreground">
        {local.rol ?? 'Super admin'}
      </span>
      {actual && (
        <span className="flex items-center gap-1 text-sm font-medium text-primary">
          <Check className="size-4" aria-hidden />
          Actual
        </span>
      )}
      {entrando && (
        <span className="flex items-center gap-1 text-sm text-muted-foreground">
          <LoaderCircle className="size-4 motion-safe:animate-spin" aria-hidden />
          Entrando…
        </span>
      )}
    </button>
  );
}

/**
 * Errores propios de cambiar de local. El 401 no se muestra: cambiarLocal ya cerró la sesión y las rutas llevan al
 * login, que avisa que venció. El 403 trae el motivo del backend ("No tienes acceso a ese local.").
 */
function mensajeDeError(error: unknown): string | null {
  if (!error) return null;
  if (!(error instanceof ErrorApi)) {
    console.error(error); // un fallo propio (no del backend): se registra y se muestra el genérico
    return 'No se pudo cambiar de local. Inténtalo de nuevo.';
  }
  if (error.status === 401) return null;
  if (error.status === 403) return error.problema?.detail ?? 'No tienes acceso a ese local.';
  if (error.status === 0)
    return 'No hay conexión con el servidor. Revisa tu red e inténtalo de nuevo.';
  return 'No se pudo cambiar de local. Inténtalo de nuevo.';
}
