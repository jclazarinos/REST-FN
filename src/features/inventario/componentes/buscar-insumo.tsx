import { keepPreviousData } from '@tanstack/react-query';
import { useState } from 'react';
import { useGetApiInventarioInsumos } from '@/api/generado/endpoints/inventario/inventario';
import type { InsumoDto } from '@/api/generado/modelos';
import { getApiInventarioInsumosQueryBuscarMax } from '@/api/generado/zod/inventario/inventario.zod';
import { falloLaCarga } from '@/compartido/consulta';
import { Buscador } from '@/components/buscador';
import { EstadoDeError } from '@/components/estado-de-error';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { UNIDADES } from '../cantidades';

/** Agregar insumos activos a una receta o a una compra. Uno ya agregado no se repite: el backend lo rechaza. */
export function BuscarInsumo({
  agregados,
  onAgregar,
}: {
  agregados: string[];
  onAgregar: (insumo: InsumoDto) => void;
}) {
  const [buscar, setBuscar] = useState('');
  const insumos = useGetApiInventarioInsumos(
    { Tamano: 10, SoloActivos: true, ...(buscar && { Buscar: buscar }) },
    { query: { placeholderData: keepPreviousData } },
  );

  return (
    // Enter en la búsqueda no debe enviar el formulario que la contiene.
    <section
      aria-label="Agregar insumos"
      className="space-y-3 rounded-lg border p-4"
      onKeyDown={(e) => {
        if (e.key === 'Enter' && e.target instanceof HTMLInputElement) e.preventDefault();
      }}
    >
      <Buscador
        etiqueta="Buscar un insumo para agregar"
        maxLength={getApiInventarioInsumosQueryBuscarMax}
        valor={buscar}
        onBuscar={setBuscar}
      />
      {insumos.isPending ? (
        <Skeleton className="h-16" />
      ) : falloLaCarga(insumos) ? (
        <EstadoDeError error={insumos.error} onReintentar={() => void insumos.refetch()} />
      ) : insumos.data.items.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          {buscar ? 'Ningún insumo activo coincide.' : 'Aún no hay insumos activos.'}
        </p>
      ) : (
        <ul className="divide-y">
          {insumos.data.items.map((i) => {
            const agregado = agregados.includes(i.id);
            return (
              <li key={i.id} className="flex items-center gap-3 py-2">
                <span className="min-w-0 flex-1 text-sm break-words">
                  <span className="font-medium">{i.nombre}</span>{' '}
                  <span className="text-muted-foreground">en {UNIDADES[i.unidad].corta}</span>
                </span>
                <Button
                  type="button"
                  variant="outline"
                  disabled={agregado}
                  aria-label={agregado ? `${i.nombre} ya está agregado` : `Agregar ${i.nombre}`}
                  onClick={() => onAgregar(i)}
                >
                  {agregado ? 'Agregado' : 'Agregar'}
                </Button>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
