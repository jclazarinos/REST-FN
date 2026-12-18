import { useQuery } from '@tanstack/react-query';
import { LoaderCircle, ShieldX, WifiOff } from 'lucide-react';
import type { ReactNode } from 'react';
import { Link, Navigate, Outlet, useLocation } from 'react-router';
import type { Permiso } from '@/compartido/permisos';
import { Button } from '@/components/ui/button';
import { tieneAlguno } from './permisos';
import { renovarSesion } from './renovacion';
import { fueCierreVoluntario, refreshToken, sesionVencio, useSesion } from './sesion';

/** Lo que el guard le pasa al login en el `state` de la navegación. */
export interface EstadoLogin {
  desde?: string;
  vencida?: boolean;
}

interface Props {
  /**
   * Permiso que exige la ruta (el mismo que el backend exige en su endpoint), o una lista: basta con uno.
   * Sin él (o lista vacía), basta la sesión.
   */
  permiso?: Permiso | readonly Permiso[];
  /** false solo para /elegir-local: la sesión todavía no tiene local. */
  requiereLocal?: boolean;
  /** Sin hijos, protege las rutas anidadas (<Outlet />). */
  children?: ReactNode;
}

/**
 * PA-03 · RF-03: guard compartido de las rutas.
 *  - Sin sesión en memoria pero con refresh token (recargó la página): la recupera canjeándolo (RF-02).
 *  - Sin sesión → /login (recordando a dónde iba si venció, no si salió). Sin local → /elegir-local. Sin permiso → 403.
 */
export function RutaProtegida({ permiso, requiereLocal = true, children }: Props) {
  const sesion = useSesion();
  const ubicacion = useLocation();
  const recuperar = !sesion && refreshToken() !== null;
  const recuperacion = useQuery({
    queryKey: ['auth', 'recuperar-sesion'],
    queryFn: () => renovarSesion(null), // sin access token en memoria, "renovar" es recuperar
    enabled: recuperar,
    retry: false,
    gcTime: 0,
  });

  if (!sesion) {
    // Se lee `status` a propósito: useQuery solo vuelve a pintar si cambia algo que el componente leyó, y si la
    // recuperación termina "fallida" ni la sesión (null → null) ni isError cambian; sin esto se quedaría cargando.
    if (recuperar) {
      return recuperacion.status === 'error' ? (
        <SinConexion onReintentar={() => void recuperacion.refetch()} />
      ) : (
        <RecuperandoSesion />
      );
    }
    // Recordar el origen solo si la sesión venció; si la persona salió, el siguiente login empieza en el inicio.
    // `vencida`: había una sesión y se cerró sola (refresh o cambiar-local con 401): el login lo avisa.
    const estado: EstadoLogin | null = fueCierreVoluntario()
      ? null
      : { desde: ubicacion.pathname + ubicacion.search, vencida: sesionVencio() };
    return <Navigate to="/login" replace state={estado} />;
  }
  if (requiereLocal && !sesion.local) {
    return <Navigate to="/elegir-local" replace />;
  }
  const exigidos = permiso === undefined ? [] : typeof permiso === 'string' ? [permiso] : permiso;
  if (exigidos.length > 0 && !tieneAlguno(sesion, exigidos)) {
    return <SinPermiso />;
  }
  return children ?? <Outlet />;
}

function Centrado({ children }: { children: ReactNode }) {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-4 p-6 text-center">
      {children}
    </main>
  );
}

function RecuperandoSesion() {
  return (
    <Centrado>
      <LoaderCircle className="size-8 text-primary motion-safe:animate-spin" aria-hidden />
      <p role="status" className="text-muted-foreground">
        Recuperando tu sesión…
      </p>
    </Centrado>
  );
}

function SinConexion({ onReintentar }: { onReintentar: () => void }) {
  return (
    <Centrado>
      <WifiOff className="size-8 text-muted-foreground" aria-hidden />
      <h1 className="text-2xl font-semibold">No hay conexión con el servidor</h1>
      <p className="text-muted-foreground">
        Tu sesión sigue guardada. Revisa la red e inténtalo de nuevo.
      </p>
      <Button onClick={onReintentar}>Reintentar</Button>
    </Centrado>
  );
}

/** 403 en el lugar (la URL no cambia). El backend es el guardián: esto solo evita mostrar lo que respondería 403. */
export function SinPermiso() {
  return (
    <Centrado>
      <ShieldX className="size-8 text-muted-foreground" aria-hidden />
      <h1 className="text-2xl font-semibold">No tienes permiso para ver esta sección</h1>
      <p className="text-muted-foreground">
        Si lo necesitas para tu trabajo, pídeselo al administrador de tu local.
      </p>
      <Button asChild variant="outline">
        <Link to="/">Volver al inicio</Link>
      </Button>
    </Centrado>
  );
}
