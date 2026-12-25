import { ArrowLeft, ChevronRight, Plus } from 'lucide-react';
import { Link } from 'react-router';
import { useGetApiRoles } from '@/api/generado/endpoints/roles/roles';
import type { RolDto } from '@/api/generado/modelos';
import { falloLaCarga } from '@/compartido/consulta';
import { EstadoDeError } from '@/components/estado-de-error';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { contarAsignaciones, contarPermisos } from '../textos';

/** PA-52 · Ruta /administracion/roles (roles.gestionar, CU-07). Son pocos: el backend los devuelve todos, por nombre. */
export function RolesPagina() {
  const roles = useGetApiRoles({ query: { staleTime: 0 } });

  return (
    <main className="mx-auto max-w-4xl space-y-6 p-4 sm:p-6">
      <header className="flex flex-wrap items-center gap-3">
        <Button asChild variant="ghost" size="icon" aria-label="Volver a Administración">
          <Link to="/administracion">
            <ArrowLeft aria-hidden />
          </Link>
        </Button>
        <h1 className="flex-1 text-2xl font-semibold">Roles y permisos</h1>
        <Button asChild>
          <Link to="/administracion/roles/nuevo">
            <Plus aria-hidden />
            Nuevo rol
          </Link>
        </Button>
      </header>
      <p className="text-sm text-muted-foreground">
        Un rol vale en todas las sedes. A cada persona se le da el suyo, por local, en Personal.
      </p>

      {roles.isPending ? (
        <div className="grid gap-3" aria-label="Cargando roles" role="status">
          {[1, 2, 3].map((n) => (
            <Skeleton key={n} className="h-20" />
          ))}
        </div>
      ) : falloLaCarga(roles) ? (
        <EstadoDeError error={roles.error} onReintentar={() => void roles.refetch()} />
      ) : roles.data.length === 0 ? (
        <p className="rounded-lg border bg-card p-6 text-center text-muted-foreground">
          Aún no hay roles. Crea el primero con "Nuevo rol".
        </p>
      ) : (
        <ul aria-label="Roles" className="grid gap-3">
          {roles.data.map((r) => (
            <FilaRol key={r.id} rol={r} />
          ))}
        </ul>
      )}
    </main>
  );
}

function FilaRol({ rol }: { rol: RolDto }) {
  return (
    <li>
      <Link
        to={`/administracion/roles/${rol.id}`}
        className="flex min-h-20 items-center gap-4 rounded-lg border bg-card p-4 transition-colors outline-none hover:border-primary focus-visible:ring-[3px] focus-visible:ring-ring/50"
      >
        <span className="min-w-0 flex-1">
          <span className="block font-medium break-words">{rol.nombre}</span>{' '}
          {rol.descripcion && (
            <span className="block text-sm break-words text-muted-foreground">
              {rol.descripcion}
            </span>
          )}{' '}
          <span className="block text-sm text-muted-foreground">
            {contarPermisos(rol.permisos.length)} · {contarAsignaciones(rol.asignaciones)}
          </span>
        </span>{' '}
        {rol.esSistema && <Badge variant="secondary">Rol base</Badge>}
        <ChevronRight className="size-5 shrink-0 text-muted-foreground" aria-hidden />
      </Link>
    </li>
  );
}
