import { keepPreviousData } from '@tanstack/react-query';
import { ChevronRight } from 'lucide-react';
import { Link } from 'react-router';
import { useGetApiComprobantes } from '@/api/generado/endpoints/comprobantes/comprobantes';
import type {
  ComprobanteResumenDto,
  GetApiComprobantesParams,
  TipoComprobante,
} from '@/api/generado/modelos';
import { getApiComprobantesQueryNumeroRegExp as FORMATO_NUMERO } from '@/api/generado/zod/comprobantes/comprobantes.zod';
import { falloLaCarga } from '@/compartido/consulta';
import { useFiltrosUrl } from '@/compartido/filtros-url';
import { formatearFechaHora, formatearSoles } from '@/compartido/formato';
import { cn } from '@/compartido/utils';
import { Buscador } from '@/components/buscador';
import { Campo } from '@/components/campo';
import { EstadoDeError } from '@/components/estado-de-error';
import { FiltroOpciones } from '@/components/filtro-opciones';
import { Paginas } from '@/components/paginas';
import { Badge } from '@/components/ui/badge';
import { Selector } from '@/components/ui/selector';
import { Skeleton } from '@/components/ui/skeleton';
import { FiltroDia } from '../componentes/filtros';
import { diaValido, situacionDelComprobante, TEXTO_TIPO_COMPROBANTE } from '../estados';

const TAMANO_PAGINA = 20;
const NUMERO_MAXIMO = 14; // SERIE-CORRELATIVO: 4 + guion + 9

/**
 * Estado y SUNAT en una sola elección. Pendientes y Rechazados son solo los Emitidos: los que piden hacer algo (un
 * anulado que SUNAT nunca aceptó ya está resuelto, RN-140).
 */
const SITUACIONES: { valor: string; texto: string; filtro: GetApiComprobantesParams }[] = [
  { valor: '', texto: 'Todos', filtro: {} },
  { valor: 'emitidos', texto: 'Emitidos', filtro: { Estado: 'Emitido' } },
  { valor: 'anulados', texto: 'Anulados', filtro: { Estado: 'Anulado' } },
  {
    valor: 'pendientes',
    texto: 'Pendientes de SUNAT',
    filtro: { Estado: 'Emitido', EstadoSunat: 'Pendiente' },
  },
  {
    valor: 'rechazados',
    texto: 'Rechazados',
    filtro: { Estado: 'Emitido', EstadoSunat: 'Rechazado' },
  },
  { valor: 'bajas', texto: 'Baja pendiente', filtro: { BajaPendiente: true } },
];

const TIPOS = Object.keys(TEXTO_TIPO_COMPROBANTE) as TipoComprobante[];

/**
 * PA-40 · Ruta /comprobantes (comprobantes.emitir o comprobantes.anular). GET /api/comprobantes (CU-49), del más reciente
 * al más antiguo y paginado en el servidor; los filtros van en la URL. Se pide siempre al abrir (staleTime 0): SUNAT y
 * las otras cajas cambian lo que hay.
 */
export function ComprobantesPagina() {
  const { leer, pagina, cambiar, irAPagina } = useFiltrosUrl<
    'fecha' | 'tipo' | 'numero' | 'estado'
  >();
  const fecha = diaValido(leer('fecha'));
  const tipo = TIPOS.find((t) => t === leer('tipo'));
  const numero = leer('numero');
  const situacion = SITUACIONES.find((s) => s.valor === leer('estado')) ?? SITUACIONES[0]!;
  const numeroMalEscrito = !!numero && !FORMATO_NUMERO.test(numero);

  const comprobantes = useGetApiComprobantes(
    {
      Pagina: pagina,
      Tamano: TAMANO_PAGINA,
      ...(fecha && { Fecha: fecha }),
      ...(tipo && { Tipo: tipo }),
      ...(numero && { Numero: numero }),
      ...situacion.filtro,
    },
    { query: { placeholderData: keepPreviousData, staleTime: 0, enabled: !numeroMalEscrito } },
  );
  const conFiltros = !!(fecha || tipo || numero || situacion.valor);

  return (
    <main className="mx-auto max-w-4xl space-y-6 p-4 sm:p-6">
      <h1 className="text-2xl font-semibold">Comprobantes</h1>

      <div className="space-y-4">
        <div className="flex flex-wrap items-end gap-4">
          <Buscador
            etiqueta="Buscar por número (B001-124)"
            maxLength={NUMERO_MAXIMO}
            valor={numero}
            onBuscar={(texto) => cambiar('numero', texto)}
          />
          <FiltroDia valor={fecha ?? ''} onCambiar={(dia) => cambiar('fecha', dia)} />
          <div className="w-44">
            <Campo etiqueta="Tipo">
              {(control) => (
                <Selector
                  {...control}
                  value={tipo ?? ''}
                  onChange={(e) => cambiar('tipo', e.target.value)}
                >
                  <option value="">Todos</option>
                  {TIPOS.map((t) => (
                    <option key={t} value={t}>
                      {TEXTO_TIPO_COMPROBANTE[t]}
                    </option>
                  ))}
                </Selector>
              )}
            </Campo>
          </div>
        </div>
        <FiltroOpciones
          etiqueta="Filtrar por estado"
          opciones={SITUACIONES}
          valor={situacion.valor}
          onCambiar={(valor) => cambiar('estado', valor)}
        />
      </div>

      {numeroMalEscrito ? (
        <p
          role="status"
          className="rounded-lg border bg-card p-6 text-center text-muted-foreground"
        >
          Escribe el número completo: la serie, un guion y el correlativo, como B001-124.
        </p>
      ) : comprobantes.isPending ? (
        <div className="grid gap-3" aria-label="Cargando comprobantes" role="status">
          {[1, 2, 3].map((n) => (
            <Skeleton key={n} className="h-20" />
          ))}
        </div>
      ) : falloLaCarga(comprobantes) ? (
        <EstadoDeError
          error={comprobantes.error}
          onReintentar={() => void comprobantes.refetch()}
        />
      ) : comprobantes.data.items.length === 0 ? (
        <p className="rounded-lg border bg-card p-6 text-center text-muted-foreground">
          {conFiltros
            ? 'Ningún comprobante coincide con esos filtros.'
            : pagina > 1
              ? 'No hay más comprobantes en esta página.'
              : 'Aún no hay comprobantes. Se emiten al cobrar una cuenta.'}
        </p>
      ) : (
        <ul
          aria-label="Comprobantes"
          aria-busy={comprobantes.isPlaceholderData}
          className={cn(
            'grid gap-3 transition-opacity',
            comprobantes.isPlaceholderData && 'opacity-60',
          )}
        >
          {comprobantes.data.items.map((c) => (
            <FilaComprobante key={c.id} comprobante={c} />
          ))}
        </ul>
      )}

      {comprobantes.data && !numeroMalEscrito && (
        <Paginas
          pagina={pagina}
          total={comprobantes.data.total}
          tamano={TAMANO_PAGINA}
          onIr={irAPagina}
        />
      )}
    </main>
  );
}

function FilaComprobante({ comprobante: c }: { comprobante: ComprobanteResumenDto }) {
  const situacion = situacionDelComprobante(c);
  return (
    <li>
      <Link
        to={`/comprobantes/${c.id}`}
        className="flex min-h-20 items-center gap-4 rounded-lg border bg-card p-4 transition-colors outline-none hover:border-primary focus-visible:ring-[3px] focus-visible:ring-ring/50"
      >
        <span className="min-w-0 flex-1">
          <span className="block font-medium">
            {TEXTO_TIPO_COMPROBANTE[c.tipo]} {c.numero}
          </span>{' '}
          <span className="block text-sm break-words text-muted-foreground">
            {formatearFechaHora(c.creadoEn)} · {c.clienteNombre ?? c.clienteNumDoc ?? 'Sin cliente'}
          </span>
        </span>{' '}
        <span className="flex shrink-0 flex-col items-end gap-1">
          <span className="font-medium tabular-nums">{formatearSoles(c.total)}</span>{' '}
          <Badge variant={situacion.variante}>{situacion.texto}</Badge>
        </span>
        <ChevronRight className="size-5 shrink-0 text-muted-foreground" aria-hidden />
      </Link>
    </li>
  );
}
