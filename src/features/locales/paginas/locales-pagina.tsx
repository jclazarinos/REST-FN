import { keepPreviousData } from '@tanstack/react-query';
import { ArrowLeft, ChevronRight, Plus } from 'lucide-react';
import { Link } from 'react-router';
import { useGetApiLocales } from '@/api/generado/endpoints/locales/locales';
import type { LocalDto } from '@/api/generado/modelos';
import { getApiLocalesQueryBuscarMax } from '@/api/generado/zod/locales/locales.zod';
import { falloLaCarga } from '@/compartido/consulta';
import { useFiltrosUrl } from '@/compartido/filtros-url';
import { cn } from '@/compartido/utils';
import { Buscador } from '@/components/buscador';
import { EstadoDeError } from '@/components/estado-de-error';
import { Paginas } from '@/components/paginas';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';

export const TAMANO_PAGINA = 20;

/**
 * PA-25 · Ruta /administracion/locales (locales.gestionar). Las sedes, por nombre: GET /api/locales paginado en el
 * servidor (CU-06). Búsqueda, filtro y página van en la URL (?buscar=lar&activos=1&pagina=2) y reemplazan la entrada del
 * historial: "atrás" sale de la lista en vez de deshacer letra por letra.
 */
export function LocalesPagina() {
  const { leer, pagina, cambiar, irAPagina } = useFiltrosUrl<'buscar' | 'activos'>();
  const buscar = leer('buscar');
  const soloActivos = leer('activos') === '1';

  const locales = useGetApiLocales(
    {
      Pagina: pagina,
      Tamano: TAMANO_PAGINA,
      ...(buscar && { Buscar: buscar }),
      ...(soloActivos && { SoloActivos: true }),
    },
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
        <h1 className="flex-1 text-2xl font-semibold">Locales</h1>
        <Button asChild>
          <Link to="/administracion/locales/nuevo">
            <Plus aria-hidden />
            Nuevo local
          </Link>
        </Button>
      </header>

      <div className="flex flex-wrap items-end gap-3">
        <Buscador
          etiqueta="Buscar por nombre o dirección"
          maxLength={getApiLocalesQueryBuscarMax}
          valor={buscar}
          onBuscar={(texto) => cambiar('buscar', texto)}
        />
        <Button
          variant={soloActivos ? 'secondary' : 'outline'}
          aria-pressed={soloActivos}
          className={cn(soloActivos && 'border border-secondary')}
          onClick={() => cambiar('activos', soloActivos ? '' : '1')}
        >
          Solo activos
        </Button>
      </div>

      {locales.isPending ? (
        <div className="grid gap-3" aria-label="Cargando locales" role="status">
          {[1, 2, 3].map((n) => (
            <Skeleton key={n} className="h-20" />
          ))}
        </div>
      ) : falloLaCarga(locales) ? (
        <EstadoDeError error={locales.error} onReintentar={() => void locales.refetch()} />
      ) : locales.data.items.length === 0 ? (
        <p className="rounded-lg border bg-card p-6 text-center text-muted-foreground">
          {buscar
            ? `Ningún local coincide con "${buscar}".`
            : pagina > 1
              ? 'No hay más locales en esta página.'
              : soloActivos
                ? 'No hay locales activos.'
                : 'Aún no hay locales. Crea el primero con "Nuevo local".'}
        </p>
      ) : (
        <ul
          aria-label="Locales"
          aria-busy={locales.isPlaceholderData}
          className={cn('grid gap-3 transition-opacity', locales.isPlaceholderData && 'opacity-60')}
        >
          {locales.data.items.map((l) => (
            <FilaLocal key={l.id} local={l} />
          ))}
        </ul>
      )}

      {locales.data && (
        <Paginas
          pagina={pagina}
          total={locales.data.total}
          tamano={TAMANO_PAGINA}
          onIr={irAPagina}
        />
      )}
    </main>
  );
}

function FilaLocal({ local }: { local: LocalDto }) {
  return (
    <li>
      <Link
        to={`/administracion/locales/${local.id}`}
        className="flex min-h-20 items-center gap-4 rounded-lg border bg-card p-4 transition-colors outline-none hover:border-primary focus-visible:ring-[3px] focus-visible:ring-ring/50"
      >
        <span className="min-w-0 flex-1">
          <span className="block font-medium">{local.nombre}</span>{' '}
          <span className="block text-sm text-muted-foreground">{local.direccion}</span>
        </span>{' '}
        <span className="flex flex-wrap justify-end gap-2">
          {!local.activo && <Badge variant="destructive">Inactivo</Badge>}{' '}
          {local.deliveryHabilitado && <Badge variant="secondary">Delivery</Badge>}{' '}
          {local.reservasHabilitadas && <Badge variant="secondary">Reservas</Badge>}
        </span>
        <ChevronRight className="size-5 shrink-0 text-muted-foreground" aria-hidden />
      </Link>
    </li>
  );
}
