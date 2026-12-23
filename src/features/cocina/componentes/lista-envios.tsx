import type { UseQueryResult } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import type { PlatoCocinaDto } from '@/api/generado/modelos';
import { EstadoDeError } from '@/components/estado-de-error';
import { Skeleton } from '@/components/ui/skeleton';
import { agruparPorEnvio, type Envio } from '../envios';

const CUADRICULA = 'grid items-start gap-4 sm:grid-cols-2 xl:grid-cols-3';

interface Props {
  consulta: UseQueryResult<PlatoCocinaDto[], unknown>;
  vacio: string;
  children: (envio: Envio) => ReactNode;
}

/**
 * Los estados de una vista de Cocina (/diseno-ui, sección 5) y sus tarjetas. La pantalla de error es solo para la primera
 * carga: si falla una recarga (un corte de wifi), los platos siguen a la vista y avisa el toast de RF-04.
 */
export function ListaEnvios({ consulta, vacio, children }: Props) {
  if (consulta.data === undefined) {
    return consulta.isError ? (
      <EstadoDeError error={consulta.error} onReintentar={() => void consulta.refetch()} />
    ) : (
      <div className={CUADRICULA} aria-busy="true">
        <span className="sr-only">Cargando platos…</span>
        {Array.from({ length: 3 }, (_, i) => (
          <Skeleton key={i} className="h-52" />
        ))}
      </div>
    );
  }
  if (consulta.data.length === 0) {
    return (
      <p className="rounded-lg border bg-card p-6 text-center text-muted-foreground">{vacio}</p>
    );
  }
  return <ul className={CUADRICULA}>{agruparPorEnvio(consulta.data).map(children)}</ul>;
}
