import { falloLaCarga } from '@/compartido/consulta';
import { formatearNumero, formatearPorcentaje, formatearSoles } from '@/compartido/formato';
import { cn } from '@/compartido/utils';
import { EstadoDeError } from '@/components/estado-de-error';
import { FiltroOpciones } from '@/components/filtro-opciones';
import { useVentas, useVentasPorProducto } from '../consultas';
import type { Rango } from '../rango';
import { Cargando, Nota, SinVentas } from './estados';
import { Tabla } from './tabla';

/** '' es lo de siempre (20, como el backend) y no ensucia la URL. */
const CUANTOS = [
  { valor: '', texto: '20 primeros', top: 20 },
  { valor: '50', texto: '50', top: 50 },
  { valor: '100', texto: '100', top: 100 },
];

interface Props {
  rango: Rango;
  /** El valor de la URL; uno desconocido cuenta como 20. */
  cuantos: string;
  onCuantos: (valor: string) => void;
}

/** PA-50 · CU-50: los productos por importe bruto (RN-97). */
export function Productos({ rango, cuantos, onCuantos }: Props) {
  const opcion = CUANTOS.find((c) => c.valor === cuantos) ?? CUANTOS[0]!;
  const productos = useVentasPorProducto(rango, opcion.top);
  // Solo para la columna "% del total". Si falla o todavía es de otras fechas, la lista se ve igual, sin esa columna.
  const ventas = useVentas(rango);
  const bruto =
    ventas.data && !ventas.isPlaceholderData && !productos.isPlaceholderData
      ? ventas.data.bruto
      : 0;

  return (
    <div className="space-y-4">
      <FiltroOpciones
        etiqueta="Cuántos productos"
        opciones={CUANTOS}
        valor={opcion.valor}
        onCambiar={onCuantos}
      />
      {productos.isPending ? (
        <Cargando />
      ) : falloLaCarga(productos) ? (
        <EstadoDeError error={productos.error} onReintentar={() => void productos.refetch()} />
      ) : productos.data.length === 0 ? (
        <SinVentas />
      ) : (
        <div
          aria-busy={productos.isPlaceholderData}
          className={cn(
            'space-y-4 transition-opacity',
            productos.isPlaceholderData && 'opacity-60',
          )}
        >
          <Nota>
            El importe es el de la carta, sin restar los descuentos: puede sumar más que lo vendido.
          </Nota>
          <Tabla
            titulo="Ventas por producto"
            columnas={['Producto', 'Cantidad', 'Importe', ...(bruto > 0 ? ['% del total'] : [])]}
            filas={productos.data.map((p) => ({
              clave: p.productoId,
              celdas: [
                p.producto,
                formatearNumero(p.cantidad),
                formatearSoles(p.importe),
                ...(bruto > 0 ? [formatearPorcentaje(p.importe / bruto)] : []),
              ],
            }))}
          />
        </div>
      )}
    </div>
  );
}
