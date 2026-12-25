import { falloLaCarga } from '@/compartido/consulta';
import { formatearNumero, formatearSoles } from '@/compartido/formato';
import { cn } from '@/compartido/utils';
import { EstadoDeError } from '@/components/estado-de-error';
import { useVentasPorMesero } from '../consultas';
import type { Rango } from '../rango';
import { Cargando, Nota, SinVentas } from './estados';
import { Tabla } from './tabla';

/** PA-51 · CU-51: las ventas por quien abrió el pedido. */
export function Meseros({ rango }: { rango: Rango }) {
  const meseros = useVentasPorMesero(rango);
  if (meseros.isPending) return <Cargando />;
  if (falloLaCarga(meseros))
    return <EstadoDeError error={meseros.error} onReintentar={() => void meseros.refetch()} />;
  if (meseros.data.length === 0) return <SinVentas />;

  return (
    <div
      aria-busy={meseros.isPlaceholderData}
      className={cn('space-y-4 transition-opacity', meseros.isPlaceholderData && 'opacity-60')}
    >
      <Nota>Cada venta es de quien abrió el pedido; en un delivery, de quien lo registró.</Nota>
      <Tabla
        titulo="Ventas por mesero"
        columnas={['Persona', 'Pedidos', 'Vendido', 'Ticket promedio']}
        filas={meseros.data.map((m) => ({
          clave: m.meseroId,
          celdas: [
            m.mesero,
            formatearNumero(m.pedidos),
            formatearSoles(m.total),
            formatearSoles(m.ticketPromedio),
          ],
        }))}
      />
    </div>
  );
}
