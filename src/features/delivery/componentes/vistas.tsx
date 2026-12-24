import { ChevronLeft, ChevronRight } from 'lucide-react';
import type { EntregaResumenDto } from '@/api/generado/modelos';
import { falloLaCarga } from '@/compartido/consulta';
import { cn } from '@/compartido/utils';
import { EstadoDeError } from '@/components/estado-de-error';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import { useDelDia, useEnCurso } from '../consultas';
import { TarjetaDelivery } from './tarjeta-delivery';

const VACIO = {
  Pendiente: 'No hay delivery por despachar.',
  EnCamino: 'No hay delivery en camino.',
};

/** Por despachar y En camino: de cualquier día y lo más antiguo primero (el backend los da al revés). */
export function VistaEnCurso({ estado, hoy }: { estado: 'Pendiente' | 'EnCamino'; hoy: string }) {
  const consulta = useEnCurso(estado);
  if (consulta.isPending) return <Cargando />;
  if (falloLaCarga(consulta)) {
    return <EstadoDeError error={consulta.error} onReintentar={() => void consulta.refetch()} />;
  }
  const { items, total } = consulta.data;
  if (items.length === 0) return <Vacio>{VACIO[estado]}</Vacio>;

  const porAntiguedad = [...items].sort(
    (a, b) => a.fecha.localeCompare(b.fecha) || a.numero - b.numero,
  );
  return (
    <div className="space-y-3">
      {total > items.length && (
        <p role="status" className="rounded-md border border-advertencia bg-card px-3 py-2 text-sm">
          Hay {total}: aquí se ven los {items.length} más recientes. Los demás están en Por día.
        </p>
      )}
      <Tarjetas entregas={porAntiguedad} hoy={hoy} />
    </div>
  );
}

/** Todos los estados de un día, para consultar lo ya cerrado. */
export function VistaPorDia({
  fecha,
  pagina,
  hoy,
  onCambiar,
}: {
  fecha: string;
  pagina: number;
  hoy: string;
  onCambiar: (cambios: { fecha?: string; pagina?: number }) => void;
}) {
  const consulta = useDelDia(fecha, pagina);
  const datos = consulta.data;
  const totalPaginas = datos ? Math.max(1, Math.ceil(datos.total / datos.tamano)) : 1;
  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3">
        <Label htmlFor="delivery-fecha">Día</Label>
        <Input
          id="delivery-fecha"
          type="date"
          className="w-44"
          max={hoy}
          value={fecha}
          onChange={(e) => onCambiar({ fecha: e.target.value })}
        />
      </div>
      {consulta.isPending ? (
        <Cargando />
      ) : falloLaCarga(consulta) ? (
        <EstadoDeError error={consulta.error} onReintentar={() => void consulta.refetch()} />
      ) : consulta.data.items.length === 0 ? (
        <Vacio>{fecha === hoy ? 'Aún no hay delivery hoy.' : 'Ese día no hubo delivery.'}</Vacio>
      ) : (
        <>
          <Tarjetas
            entregas={consulta.data.items}
            hoy={hoy}
            actualizando={consulta.isPlaceholderData}
          />
          {totalPaginas > 1 && (
            <nav aria-label="Páginas" className="flex items-center justify-between gap-3">
              <Button
                variant="outline"
                disabled={pagina <= 1}
                onClick={() => onCambiar({ pagina: pagina - 1 })}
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
                onClick={() => onCambiar({ pagina: pagina + 1 })}
              >
                Siguiente
                <ChevronRight aria-hidden />
              </Button>
            </nav>
          )}
        </>
      )}
    </div>
  );
}

function Tarjetas({
  entregas,
  hoy,
  actualizando = false,
}: {
  entregas: EntregaResumenDto[];
  hoy: string;
  actualizando?: boolean;
}) {
  return (
    <ul
      aria-busy={actualizando}
      className={cn('grid gap-3 sm:grid-cols-2 lg:grid-cols-3', actualizando && 'opacity-60')}
    >
      {entregas.map((e) => (
        <TarjetaDelivery key={e.pedidoId} entrega={e} hoy={hoy} />
      ))}
    </ul>
  );
}

function Vacio({ children }: { children: string }) {
  return (
    <p className="rounded-lg border bg-card p-6 text-center text-muted-foreground">{children}</p>
  );
}

function Cargando() {
  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3" aria-busy="true">
      <span className="sr-only">Cargando delivery…</span>
      {Array.from({ length: 6 }, (_, i) => (
        <Skeleton key={i} className="h-48" />
      ))}
    </div>
  );
}
