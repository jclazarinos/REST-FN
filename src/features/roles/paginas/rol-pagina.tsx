import { ArrowLeft, CircleAlert } from 'lucide-react';
import type { ReactNode } from 'react';
import { Link, useParams } from 'react-router';
import { ErrorApi } from '@/api/error-api';
import { useGetApiPermisos, useObtenerRol } from '@/api/generado/endpoints/roles/roles';
import type { PermisoDto } from '@/api/generado/modelos';
import { falloLaCarga } from '@/compartido/consulta';
import type { Permiso } from '@/compartido/permisos';
import { EstadoDeError } from '@/components/estado-de-error';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { tienePermiso, useSesion } from '@/features/auth';
import { EliminarRol } from '../componentes/eliminar-rol';
import { FormularioRol } from '../componentes/formulario-rol';
import { RolSoloLectura } from '../componentes/rol-solo-lectura';

/** PA-53 · Rutas /administracion/roles/nuevo y /administracion/roles/{id} (roles.gestionar, CU-07). */
export function RolPagina() {
  const { rolId } = useParams();
  const catalogo = useGetApiPermisos();
  const titulo = rolId ? 'Rol' : 'Nuevo rol';

  if (catalogo.isPending) return <Cargando titulo={titulo} />;
  if (falloLaCarga(catalogo)) {
    return (
      <Pagina titulo={titulo}>
        <EstadoDeError error={catalogo.error} onReintentar={() => void catalogo.refetch()} />
      </Pagina>
    );
  }
  if (!rolId) {
    return (
      <Pagina titulo={titulo}>
        <FormularioRol rol={null} catalogo={catalogo.data} />
      </Pagina>
    );
  }
  return <EditarRol key={rolId} rolId={rolId} catalogo={catalogo.data} />;
}

function EditarRol({ rolId, catalogo }: { rolId: string; catalogo: PermisoDto[] }) {
  const sesion = useSesion();
  // El PUT reemplaza el rol: se edita siempre sobre lo recién pedido, y volver a la pestaña no lo cambia.
  const consulta = useObtenerRol(rolId, {
    query: { gcTime: 0, staleTime: 0, refetchOnWindowFocus: false },
  });

  if (consulta.isPending) return <Cargando titulo="Rol" />;
  if (falloLaCarga(consulta)) {
    const noExiste = consulta.error instanceof ErrorApi && consulta.error.status === 404;
    return (
      <Pagina titulo="Rol">
        {noExiste ? (
          <div
            role="alert"
            className="flex flex-col items-center gap-3 rounded-lg border border-destructive bg-card p-6 text-center text-destructive"
          >
            <CircleAlert className="size-8" aria-hidden />
            <p>Este rol no existe.</p>
            <Button asChild variant="outline" className="text-foreground">
              <Link to="/administracion/roles">Ver los roles</Link>
            </Button>
          </div>
        ) : (
          <EstadoDeError error={consulta.error} onReintentar={() => void consulta.refetch()} />
        )}
      </Pagina>
    );
  }

  const rol = consulta.data;
  // RN-147: el backend no deja editar ni eliminar un rol con permisos que la sesión no tiene.
  const ajeno = rol.permisos.some((p) => !tienePermiso(sesion, p as Permiso));
  return (
    <Pagina
      titulo={rol.nombre}
      etiqueta={rol.esSistema && <Badge variant="secondary">Rol base</Badge>}
    >
      {ajeno ? (
        <RolSoloLectura rol={rol} catalogo={catalogo} />
      ) : (
        <>
          <FormularioRol rol={rol} catalogo={catalogo} />
          <EliminarRol rol={rol} />
        </>
      )}
    </Pagina>
  );
}

function Cargando({ titulo }: { titulo: string }) {
  return (
    <Pagina titulo={titulo}>
      <Skeleton className="h-128" />
    </Pagina>
  );
}

function Pagina({
  titulo,
  etiqueta,
  children,
}: {
  titulo: string;
  etiqueta?: ReactNode;
  children: ReactNode;
}) {
  return (
    <main className="mx-auto max-w-2xl space-y-6 p-4 sm:p-6">
      <header className="flex items-center gap-3">
        <Button asChild variant="ghost" size="icon" aria-label="Volver a los roles">
          <Link to="/administracion/roles">
            <ArrowLeft aria-hidden />
          </Link>
        </Button>
        <h1 className="min-w-0 flex-1 text-2xl font-semibold break-words">{titulo}</h1>
        {etiqueta}
      </header>
      {children}
    </main>
  );
}
