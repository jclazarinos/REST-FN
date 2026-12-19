import { keepPreviousData } from '@tanstack/react-query';
import { ArrowLeft, ChevronLeft, ChevronRight } from 'lucide-react';
import { useMemo } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { useGetApiPedidos } from '@/api/generado/endpoints/pedidos/pedidos';
import { EstadoPedido, type PedidoResumenDto } from '@/api/generado/modelos';
import { formatearDia, formatearHora, formatearSoles, hoyEnLima } from '@/compartido/formato';
import { Permisos } from '@/compartido/permisos';
import { cn } from '@/compartido/utils';
import { EstadoDeError } from '@/components/estado-de-error';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { useTienePermiso } from '@/features/auth';
import { describirTipo, ESTADO_PEDIDO } from '../estados';

export const TAMANO_PAGINA = 20;

const FILTROS: { estado: EstadoPedido | null; texto: string }[] = [
  { estado: null, texto: 'Todos' },
  { estado: 'Abierto', texto: 'Abiertos' },
  { estado: 'PorCobrar', texto: 'Por cobrar' },
  { estado: 'Pagado', texto: 'Pagados' },
  { estado: 'Cancelado', texto: 'Cancelados' },
];

/**
 * PA-07 · Ruta /salon/pedidos. Los pedidos de HOY en Lima (RF-06), del más reciente al más antiguo: GET /api/pedidos
 * paginado en el servidor (CU-19). Sin pedidos.ver_todos el backend devuelve solo los propios (RN-32) y no se muestra el
 * mesero. El filtro y la página van en la URL (?estado=Abierto&pagina=2), sin parpadeo al cambiar (keepPreviousData).
 * Sirve sobre todo para los Para llevar, que no están en el plano. Tocar uno abre su comanda.
 */
export function PedidosDeHoyPagina() {
  const navigate = useNavigate();
  const [parametros, setParametros] = useSearchParams();
  const verTodos = useTienePermiso(Permisos.PedidosVerTodos);
  const hoy = useMemo(() => hoyEnLima(), []);
  const estado = leerEstado(parametros.get('estado'));
  const pagina = Math.max(1, Number.parseInt(parametros.get('pagina') ?? '', 10) || 1);

  const pedidos = useGetApiPedidos(
    { Fecha: hoy, Pagina: pagina, Tamano: TAMANO_PAGINA, ...(estado && { Estado: estado }) },
    { query: { placeholderData: keepPreviousData } },
  );

  function irA(cambios: { estado?: EstadoPedido | null; pagina?: number }) {
    const siguiente = new URLSearchParams(parametros);
    if ('estado' in cambios) {
      if (cambios.estado) siguiente.set('estado', cambios.estado);
      else siguiente.delete('estado');
      siguiente.delete('pagina'); // otro filtro empieza en la primera página
    }
    if (cambios.pagina !== undefined) {
      if (cambios.pagina > 1) siguiente.set('pagina', String(cambios.pagina));
      else siguiente.delete('pagina');
    }
    setParametros(siguiente);
  }

  const datos = pedidos.data;
  const totalPaginas = datos
    ? (datos.totalPaginas ?? Math.max(1, Math.ceil(datos.total / datos.tamano)))
    : 1;

  return (
    <main className="mx-auto max-w-6xl space-y-4 p-4 sm:p-6">
      <header className="flex flex-wrap items-start gap-3">
        <Button asChild variant="ghost" size="icon" aria-label="Volver al salón">
          <Link to="/salon">
            <ArrowLeft aria-hidden />
          </Link>
        </Button>
        <div>
          <h1 className="text-2xl font-semibold">Pedidos de hoy</h1>
          <p className="text-sm text-muted-foreground">
            {formatearDia(hoy)} · {verTodos ? 'Todos los pedidos del local' : 'Tus pedidos'}
          </p>
        </div>
      </header>

      <div role="group" aria-label="Filtrar por estado" className="flex gap-2 overflow-x-auto pb-1">
        {FILTROS.map((f) => (
          <Button
            key={f.texto}
            variant={estado === f.estado ? 'secondary' : 'outline'}
            aria-pressed={estado === f.estado}
            className={cn('shrink-0', estado === f.estado && 'border border-secondary')}
            onClick={() => irA({ estado: f.estado })}
          >
            {f.texto}
          </Button>
        ))}
      </div>

      {pedidos.isPending ? (
        <FilasCargando />
      ) : pedidos.isError ? (
        <EstadoDeError error={pedidos.error} onReintentar={() => void pedidos.refetch()} />
      ) : datos!.items.length === 0 ? (
        <p className="rounded-lg border bg-card p-6 text-center text-muted-foreground">
          {estado
            ? `Hoy no hay pedidos en estado "${ESTADO_PEDIDO[estado].texto}".`
            : 'Aún no hay pedidos hoy.'}
        </p>
      ) : (
        <>
          <TablaDePedidos
            pedidos={datos!.items}
            verTodos={verTodos}
            actualizando={pedidos.isPlaceholderData}
            onAbrir={(p) => navigate(`/salon/pedidos/${p.id}`)}
          />
          {totalPaginas > 1 && (
            <nav aria-label="Páginas" className="flex items-center justify-between gap-3">
              <Button
                variant="outline"
                disabled={pagina <= 1}
                onClick={() => irA({ pagina: pagina - 1 })}
              >
                <ChevronLeft aria-hidden />
                Anterior
              </Button>
              <span className="text-sm text-muted-foreground">
                Página {pagina} de {totalPaginas}
              </span>
              <Button
                variant="outline"
                disabled={pagina >= totalPaginas}
                onClick={() => irA({ pagina: pagina + 1 })}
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

interface TablaProps {
  pedidos: PedidoResumenDto[];
  verTodos: boolean;
  actualizando: boolean;
  onAbrir: (p: PedidoResumenDto) => void;
}

/**
 * Una sola tabla: en tablet horizontal y escritorio (lg) se ve como tabla; más angosta, cada fila es una tarjeta
 * (/diseno-ui: nada de scroll horizontal). Toda la fila es tocable; el n.º es el enlace para el teclado.
 */
function TablaDePedidos({ pedidos, verTodos, actualizando, onAbrir }: TablaProps) {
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
          <th className={celda}>Estado</th>
          {verTodos && <th className={celda}>Mesero</th>}
          <th className={cn(celda, 'text-right')}>Platos</th>
          <th className={cn(celda, 'text-right')}>Total</th>
        </tr>
      </thead>
      <tbody className="max-lg:grid max-lg:gap-3 max-lg:sm:grid-cols-2">
        {pedidos.map((p) => {
          const estado = ESTADO_PEDIDO[p.estado];
          return (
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
                  to={`/salon/pedidos/${p.id}`}
                  className="rounded-sm outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
                  onClick={(e) => e.stopPropagation()}
                >
                  <span className="lg:sr-only">Pedido n.º </span>
                  {p.numero}
                </Link>
              </td>
              <td className={cn(celda, 'tabular-nums max-lg:text-right')}>
                {formatearHora(p.creadoEn)}
              </td>
              <td className={celda}>{describirTipo(p)}</td>
              <td className={cn(celda, 'max-lg:text-right')}>
                <Badge variant={estado.variante}>{estado.texto}</Badge>
              </td>
              {verTodos && (
                <td className={cn(celda, 'max-lg:col-span-2 max-lg:text-muted-foreground')}>
                  {p.mesero}
                </td>
              )}
              <td className={cn(celda, 'tabular-nums lg:text-right')}>
                {p.cantidadPlatos} <span className="lg:sr-only">platos</span>
              </td>
              <td className={cn(celda, 'text-right font-semibold tabular-nums')}>
                {formatearSoles(p.total)}
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

function FilasCargando() {
  return (
    <div className="space-y-2" aria-busy="true">
      <span className="sr-only">Cargando pedidos…</span>
      {Array.from({ length: 6 }, (_, i) => (
        <Skeleton key={i} className="h-12" />
      ))}
    </div>
  );
}

function leerEstado(valor: string | null): EstadoPedido | null {
  return Object.values(EstadoPedido).find((e) => e === valor) ?? null;
}
