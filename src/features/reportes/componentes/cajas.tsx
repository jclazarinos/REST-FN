import { falloLaCarga } from '@/compartido/consulta';
import { formatearFechaHora, formatearNumero, formatearSoles } from '@/compartido/formato';
import { cn } from '@/compartido/utils';
import { EstadoDeError } from '@/components/estado-de-error';
import { useVentasPorCaja } from '../consultas';
import type { Rango } from '../rango';
import { Cargando, Nota, SinVentas } from './estados';
import { Tabla } from './tabla';

/** PA-54 · CU-69: por turno de caja, lo que se atendió y lo que se cobró. Cada columna suma el total de ventas (RN-98). */
export function Cajas({ rango }: { rango: Rango }) {
  const cajas = useVentasPorCaja(rango);
  if (cajas.isPending) return <Cargando />;
  if (falloLaCarga(cajas))
    return <EstadoDeError error={cajas.error} onReintentar={() => void cajas.refetch()} />;
  if (cajas.data.length === 0) return <SinVentas />;

  return (
    <div
      aria-busy={cajas.isPlaceholderData}
      className={cn('space-y-4 transition-opacity', cajas.isPlaceholderData && 'opacity-60')}
    >
      <Nota>
        Atendido: pedidos que se abrieron con esa caja. Cobrado: el dinero que entró en ella, aunque
        el pedido se abriera con otra. Solo cuentan pedidos ya pagados.
      </Nota>
      <Tabla
        titulo="Ventas por caja"
        columnas={['Caja', 'Pedidos', 'Atendido', 'Cobrado']}
        filas={cajas.data.map((c) => ({
          clave: c.turnoId ?? 'sin-caja',
          celdas: [
            c.turnoId === null
              ? 'Sin caja registrada'
              : [c.cajero, c.abiertoEn && formatearFechaHora(c.abiertoEn)]
                  .filter(Boolean)
                  .join(' · '),
            formatearNumero(c.pedidos),
            formatearSoles(c.atendido),
            formatearSoles(c.cobrado),
          ],
        }))}
      />
    </div>
  );
}
