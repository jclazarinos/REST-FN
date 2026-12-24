import type { PedidoDetalleDto } from '@/api/generado/modelos';
import { formatearSoles } from '@/compartido/formato';
import { cn } from '@/compartido/utils';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ESTADO_COCINA } from '../estados';

/** Qué puede hacer la sesión con un plato ya enviado. */
export interface PermisosDelPlato {
  /** CU-43: pedidos.crear y el plato Listo, con el pedido activo (también Por cobrar). */
  entregar: (d: PedidoDetalleDto) => boolean;
  /** CU-42 / RN-71: Pendiente con pedidos.crear, sin motivo; En preparación o Listo, solo con pedidos.cancelar y motivo. */
  quitar: (d: PedidoDetalleDto) => 'sin-motivo' | 'con-motivo' | null;
}

interface Props {
  titulo?: string;
  /** Delivery dice "Despachado": ahí el plato salió de cocina, pero quizá aún no llega al cliente (RN-76). */
  textoEntregado?: string;
  detalles: PedidoDetalleDto[];
  permisos: PermisosDelPlato;
  ocupado: boolean;
  onEntregar: (d: PedidoDetalleDto) => void;
  onQuitar: (d: PedidoDetalleDto) => void;
}

/** Los platos ya enviados a cocina, con su estado como etiqueta con texto. */
export function PlatosEnviados({
  titulo = 'Enviados',
  textoEntregado = ESTADO_COCINA.Entregado.texto,
  detalles,
  permisos,
  ocupado,
  onEntregar,
  onQuitar,
}: Props) {
  if (detalles.length === 0) return null;

  return (
    <section aria-labelledby="enviados" className="space-y-2">
      <h2 id="enviados" className="text-lg font-medium">
        {titulo}
      </h2>
      <ul className="divide-y rounded-lg border bg-card">
        {detalles.map((d) => {
          const estado = ESTADO_COCINA[d.estadoCocina];
          const cancelado = d.estadoCocina === 'Cancelado';
          const quitar = permisos.quitar(d);
          return (
            <li key={d.id} aria-label={`${d.cantidad} × ${d.producto}`} className="space-y-2 p-3">
              <div className="flex items-start justify-between gap-3">
                <div className={cn('min-w-0', cancelado && 'text-muted-foreground line-through')}>
                  <p className="font-medium">
                    {d.cantidad} × {d.producto}
                  </p>
                  {d.nota && <p className="text-sm text-muted-foreground">Nota: {d.nota}</p>}
                </div>
                <div className="flex shrink-0 flex-col items-end gap-1">
                  <span
                    className={cn(
                      'tabular-nums',
                      cancelado && 'text-muted-foreground line-through',
                    )}
                  >
                    {formatearSoles(d.importe)}
                  </span>
                  <Badge variant={estado.variante}>
                    {d.estadoCocina === 'Entregado' ? textoEntregado : estado.texto}
                  </Badge>
                </div>
              </div>
              {cancelado && d.motivoCancelacion && (
                <p className="text-sm text-muted-foreground">Motivo: {d.motivoCancelacion}</p>
              )}
              {(permisos.entregar(d) || quitar) && (
                <div className="flex flex-wrap justify-end gap-2">
                  {quitar && (
                    <Button
                      variant="ghost"
                      className="text-destructive"
                      disabled={ocupado}
                      onClick={() => onQuitar(d)}
                    >
                      Quitar
                    </Button>
                  )}
                  {permisos.entregar(d) && (
                    <Button variant="outline" disabled={ocupado} onClick={() => onEntregar(d)}>
                      Entregar
                    </Button>
                  )}
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
