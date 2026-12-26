import {
  ArrowLeftRight,
  CircleUserRound,
  Ellipsis,
  LogOut,
  Store,
  UtensilsCrossed,
} from 'lucide-react';
import { Link, NavLink, Outlet, useLocation } from 'react-router';
import { cn } from '@/compartido/utils';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { useSalir, useSesion } from '@/features/auth';
import { ImpresoraDeComandas } from '@/features/salon';
import { useSeccionesVisibles, type Seccion } from './secciones';

/** En la barra inferior caben 5 ítems táctiles; con más, 4 + "Más". */
const MAXIMO_BARRA = 5;

/**
 * PA-03 (b): el armazón de la app con sesión. Cabecera arriba; menú lateral en escritorio (xl, ≥1280 px) y barra
 * inferior en tablet y móvil (al alcance del pulgar). El ítem activo va en ciruela claro (secundario, /diseno-ui).
 */
export function Layout() {
  return (
    <div className="min-h-dvh bg-background">
      <Cabecera />
      <div className="xl:flex">
        <MenuLateral />
        <div className="min-w-0 flex-1 pb-20 xl:pb-0">
          <Outlet />
        </div>
      </div>
      <BarraInferior />
      <ImpresoraDeComandas />
    </div>
  );
}

function Cabecera() {
  const sesion = useSesion();
  const salida = useSalir();
  if (!sesion?.local) return null;
  const puedeCambiarLocal = sesion.esSuperAdmin || sesion.localesDisponibles.length > 1;

  return (
    <header className="sticky top-0 z-40 flex h-14 items-center gap-3 border-b bg-card px-4">
      <Link to="/" className="flex items-center gap-2 font-semibold text-primary">
        <UtensilsCrossed className="size-5" aria-hidden />
        <span className="hidden sm:inline">RestSistem</span>
      </Link>

      <div className="flex min-w-0 items-center gap-2 border-l pl-3 text-sm">
        <Store className="size-4 shrink-0 text-muted-foreground" aria-hidden />
        <span className="truncate font-medium">{sesion.local.nombre}</span>
        <span className="hidden truncate text-muted-foreground md:inline">
          · {sesion.local.rol ?? 'Super admin'}
        </span>
      </div>

      <div className="ml-auto flex items-center gap-1">
        {/* PA-37: en pantallas angostas queda el icono; el nombre accesible incluye siempre el de la persona. */}
        <Button asChild variant="ghost" size="sm" className="h-10">
          <Link to="/mi-cuenta" aria-label={`Mi cuenta: ${sesion.usuario.nombre}`}>
            <CircleUserRound aria-hidden />
            <span className="hidden lg:inline">{sesion.usuario.nombre}</span>
          </Link>
        </Button>
        {puedeCambiarLocal && (
          <Button asChild variant="ghost" size="sm" className="h-10">
            <Link to="/elegir-local" aria-label="Cambiar de local">
              <ArrowLeftRight aria-hidden />
              <span className="hidden lg:inline">Cambiar local</span>
            </Link>
          </Button>
        )}
        {/* PA-04: cierra aquí y en las otras pestañas, vacía la caché y revoca el token en el servidor. El login no
            recordará esta página (la siguiente persona empieza en el inicio). */}
        <Button
          variant="ghost"
          size="sm"
          className="h-10"
          disabled={salida.isPending}
          onClick={() => salida.mutate()}
          aria-label="Cerrar sesión"
        >
          <LogOut aria-hidden />
          <span className="hidden lg:inline">Cerrar sesión</span>
        </Button>
      </div>
    </header>
  );
}

const claseItem = ({ isActive }: { isActive: boolean }) =>
  cn(
    'flex items-center gap-3 rounded-md px-3 text-sm transition-colors',
    isActive
      ? 'bg-secondary font-medium text-secondary-foreground'
      : 'text-foreground hover:bg-accent hover:text-accent-foreground',
  );

function MenuLateral() {
  const secciones = useSeccionesVisibles();
  return (
    <nav
      aria-label="Menú principal"
      className="hidden w-60 shrink-0 overflow-y-auto border-r p-3 xl:sticky xl:top-14 xl:block xl:h-[calc(100dvh-3.5rem)]"
    >
      <ul className="space-y-1">
        {secciones.map((s) => (
          <li key={s.ruta}>
            <NavLink to={s.ruta} end={s.ruta === '/'} className={(e) => cn(claseItem(e), 'h-11')}>
              <s.icono className="size-4 shrink-0" aria-hidden />
              {s.etiqueta}
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  );
}

function BarraInferior() {
  const secciones = useSeccionesVisibles();
  const { pathname } = useLocation();
  const desbordan = secciones.length > MAXIMO_BARRA;
  const fijas = desbordan ? secciones.slice(0, MAXIMO_BARRA - 1) : secciones;
  const enMas = desbordan ? secciones.slice(MAXIMO_BARRA - 1) : [];
  const masActivo = enMas.some((s) => estaEn(pathname, s));

  const claseBarra = (activo: boolean) =>
    cn(
      'flex h-16 flex-1 flex-col items-center justify-center gap-1 rounded-md text-xs',
      activo ? 'bg-secondary font-medium text-secondary-foreground' : 'text-muted-foreground',
    );

  return (
    <nav
      aria-label="Menú inferior"
      className="fixed inset-x-0 bottom-0 z-40 border-t bg-card px-2 py-1 xl:hidden"
    >
      <ul className="flex gap-1">
        {fijas.map((s) => (
          <li key={s.ruta} className="flex flex-1">
            <NavLink
              to={s.ruta}
              end={s.ruta === '/'}
              className={({ isActive }) => claseBarra(isActive)}
            >
              <s.icono className="size-5" aria-hidden />
              {s.etiqueta}
            </NavLink>
          </li>
        ))}
        {desbordan && (
          <li className="flex flex-1">
            <DropdownMenu>
              <DropdownMenuTrigger className={claseBarra(masActivo)} aria-label="Más secciones">
                <Ellipsis className="size-5" aria-hidden />
                Más
              </DropdownMenuTrigger>
              <DropdownMenuContent side="top" align="end">
                {enMas.map((s) => (
                  <DropdownMenuItem key={s.ruta} asChild>
                    <NavLink
                      to={s.ruta}
                      className={({ isActive }) =>
                        isActive ? 'bg-secondary font-medium text-secondary-foreground' : ''
                      }
                    >
                      <s.icono aria-hidden />
                      {s.etiqueta}
                    </NavLink>
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
          </li>
        )}
      </ul>
    </nav>
  );
}

function estaEn(pathname: string, seccion: Seccion) {
  return pathname === seccion.ruta || pathname.startsWith(`${seccion.ruta}/`);
}
