import { keepPreviousData } from '@tanstack/react-query';
import { ArrowLeft, ChevronRight, Plus } from 'lucide-react';
import { Link } from 'react-router';
import { useGetApiUsuarios } from '@/api/generado/endpoints/usuarios/usuarios';
import type { UsuarioDetalleDto } from '@/api/generado/modelos';
import { getApiUsuariosQueryBuscarMax } from '@/api/generado/zod/usuarios/usuarios.zod';
import { falloLaCarga } from '@/compartido/consulta';
import { useFiltrosUrl } from '@/compartido/filtros-url';
import { cn } from '@/compartido/utils';
import { Buscador } from '@/components/buscador';
import { EstadoDeError } from '@/components/estado-de-error';
import { Paginas } from '@/components/paginas';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { useSesion } from '@/features/auth';

const TAMANO_PAGINA = 20;

/**
 * PA-35 · Ruta /administracion/personal (usuarios.gestionar). GET /api/usuarios (CU-08), por nombre y paginado en el
 * servidor; la búsqueda y la página van en la URL. El backend limita el alcance (RN-08): el administrador de un local ve
 * a su personal con el rol que tiene allí; el super admin, a todos con cada local y su rol.
 */
export function PersonalPagina() {
  const { leer, pagina, cambiar, irAPagina } = useFiltrosUrl<'buscar'>();
  const buscar = leer('buscar');
  const conLocales = useSesion()?.esSuperAdmin ?? false;

  const personal = useGetApiUsuarios(
    { Pagina: pagina, Tamano: TAMANO_PAGINA, ...(buscar && { Buscar: buscar }) },
    { query: { placeholderData: keepPreviousData } },
  );

  return (
    <main className="mx-auto max-w-4xl space-y-6 p-4 sm:p-6">
      <header className="flex flex-wrap items-center gap-3">
        <Button asChild variant="ghost" size="icon" aria-label="Volver a Administración">
          <Link to="/administracion">
            <ArrowLeft aria-hidden />
          </Link>
        </Button>
        <h1 className="flex-1 text-2xl font-semibold">Personal</h1>
        <Button asChild>
          <Link to="/administracion/personal/nuevo">
            <Plus aria-hidden />
            Agregar persona
          </Link>
        </Button>
      </header>

      <Buscador
        etiqueta="Buscar por nombre o correo"
        maxLength={getApiUsuariosQueryBuscarMax}
        valor={buscar}
        onBuscar={(texto) => cambiar('buscar', texto)}
      />

      {personal.isPending ? (
        <div className="grid gap-3" aria-label="Cargando personal" role="status">
          {[1, 2, 3].map((n) => (
            <Skeleton key={n} className="h-20" />
          ))}
        </div>
      ) : falloLaCarga(personal) ? (
        <EstadoDeError error={personal.error} onReintentar={() => void personal.refetch()} />
      ) : personal.data.items.length === 0 ? (
        <p className="rounded-lg border bg-card p-6 text-center text-muted-foreground">
          {buscar
            ? `Nadie coincide con "${buscar}".`
            : pagina > 1
              ? 'No hay más personas en esta página.'
              : 'Aún no hay nadie. Agrega a la primera persona con "Agregar persona".'}
        </p>
      ) : (
        <ul
          aria-label="Personal"
          aria-busy={personal.isPlaceholderData}
          className={cn(
            'grid gap-3 transition-opacity',
            personal.isPlaceholderData && 'opacity-60',
          )}
        >
          {personal.data.items.map((p) => (
            <FilaPersona key={p.id} persona={p} conLocales={conLocales} />
          ))}
        </ul>
      )}

      {personal.data && (
        <Paginas
          pagina={pagina}
          total={personal.data.total}
          tamano={TAMANO_PAGINA}
          onIr={irAPagina}
        />
      )}
    </main>
  );
}

function FilaPersona({ persona, conLocales }: { persona: UsuarioDetalleDto; conLocales: boolean }) {
  return (
    <li>
      <Link
        to={`/administracion/personal/${persona.id}`}
        className="flex min-h-20 items-center gap-4 rounded-lg border bg-card p-4 transition-colors outline-none hover:border-primary focus-visible:ring-[3px] focus-visible:ring-ring/50"
      >
        <span className="min-w-0 flex-1">
          <span className="block font-medium">{persona.nombre}</span>{' '}
          <span className="block text-sm break-words text-muted-foreground">{persona.email}</span>
        </span>{' '}
        <span className="flex max-w-1/2 flex-wrap justify-end gap-2">
          {!persona.activo && <Badge variant="destructive">Inactiva</Badge>}{' '}
          {persona.esSuperAdmin && <Badge variant="secondary">Super admin</Badge>}{' '}
          {!persona.esSuperAdmin && persona.locales.length === 0 && (
            <Badge variant="apagado">Sin local</Badge>
          )}
          {persona.locales.map((a) => (
            <Badge key={a.localId} variant={a.activo ? 'secondary' : 'apagado'}>
              {conLocales && `${a.local}: `}
              {a.rol}
              {!a.activo && ' (en pausa)'}
            </Badge>
          ))}
        </span>
        <ChevronRight className="size-5 shrink-0 text-muted-foreground" aria-hidden />
      </Link>
    </li>
  );
}
