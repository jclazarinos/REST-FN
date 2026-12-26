import { keepPreviousData } from '@tanstack/react-query';
import {
  useGetApiInventarioMovimientos,
  useObtenerInsumo,
} from '@/api/generado/endpoints/inventario/inventario';
import type { MovimientoInventarioDto, TipoMovimiento } from '@/api/generado/modelos';
import { falloLaCarga } from '@/compartido/consulta';
import { useFiltrosUrl } from '@/compartido/filtros-url';
import { formatearFechaHora, leerDia } from '@/compartido/formato';
import { cn } from '@/compartido/utils';
import { Campo } from '@/components/campo';
import { EstadoDeError } from '@/components/estado-de-error';
import { FiltroOpciones } from '@/components/filtro-opciones';
import { Paginas } from '@/components/paginas';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { conUnidad, TIPOS } from '../cantidades';
import { Pagina } from '../componentes/pagina';

const TAMANO_PAGINA = 30;

const OPCIONES: { valor: string; texto: string; tipo?: TipoMovimiento }[] = [
  { valor: '', texto: 'Todos' },
  { valor: 'compras', texto: 'Compras', tipo: 'Compra' },
  { valor: 'ventas', texto: 'Ventas', tipo: 'Venta' },
  { valor: 'mermas', texto: 'Mermas', tipo: 'Merma' },
  { valor: 'ajustes', texto: 'Ajustes', tipo: 'Ajuste' },
  { valor: 'anulaciones', texto: 'Platos anulados', tipo: 'Anulacion' },
];

/** PA-60 · Ruta /inventario/movimientos (inventario.operar). Todo cambio de stock del local (CU-76), del último al primero. */
export function MovimientosPagina() {
  const { leer, pagina, cambiar, irAPagina } = useFiltrosUrl<
    'tipo' | 'insumo' | 'desde' | 'hasta'
  >();
  const opcion = OPCIONES.find((o) => o.valor === leer('tipo')) ?? OPCIONES[0]!;
  const insumoId = leer('insumo');
  const desde = leerDia(leer('desde'), '');
  const hasta = leerDia(leer('hasta'), '');
  const alReves = !!desde && !!hasta && desde > hasta;

  const insumo = useObtenerInsumo(insumoId, { query: { enabled: !!insumoId } });
  const movimientos = useGetApiInventarioMovimientos(
    {
      Pagina: pagina,
      Tamano: TAMANO_PAGINA,
      ...(opcion.tipo && { Tipo: opcion.tipo }),
      ...(insumoId && { InsumoId: insumoId }),
      ...(desde && { Desde: desde }),
      ...(hasta && { Hasta: hasta }),
    },
    { query: { placeholderData: keepPreviousData, staleTime: 0, enabled: !alReves } },
  );

  return (
    <Pagina titulo="Movimientos" volverA="/inventario" volver="Volver al inventario">
      <div className="space-y-4">
        <FiltroOpciones
          etiqueta="Filtrar por tipo"
          opciones={OPCIONES}
          valor={opcion.valor}
          onCambiar={(valor) => cambiar('tipo', valor)}
        />
        <div className="grid gap-4 sm:grid-cols-2">
          {(['desde', 'hasta'] as const).map((clave) => (
            <Campo
              key={clave}
              etiqueta={clave === 'desde' ? 'Desde el día' : 'Hasta el día'}
              error={
                alReves && clave === 'hasta' ? 'Debe ser igual o posterior a "Desde".' : undefined
              }
            >
              {(control) => (
                <Input
                  type="date"
                  value={clave === 'desde' ? desde : hasta}
                  onChange={(e) => cambiar(clave, e.target.value)}
                  {...control}
                />
              )}
            </Campo>
          ))}
        </div>
        {insumoId && (
          <div className="flex flex-wrap items-center gap-3">
            <p className="text-sm">
              Solo de <span className="font-medium">{insumo.data?.nombre ?? 'un insumo'}</span>
            </p>
            <Button variant="outline" onClick={() => cambiar('insumo', '')}>
              Ver todos los insumos
            </Button>
          </div>
        )}
      </div>

      {alReves ? null : movimientos.isPending ? (
        <div className="grid gap-3" aria-label="Cargando movimientos" role="status">
          {[1, 2, 3].map((n) => (
            <Skeleton key={n} className="h-24" />
          ))}
        </div>
      ) : falloLaCarga(movimientos) ? (
        <EstadoDeError error={movimientos.error} onReintentar={() => void movimientos.refetch()} />
      ) : movimientos.data.items.length === 0 ? (
        <p className="rounded-lg border bg-card p-6 text-center text-muted-foreground">
          {opcion.tipo || insumoId || desde || hasta
            ? 'Ningún movimiento coincide con esos filtros.'
            : 'Aún no hay movimientos. El primero suele ser una compra o un conteo.'}
        </p>
      ) : (
        <ul
          aria-label="Movimientos"
          aria-busy={movimientos.isPlaceholderData}
          className={cn(
            'grid gap-3 transition-opacity',
            movimientos.isPlaceholderData && 'opacity-60',
          )}
        >
          {movimientos.data.items.map((m) => (
            <FilaMovimiento key={m.id} movimiento={m} />
          ))}
        </ul>
      )}

      {movimientos.data && !alReves && (
        <Paginas
          pagina={pagina}
          total={movimientos.data.total}
          tamano={TAMANO_PAGINA}
          onIr={irAPagina}
        />
      )}
    </Pagina>
  );
}

function FilaMovimiento({ movimiento: m }: { movimiento: MovimientoInventarioDto }) {
  return (
    <li className="flex items-center gap-4 rounded-lg border bg-card p-4">
      <span className="min-w-0 flex-1 space-y-1 text-sm break-words text-muted-foreground">
        <span className="flex flex-wrap items-center gap-2">
          <span className="text-base font-medium text-foreground">{m.insumo}</span>{' '}
          <Badge variant={TIPOS[m.tipo].variante}>{TIPOS[m.tipo].texto}</Badge>
        </span>{' '}
        <span className="block">{m.motivo}</span>{' '}
        <span className="block">
          {formatearFechaHora(m.creadoEn)} · {m.usuario}
        </span>
      </span>{' '}
      <span className="shrink-0 text-right text-sm text-muted-foreground tabular-nums">
        <span className="block text-lg font-semibold text-foreground">
          {m.cantidad > 0 && '+'}
          {conUnidad(m.cantidad, m.unidad)}
        </span>{' '}
        <span className="block">Quedó en {conUnidad(m.stockResultante, m.unidad)}</span>
      </span>
    </li>
  );
}
