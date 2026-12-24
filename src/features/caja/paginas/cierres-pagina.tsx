import { keepPreviousData } from '@tanstack/react-query';
import { ArrowLeft, ChevronRight } from 'lucide-react';
import { Link } from 'react-router';
import {
  useGetApiCajaTurnos,
  useGetApiCajaTurnosCajeros,
} from '@/api/generado/endpoints/caja/caja';
import type { TurnoResumenDto } from '@/api/generado/modelos';
import { falloLaCarga } from '@/compartido/consulta';
import { useFiltrosUrl } from '@/compartido/filtros-url';
import { formatearFechaHora, formatearSoles } from '@/compartido/formato';
import { Permisos } from '@/compartido/permisos';
import { cn } from '@/compartido/utils';
import { Campo } from '@/components/campo';
import { EstadoDeError } from '@/components/estado-de-error';
import { FiltroOpciones } from '@/components/filtro-opciones';
import { Paginas } from '@/components/paginas';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Selector } from '@/components/ui/selector';
import { Skeleton } from '@/components/ui/skeleton';
import { useTienePermiso } from '@/features/auth';
import { FiltroDia } from '../componentes/filtros';
import { diaValido, describirDiferencia } from '../estados';

const TAMANO_PAGINA = 20;

type Estado = '' | 'cerrados' | 'abiertos';
const ESTADOS: { valor: Estado; texto: string }[] = [
  { valor: '', texto: 'Todos' },
  { valor: 'cerrados', texto: 'Cerrados' },
  { valor: 'abiertos', texto: 'Abiertos' },
];

/**
 * PA-38 · Ruta /caja/cierres (caja.ver_cierres). GET /api/caja/turnos (CU-31), del más reciente al más antiguo y
 * paginado en el servidor; los filtros van en la URL. Siempre se pide al abrir (staleTime 0): un turno se cierra en otra
 * pantalla y aquí se revisa dinero.
 */
export function CierresPagina() {
  const { leer, pagina, cambiar, irAPagina } = useFiltrosUrl<'fecha' | 'cajero' | 'estado'>();
  const fecha = diaValido(leer('fecha'));
  const cajero = leer('cajero');
  const estado = ESTADOS.find((e) => e.valor === leer('estado'))?.valor ?? '';
  const operaCaja = useTienePermiso(Permisos.CajaOperar);
  const registraPagos = useTienePermiso(Permisos.PagosRegistrar);

  const turnos = useGetApiCajaTurnos(
    {
      Pagina: pagina,
      Tamano: TAMANO_PAGINA,
      ...(fecha && { Fecha: fecha }),
      ...(cajero && { CajeroId: cajero }),
      ...(estado && { Abiertos: estado === 'abiertos' }),
    },
    { query: { placeholderData: keepPreviousData, staleTime: 0 } },
  );
  const cajeros = useGetApiCajaTurnosCajeros();
  const conFiltros = !!(fecha || cajero || estado);

  return (
    <main className="mx-auto max-w-4xl space-y-6 p-4 sm:p-6">
      <header className="flex items-center gap-3">
        {/* Quien solo ve cierres no tiene otra pantalla de Caja a la que volver. */}
        {(operaCaja || registraPagos) && (
          <Button asChild variant="ghost" size="icon" aria-label="Volver a Caja">
            <Link to="/caja">
              <ArrowLeft aria-hidden />
            </Link>
          </Button>
        )}
        <h1 className="text-2xl font-semibold">Cierres del local</h1>
      </header>

      <div className="flex flex-wrap items-end gap-4">
        <FiltroDia valor={fecha ?? ''} onCambiar={(dia) => cambiar('fecha', dia)} />
        <div className="min-w-52 flex-1">
          <Campo etiqueta="Cajero">
            {(control) => (
              <Selector
                {...control}
                value={cajero}
                onChange={(e) => cambiar('cajero', e.target.value)}
              >
                <option value="">Todos</option>
                {cajeros.data?.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.nombre}
                  </option>
                ))}
              </Selector>
            )}
          </Campo>
        </div>
        <FiltroOpciones
          etiqueta="Filtrar por estado"
          opciones={ESTADOS}
          valor={estado}
          onCambiar={(valor) => cambiar('estado', valor)}
        />
      </div>

      {turnos.isPending ? (
        <div className="grid gap-3" aria-label="Cargando cierres" role="status">
          {[1, 2, 3].map((n) => (
            <Skeleton key={n} className="h-28" />
          ))}
        </div>
      ) : falloLaCarga(turnos) ? (
        <EstadoDeError error={turnos.error} onReintentar={() => void turnos.refetch()} />
      ) : turnos.data.items.length === 0 ? (
        <p className="rounded-lg border bg-card p-6 text-center text-muted-foreground">
          {conFiltros
            ? 'Ningún turno coincide con esos filtros.'
            : pagina > 1
              ? 'No hay más turnos en esta página.'
              : 'Aún no se ha abierto caja en este local.'}
        </p>
      ) : (
        <ul
          aria-label="Turnos de caja"
          aria-busy={turnos.isPlaceholderData}
          className={cn('grid gap-3 transition-opacity', turnos.isPlaceholderData && 'opacity-60')}
        >
          {turnos.data.items.map((t) => (
            <FilaTurno key={t.id} turno={t} />
          ))}
        </ul>
      )}

      {turnos.data && (
        <Paginas
          pagina={pagina}
          total={turnos.data.total}
          tamano={TAMANO_PAGINA}
          onIr={irAPagina}
        />
      )}
    </main>
  );
}

function FilaTurno({ turno: t }: { turno: TurnoResumenDto }) {
  const diferencia = t.diferencia !== null ? describirDiferencia(t.diferencia) : null;
  return (
    <li>
      <Link
        to={`/caja/cierres/${t.id}`}
        className="flex items-center gap-4 rounded-lg border bg-card p-4 transition-colors outline-none hover:border-primary focus-visible:ring-[3px] focus-visible:ring-ring/50"
      >
        <span className="min-w-0 flex-1 space-y-3">
          <span className="flex flex-wrap items-start justify-between gap-2">
            <span className="min-w-0">
              <span className="block font-medium">{t.cajero}</span>{' '}
              <span className="block text-sm text-muted-foreground">
                {formatearFechaHora(t.abiertoEn)}
                {t.cerradoEn && ` a ${formatearFechaHora(t.cerradoEn)}`}
              </span>
            </span>{' '}
            {diferencia ? (
              <Badge variant={diferencia.variante}>{diferencia.texto}</Badge>
            ) : (
              <Badge variant="acento">Abierto</Badge>
            )}
          </span>{' '}
          <span className="grid grid-cols-3 gap-3 text-sm">
            <Monto etiqueta="Cobrado" monto={t.totalCobrado} />{' '}
            <Monto etiqueta="Efectivo esperado" monto={t.efectivoEsperado} />{' '}
            <Monto etiqueta="Efectivo contado" monto={t.montoDeclarado} />
          </span>
        </span>
        <ChevronRight className="size-5 shrink-0 text-muted-foreground" aria-hidden />
      </Link>
    </li>
  );
}

function Monto({ etiqueta, monto }: { etiqueta: string; monto: number | null }) {
  return (
    <span>
      <span className="block text-muted-foreground">{etiqueta}</span>{' '}
      <span className="block tabular-nums">
        {monto === null ? 'Sin contar' : formatearSoles(monto)}
      </span>
    </span>
  );
}
