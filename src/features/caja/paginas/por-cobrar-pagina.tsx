import { keepPreviousData } from '@tanstack/react-query';
import { ChevronLeft, ChevronRight, CircleAlert } from 'lucide-react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { useGetApiPedidos } from '@/api/generado/endpoints/pedidos/pedidos';
import type { PedidoResumenDto } from '@/api/generado/modelos';
import { falloLaCarga } from '@/compartido/consulta';
import { alDia } from '@/compartido/al-dia';
import {
  diaEnLima,
  formatearFechaHora,
  formatearHora,
  formatearSoles,
  hoyEnLima,
} from '@/compartido/formato';
import { describirTipo } from '@/compartido/pedido';
import { Permisos } from '@/compartido/permisos';
import { cn } from '@/compartido/utils';
import { EstadoDeError } from '@/components/estado-de-error';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { useTienePermiso } from '@/features/auth';
import { useTurnoActual } from '../turno';

export const TAMANO_PAGINA = 20;
export const INTERVALO_POR_COBRAR = 15_000;

/**
 * PA-09 · Ruta /caja/por-cobrar. La ÚNICA entrada al cobro: los pedidos que pidieron la cuenta, de cualquier tipo (salón,
 * para llevar y delivery) y de cualquier día (uno de ayer sin cobrar también aparece). GET /api/pedidos?Estado=PorCobrar
 * paginado (CU-19), cada 15 s con la pestaña visible. Sin turno abierto, avisa (RF-10).
 */
export function PorCobrarPagina() {
  const navigate = useNavigate();
  const [parametros, setParametros] = useSearchParams();
  const operaCaja = useTienePermiso(Permisos.CajaOperar);
  const turno = useTurnoActual({ habilitado: operaCaja });
  const pagina = Math.max(1, Number.parseInt(parametros.get('pagina') ?? '', 10) || 1);

  const pedidos = useGetApiPedidos(
    { Estado: 'PorCobrar', Pagina: pagina, Tamano: TAMANO_PAGINA },
    { query: { placeholderData: keepPreviousData, ...alDia(INTERVALO_POR_COBRAR) } },
  );

  function irA(siguiente: number) {
    setParametros(siguiente > 1 ? { pagina: String(siguiente) } : {});
  }

  const datos = pedidos.data;
  const totalPaginas = datos
    ? (datos.totalPaginas ?? Math.max(1, Math.ceil(datos.total / datos.tamano)))
    : 1;
  const sinTurno = !operaCaja || turno.data === null;

  return (
    <main className="mx-auto max-w-5xl space-y-4 p-4 sm:p-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold">Por cobrar</h1>
        <Button asChild variant="outline">
          <Link to="/caja">Mi turno</Link>
        </Button>
      </header>

      {sinTurno && (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-advertencia bg-card px-3 py-2 text-sm"
        >
          <span className="flex items-center gap-2">
            <CircleAlert className="size-4 shrink-0" aria-hidden />
            Abre tu turno de caja para cobrar.
          </span>
          {operaCaja && (
            <Button asChild size="sm">
              <Link to="/caja">Abrir turno</Link>
            </Button>
          )}
        </div>
      )}

      {pedidos.isPending ? (
        <div className="space-y-2" aria-busy="true">
          <span className="sr-only">Cargando pedidos por cobrar…</span>
          {Array.from({ length: 5 }, (_, i) => (
            <Skeleton key={i} className="h-14" />
          ))}
        </div>
      ) : falloLaCarga(pedidos) ? (
        <EstadoDeError error={pedidos.error} onReintentar={() => void pedidos.refetch()} />
      ) : datos!.items.length === 0 ? (
        <p className="rounded-lg border bg-card p-6 text-center text-muted-foreground">
          No hay pedidos por cobrar.
        </p>
      ) : (
        <>
          <ListaPorCobrar
            pedidos={datos!.items}
            actualizando={pedidos.isPlaceholderData}
            onAbrir={(p) => navigate(`/caja/pedidos/${p.id}`)}
          />
          {totalPaginas > 1 && (
            <nav aria-label="Páginas" className="flex items-center justify-between gap-3">
              <Button variant="outline" disabled={pagina <= 1} onClick={() => irA(pagina - 1)}>
                <ChevronLeft aria-hidden />
                Anterior
              </Button>
              <span className="text-sm text-muted-foreground">
                Página {pagina} de {totalPaginas}
              </span>
              <Button
                variant="outline"
                disabled={pagina >= totalPaginas}
                onClick={() => irA(pagina + 1)}
              >
                Siguiente
                <ChevronRight aria-hidden />
              </Button>
            </nav>
          )}
        </>
      )}
    </main>
  );
}

/** Una sola tabla: en lg se ve como tabla y más angosta cada fila es una tarjeta (/diseno-ui). */
function ListaPorCobrar({
  pedidos,
  actualizando,
  onAbrir,
}: {
  pedidos: PedidoResumenDto[];
  actualizando: boolean;
  onAbrir: (p: PedidoResumenDto) => void;
}) {
  const hoy = hoyEnLima();
  const celda = 'px-3 lg:py-3';
  return (
    <table
      className={cn('w-full text-sm transition-opacity', actualizando && 'opacity-60')}
      aria-busy={actualizando}
    >
      <thead className="text-left text-muted-foreground max-lg:sr-only">
        <tr className="border-b">
          <th className={celda}>N.º</th>
          <th className={celda}>Hora</th>
          <th className={celda}>Tipo</th>
          <th className={celda}>Mesero</th>
          <th className={cn(celda, 'text-right')}>Platos</th>
          <th className={cn(celda, 'text-right')}>Total</th>
        </tr>
      </thead>
      <tbody className="max-lg:grid max-lg:gap-3 max-lg:sm:grid-cols-2">
        {pedidos.map((p) => (
          <tr
            key={p.id}
            onClick={() => onAbrir(p)}
            className={cn(
              'cursor-pointer bg-card hover:bg-accent lg:border-b',
              'max-lg:grid max-lg:grid-cols-2 max-lg:gap-y-1 max-lg:rounded-lg max-lg:border max-lg:py-3',
            )}
          >
            <td className={cn(celda, 'font-semibold')}>
              <Link
                to={`/caja/pedidos/${p.id}`}
                className="rounded-sm outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
                onClick={(e) => e.stopPropagation()}
              >
                <span className="lg:sr-only">Pedido n.º </span>
                {p.numero}
              </Link>
            </td>
            <td className={cn(celda, 'tabular-nums max-lg:text-right')}>
              {diaEnLima(p.creadoEn) === hoy
                ? formatearHora(p.creadoEn)
                : formatearFechaHora(p.creadoEn)}
            </td>
            <td className={celda}>{describirTipo(p)}</td>
            <td className={cn(celda, 'max-lg:text-right max-lg:text-muted-foreground')}>
              {p.mesero}
            </td>
            <td className={cn(celda, 'tabular-nums lg:text-right')}>
              {p.cantidadPlatos} <span className="lg:sr-only">platos</span>
            </td>
            <td className={cn(celda, 'text-right text-base font-semibold tabular-nums')}>
              {formatearSoles(p.total)}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
