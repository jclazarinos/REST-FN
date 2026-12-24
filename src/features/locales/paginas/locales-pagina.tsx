import { keepPreviousData } from '@tanstack/react-query';
import { ArrowLeft, ChevronLeft, ChevronRight, Plus } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { useGetApiLocales } from '@/api/generado/endpoints/locales/locales';
import type { LocalDto } from '@/api/generado/modelos';
import { getApiLocalesQueryBuscarMax } from '@/api/generado/zod/locales/locales.zod';
import { falloLaCarga } from '@/compartido/consulta';
import { cn } from '@/compartido/utils';
import { EstadoDeError } from '@/components/estado-de-error';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';

export const TAMANO_PAGINA = 20;
const RETARDO_BUSQUEDA = 300;

/**
 * PA-25 · Ruta /administracion/locales (locales.gestionar). Las sedes, por nombre: GET /api/locales paginado en el
 * servidor (CU-06). Búsqueda, filtro y página van en la URL (?buscar=lar&activos=1&pagina=2) y reemplazan la entrada del
 * historial: "atrás" sale de la lista en vez de deshacer letra por letra.
 */
export function LocalesPagina() {
  const [parametros, setParametros] = useSearchParams();
  const buscar = parametros.get('buscar') ?? '';
  const soloActivos = parametros.get('activos') === '1';
  const pagina = Math.max(1, Number.parseInt(parametros.get('pagina') ?? '', 10) || 1);
  const [texto, setTexto] = useState(buscar);

  // Se busca al dejar de escribir; otra búsqueda empieza en la primera página.
  useEffect(() => {
    const nuevo = texto.trim();
    if (nuevo === buscar) return;
    const espera = setTimeout(() => {
      const siguiente = new URLSearchParams(parametros);
      if (nuevo) siguiente.set('buscar', nuevo);
      else siguiente.delete('buscar');
      siguiente.delete('pagina');
      setParametros(siguiente, { replace: true });
    }, RETARDO_BUSQUEDA);
    return () => clearTimeout(espera);
  }, [texto, buscar, parametros, setParametros]);

  const locales = useGetApiLocales(
    {
      Pagina: pagina,
      Tamano: TAMANO_PAGINA,
      ...(buscar && { Buscar: buscar }),
      ...(soloActivos && { SoloActivos: true }),
    },
    { query: { placeholderData: keepPreviousData } },
  );

  function cambiar(clave: 'activos' | 'pagina', valor: string | null) {
    const siguiente = new URLSearchParams(parametros);
    if (valor) siguiente.set(clave, valor);
    else siguiente.delete(clave);
    if (clave === 'activos') siguiente.delete('pagina');
    setParametros(siguiente, { replace: true });
  }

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
        <div className="min-w-60 flex-1 space-y-2">
          <Label htmlFor="locales-buscar">Buscar por nombre o dirección</Label>
          <Input
            id="locales-buscar"
            type="search"
            autoComplete="off"
            maxLength={getApiLocalesQueryBuscarMax}
            value={texto}
            onChange={(e) => setTexto(e.target.value)}
          />
        </div>
        <Button
          variant={soloActivos ? 'secondary' : 'outline'}
          aria-pressed={soloActivos}
          className={cn(soloActivos && 'border border-secondary')}
          onClick={() => cambiar('activos', soloActivos ? null : '1')}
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

      {locales.data && (locales.data.total > TAMANO_PAGINA || pagina > 1) && (
        <Paginas
          pagina={pagina}
          total={Math.max(1, Math.ceil(locales.data.total / TAMANO_PAGINA))}
          onIr={(n) => cambiar('pagina', n > 1 ? String(n) : null)}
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

function Paginas({
  pagina,
  total,
  onIr,
}: {
  pagina: number;
  total: number;
  onIr: (pagina: number) => void;
}) {
  return (
    <nav aria-label="Páginas" className="flex items-center justify-between gap-3">
      <Button variant="outline" disabled={pagina <= 1} onClick={() => onIr(pagina - 1)}>
        <ChevronLeft aria-hidden />
        Anterior
      </Button>
      <span className="text-sm text-muted-foreground">
        Página {pagina} de {total}
      </span>
      <Button variant="outline" disabled={pagina >= total} onClick={() => onIr(pagina + 1)}>
        Siguiente
        <ChevronRight aria-hidden />
      </Button>
    </nav>
  );
}
