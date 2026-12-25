import {
  Armchair,
  Building2,
  ChevronRight,
  ShieldCheck,
  Store,
  Users,
  type LucideIcon,
} from 'lucide-react';
import { Link } from 'react-router';
import { Permisos, type Permiso } from '@/compartido/permisos';
import { tienePermiso, useSesion } from '@/features/auth';

interface Acceso {
  ruta: string;
  titulo: string;
  descripcion: string;
  icono: LucideIcon;
  permiso: Permiso;
}

/** Las herramientas de Administración, cada una con el permiso que exige su backend (RF-03). Crece con cada módulo. */
const ACCESOS: Acceso[] = [
  {
    ruta: '/administracion/personal',
    titulo: 'Personal',
    descripcion: 'Quién trabaja aquí, con qué rol, y su acceso.',
    icono: Users,
    permiso: Permisos.UsuariosGestionar,
  },
  {
    ruta: '/administracion/roles',
    titulo: 'Roles y permisos',
    descripcion: 'Qué puede hacer cada rol, en todas las sedes.',
    icono: ShieldCheck,
    permiso: Permisos.RolesGestionar,
  },
  {
    ruta: '/administracion/mesas',
    titulo: 'Mesas',
    descripcion: 'Las mesas de este local: número, personas y zona.',
    icono: Armchair,
    permiso: Permisos.MesasGestionar,
  },
  {
    ruta: '/administracion/locales',
    titulo: 'Locales',
    descripcion: 'Las sedes: sus datos, y si tienen delivery y reservas.',
    icono: Store,
    permiso: Permisos.LocalesGestionar,
  },
  {
    ruta: '/administracion/empresa',
    titulo: 'Empresa emisora',
    descripcion: 'RUC, razón social y domicilio fiscal que llevan las boletas y facturas.',
    icono: Building2,
    permiso: Permisos.LocalesGestionar,
  },
];

/** Sección /administracion (PA-03): los accesos que la sesión puede usar. */
export function AdministracionPagina() {
  const sesion = useSesion();
  const visibles = ACCESOS.filter((a) => tienePermiso(sesion, a.permiso));

  return (
    <main className="mx-auto max-w-3xl space-y-6 p-4 sm:p-6">
      <h1 className="text-2xl font-semibold">Administración</h1>
      {visibles.length > 0 && (
        <ul className="grid gap-3 sm:grid-cols-2">
          {visibles.map((a) => (
            <li key={a.ruta} className="grid">
              <Link
                to={a.ruta}
                className="flex min-h-24 items-center gap-4 rounded-lg border bg-card p-4 transition-colors outline-none hover:border-primary focus-visible:ring-[3px] focus-visible:ring-ring/50"
              >
                <a.icono className="size-8 shrink-0 text-primary" aria-hidden />
                <span className="min-w-0 flex-1">
                  <span className="block font-medium">{a.titulo}</span>
                  <span className="block text-sm text-muted-foreground">{a.descripcion}</span>
                </span>
                <ChevronRight className="size-5 shrink-0 text-muted-foreground" aria-hidden />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
