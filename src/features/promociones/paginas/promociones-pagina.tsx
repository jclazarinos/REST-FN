import { keepPreviousData } from '@tanstack/react-query';
import { ChevronRight, Plus } from 'lucide-react';
import { Link } from 'react-router';
import { useGetApiPromociones } from '@/api/generado/endpoints/promociones/promociones';
import type { PromocionDto, SituacionPromocion } from '@/api/generado/modelos';
import { getApiPromocionesQueryBuscarMax } from '@/api/generado/zod/promociones/promociones.zod';
import { falloLaCarga } from '@/compartido/consulta';
import { useFiltrosUrl } from '@/compartido/filtros-url';
import { cn } from '@/compartido/utils';
import { Buscador } from '@/components/buscador';
import { Campo } from '@/components/campo';
import { EstadoDeError } from '@/components/estado-de-error';
import { FiltroOpciones } from '@/components/filtro-opciones';
import { Paginas } from '@/components/paginas';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Selector } from '@/components/ui/selector';
import { Skeleton } from '@/components/ui/skeleton';
import { useSesion } from '@/features/auth';
import { TEXTO_PUBLICO, textoDescuento, textoVigencia, VARIANTE_SITUACION } from '../textos';

const TAMANO_PAGINA = 20;

const SITUACIONES: { valor: string; texto: string; situacion?: SituacionPromocion }[] = [
  { valor: '', texto: 'Todas' },
  { valor: 'vigentes', texto: 'Vigentes', situacion: 'Vigente' },
  { valor: 'programadas', texto: 'Programadas', situacion: 'Programada' },
  { valor: 'vencidas', texto: 'Vencidas', situacion: 'Vencida' },
  { valor: 'inactivas', texto: 'Inactivas', situacion: 'Inactiva' },
];

/**
 * PA-42 · Ruta /promociones (promociones.gestionar). El catálogo de todos los locales: GET /api/promociones (CU-40)
 * paginado, con los filtros en la URL. Se pide siempre al abrir (staleTime 0): la situación cambia con el día (RN-141).
 */
export function PromocionesPagina() {
  const { leer, pagina, cambiar, irAPagina } = useFiltrosUrl<'buscar' | 'local' | 'situacion'>();
  const locales = useSesion()?.localesDisponibles ?? [];
  const buscar = leer('buscar');
  const local = locales.find((l) => l.id === leer('local'));
  const opcion = SITUACIONES.find((s) => s.valor === leer('situacion')) ?? SITUACIONES[0]!;

  const promociones = useGetApiPromociones(
    {
      Pagina: pagina,
      Tamano: TAMANO_PAGINA,
      ...(buscar && { Buscar: buscar }),
      ...(local && { LocalId: local.id }),
      ...(opcion.situacion && { Situacion: opcion.situacion }),
    },
    { query: { placeholderData: keepPreviousData, staleTime: 0 } },
  );
  const conFiltros = !!(buscar || local || opcion.situacion);

  return (
    <main className="mx-auto max-w-4xl space-y-6 p-4 sm:p-6">
      <header className="flex flex-wrap items-center gap-3">
        <h1 className="flex-1 text-2xl font-semibold">Promociones</h1>
        <Button asChild>
          <Link to="/promociones/nueva">
            <Plus aria-hidden />
            Nueva promoción
          </Link>
        </Button>
      </header>

      <div className="space-y-4">
        <div className="flex flex-wrap items-end gap-4">
          <Buscador
            etiqueta="Buscar por nombre"
            maxLength={getApiPromocionesQueryBuscarMax}
            valor={buscar}
            onBuscar={(texto) => cambiar('buscar', texto)}
          />
          {locales.length > 1 && (
            <div className="w-full sm:w-56">
              <Campo etiqueta="Local">
                {(control) => (
                  <Selector
                    {...control}
                    value={local?.id ?? ''}
                    onChange={(e) => cambiar('local', e.target.value)}
                  >
                    <option value="">Todos</option>
                    {locales.map((l) => (
                      <option key={l.id} value={l.id}>
                        {l.nombre}
                      </option>
                    ))}
                  </Selector>
                )}
              </Campo>
            </div>
          )}
        </div>
        <FiltroOpciones
          etiqueta="Filtrar por situación"
          opciones={SITUACIONES}
          valor={opcion.valor}
          onCambiar={(valor) => cambiar('situacion', valor)}
        />
      </div>

      {promociones.isPending ? (
        <div className="grid gap-3" aria-label="Cargando promociones" role="status">
          {[1, 2, 3].map((n) => (
            <Skeleton key={n} className="h-24" />
          ))}
        </div>
      ) : falloLaCarga(promociones) ? (
        <EstadoDeError error={promociones.error} onReintentar={() => void promociones.refetch()} />
      ) : promociones.data.items.length === 0 ? (
        <p className="rounded-lg border bg-card p-6 text-center text-muted-foreground">
          {conFiltros
            ? 'Ninguna promoción coincide con esos filtros.'
            : pagina > 1
              ? 'No hay más promociones en esta página.'
              : 'Aún no hay promociones. Crea la primera con "Nueva promoción".'}
        </p>
      ) : (
        <ul
          aria-label="Promociones"
          aria-busy={promociones.isPlaceholderData}
          className={cn(
            'grid gap-3 transition-opacity',
            promociones.isPlaceholderData && 'opacity-60',
          )}
        >
          {promociones.data.items.map((p) => (
            <FilaPromocion key={p.id} promocion={p} />
          ))}
        </ul>
      )}

      {promociones.data && (
        <Paginas
          pagina={pagina}
          total={promociones.data.total}
          tamano={TAMANO_PAGINA}
          onIr={irAPagina}
        />
      )}
    </main>
  );
}

function FilaPromocion({ promocion: p }: { promocion: PromocionDto }) {
  return (
    <li>
      <Link
        to={`/promociones/${p.id}`}
        className="flex min-h-24 items-center gap-4 rounded-lg border bg-card p-4 transition-colors outline-none hover:border-primary focus-visible:ring-[3px] focus-visible:ring-ring/50"
      >
        <span className="min-w-0 flex-1 text-sm break-words text-muted-foreground">
          <span className="block text-base font-medium text-foreground">{p.nombre}</span>{' '}
          <span className="block">
            {textoVigencia(p)} · Para {TEXTO_PUBLICO[p.dirigidaA].toLowerCase()}
          </span>{' '}
          <span className="block">
            {p.sedes.length > 3
              ? `En ${p.sedes.length} locales`
              : p.sedes.map((s) => s.nombre).join(', ')}
          </span>
        </span>{' '}
        <span className="flex shrink-0 flex-col items-end gap-1">
          <span className="font-semibold tabular-nums">
            {textoDescuento(p.tipoDescuento, p.valor)}
          </span>{' '}
          <Badge variant={VARIANTE_SITUACION[p.situacion]}>{p.situacion}</Badge>
        </span>
        <ChevronRight className="size-5 shrink-0 text-muted-foreground" aria-hidden />
      </Link>
    </li>
  );
}
