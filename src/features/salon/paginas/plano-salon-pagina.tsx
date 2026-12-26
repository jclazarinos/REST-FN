import { ListOrdered, ShoppingBag } from 'lucide-react';
import { Link } from 'react-router';
import { useGetApiMesas } from '@/api/generado/endpoints/mesas/mesas';
import type { MesaDto } from '@/api/generado/modelos';
import { useSinCaja } from '@/compartido/caja-abierta';
import { falloLaCarga } from '@/compartido/consulta';
import { Permisos } from '@/compartido/permisos';
import { AvisoSinCaja } from '@/components/aviso-sin-caja';
import { EstadoDeError } from '@/components/estado-de-error';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useTienePermiso } from '@/features/auth';
import { TarjetaMesa } from '../componentes/tarjeta-mesa';
import { alDia, INTERVALO_PLANO } from '../consultas';
import { agruparPorZona } from '../zonas';

/**
 * PA-05 · Ruta /salon. El plano del salón en UNA consulta: GET /api/mesas (CU-16) con el resumen del pedido activo de
 * cada mesa (RN-119), que llega en null si el pedido es de otro mesero y la sesión no tiene pedidos.ver_todos (RN-32).
 * Sin caja abierta no se abren pedidos nuevos (RF-24): se desactivan las mesas libres y "Para llevar"; lo ya abierto sigue.
 * Se actualiza cada 15 s con la pestaña visible (RF-08). Tablet horizontal primero.
 */
export function PlanoSalonPagina() {
  const puedeCrear = useTienePermiso(Permisos.PedidosCrear);
  const operaCaja = useTienePermiso(Permisos.CajaOperar);
  const sinCaja = useSinCaja({ habilitado: puedeCrear });
  const mesas = useGetApiMesas(undefined, { query: alDia(INTERVALO_PLANO) });

  return (
    <main className="mx-auto max-w-6xl space-y-6 p-4 sm:p-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold">Salón</h1>
        <div className="flex flex-wrap gap-2">
          <Button asChild variant="outline">
            <Link to="/salon/pedidos">
              <ListOrdered aria-hidden />
              Pedidos de hoy
            </Link>
          </Button>
          {puedeCrear &&
            (sinCaja ? (
              <Button disabled>
                <ShoppingBag aria-hidden />
                Para llevar
              </Button>
            ) : (
              <Button asChild>
                <Link to="/salon/para-llevar/nuevo">
                  <ShoppingBag aria-hidden />
                  Para llevar
                </Link>
              </Button>
            ))}
        </div>
      </header>

      {sinCaja && <AvisoSinCaja operaCaja={operaCaja} />}

      {mesas.isPending ? (
        <CuadriculaCargando />
      ) : falloLaCarga(mesas) ? (
        <EstadoDeError error={mesas.error} onReintentar={() => void mesas.refetch()} />
      ) : mesas.data.length === 0 ? (
        <p className="rounded-lg border bg-card p-6 text-center text-muted-foreground">
          Aún no hay mesas en este local.
        </p>
      ) : (
        <Zonas mesas={mesas.data} puedeCrear={puedeCrear && !sinCaja} />
      )}
    </main>
  );
}

/** Pestañas por zona si hay más de una; si no, la cuadrícula directa. "Sin zona" va al final. */
function Zonas({ mesas, puedeCrear }: { mesas: MesaDto[]; puedeCrear: boolean }) {
  const zonas = agruparPorZona(mesas);
  if (zonas.length === 1) return <Cuadricula mesas={zonas[0]![1]} puedeCrear={puedeCrear} />;

  return (
    <Tabs defaultValue={zonas[0]![0]}>
      <TabsList aria-label="Zonas del salón">
        {zonas.map(([zona, deLaZona]) => (
          <TabsTrigger key={zona} value={zona}>
            {zona} <span className="text-muted-foreground">({deLaZona.length})</span>
          </TabsTrigger>
        ))}
      </TabsList>
      {zonas.map(([zona, deLaZona]) => (
        <TabsContent key={zona} value={zona}>
          <Cuadricula mesas={deLaZona} puedeCrear={puedeCrear} />
        </TabsContent>
      ))}
    </Tabs>
  );
}

function Cuadricula({ mesas, puedeCrear }: { mesas: MesaDto[]; puedeCrear: boolean }) {
  return (
    <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
      {mesas.map((mesa) => (
        <li key={mesa.id} className="grid">
          <TarjetaMesa mesa={mesa} puedeCrear={puedeCrear} />
        </li>
      ))}
    </ul>
  );
}

function CuadriculaCargando() {
  return (
    <div
      className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5"
      aria-busy="true"
    >
      <span className="sr-only">Cargando mesas…</span>
      {Array.from({ length: 8 }, (_, i) => (
        <Skeleton key={i} className="h-28" />
      ))}
    </div>
  );
}
