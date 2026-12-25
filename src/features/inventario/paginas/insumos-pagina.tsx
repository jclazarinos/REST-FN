import { keepPreviousData } from '@tanstack/react-query';
import { EllipsisVertical, Plus } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';
import { useGetApiInventarioInsumos } from '@/api/generado/endpoints/inventario/inventario';
import type { InsumoDto } from '@/api/generado/modelos';
import { getApiInventarioInsumosQueryBuscarMax } from '@/api/generado/zod/inventario/inventario.zod';
import { falloLaCarga } from '@/compartido/consulta';
import { useFiltrosUrl } from '@/compartido/filtros-url';
import { Permisos } from '@/compartido/permisos';
import { cn } from '@/compartido/utils';
import { Buscador } from '@/components/buscador';
import { EstadoDeError } from '@/components/estado-de-error';
import { FiltroOpciones } from '@/components/filtro-opciones';
import { Paginas } from '@/components/paginas';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Interruptor } from '@/components/ui/interruptor';
import { Skeleton } from '@/components/ui/skeleton';
import { useTienePermiso } from '@/features/auth';
import { conUnidad, costoLegible } from '../cantidades';
import { DialogoInsumo } from '../componentes/dialogo-insumo';
import { DialogoMerma } from '../componentes/dialogo-merma';
import { DialogoMinimo } from '../componentes/dialogo-minimo';

const TAMANO_PAGINA = 20;

type Accion = 'editar' | 'minimo' | 'merma';

/**
 * PA-55 · Ruta /inventario (inventario.operar o insumos.gestionar). El stock de este local (CU-71), los filtros en la URL.
 * Crear y editar insumos es de los dueños (insumos.gestionar); mover el stock, de quien opera el inventario del local.
 */
export function InsumosPagina() {
  const opera = useTienePermiso(Permisos.InventarioOperar);
  const gestiona = useTienePermiso(Permisos.InsumosGestionar);
  const { leer, pagina, cambiar, irAPagina } = useFiltrosUrl<'buscar' | 'ver' | 'inactivos'>();
  const buscar = leer('buscar');
  const bajoMinimo = leer('ver') === 'faltan';
  const conInactivos = leer('inactivos') === 'si';
  const [creando, setCreando] = useState(false);
  const [abierto, setAbierto] = useState<{ accion: Accion; insumo: InsumoDto } | null>(null);
  const cerrar = () => setAbierto(null);

  const soloActivos = !conInactivos && { SoloActivos: true };
  const insumos = useGetApiInventarioInsumos(
    {
      Pagina: pagina,
      Tamano: TAMANO_PAGINA,
      ...(buscar && { Buscar: buscar }),
      ...(bajoMinimo && { SoloBajoMinimo: true }),
      ...soloActivos,
    },
    { query: { placeholderData: keepPreviousData, staleTime: 0 } },
  );
  // Cuántos faltan se ve siempre, sin tener que filtrar: es la alerta de lo que hay que comprar.
  const faltan = useGetApiInventarioInsumos(
    { Tamano: 1, SoloBajoMinimo: true, ...soloActivos },
    { query: { placeholderData: keepPreviousData, staleTime: 0 } },
  ).data?.total;
  // Tras un 409 la lista se recarga: el diálogo abierto debe ver la ficha nueva, no la copia con la que se abrió.
  const insumo = insumos.data?.items.find((i) => i.id === abierto?.insumo.id) ?? abierto?.insumo;

  return (
    <main className="mx-auto max-w-4xl space-y-6 p-4 sm:p-6">
      <header className="flex flex-wrap items-center gap-3">
        <h1 className="flex-1 text-2xl font-semibold">Inventario</h1>
        <div className="flex flex-wrap gap-2">
          {opera && (
            <>
              <Button asChild variant="outline">
                <Link to="/inventario/movimientos">Movimientos</Link>
              </Button>
              <Button asChild variant="outline">
                <Link to="/inventario/conteo">Conteo físico</Link>
              </Button>
            </>
          )}
          {gestiona && (
            <Button variant={opera ? 'outline' : 'default'} onClick={() => setCreando(true)}>
              <Plus aria-hidden />
              Nuevo insumo
            </Button>
          )}
          {opera && (
            <Button asChild>
              <Link to="/inventario/compra">Registrar compra</Link>
            </Button>
          )}
        </div>
      </header>

      <div className="space-y-4">
        <Buscador
          etiqueta="Buscar por nombre"
          maxLength={getApiInventarioInsumosQueryBuscarMax}
          valor={buscar}
          onBuscar={(texto) => cambiar('buscar', texto)}
        />
        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
          <FiltroOpciones
            etiqueta="Filtrar por stock"
            opciones={[
              { valor: '', texto: 'Todos' },
              {
                valor: 'faltan',
                texto: faltan === undefined ? 'Bajo el mínimo' : `Bajo el mínimo (${faltan})`,
              },
            ]}
            valor={bajoMinimo ? 'faltan' : ''}
            onCambiar={(valor) => cambiar('ver', valor)}
          />
          <Interruptor
            etiqueta="Incluir inactivos"
            ayuda="Insumos que ya no se usan."
            checked={conInactivos}
            onChange={(e) => cambiar('inactivos', e.target.checked ? 'si' : '')}
          />
        </div>
      </div>

      {insumos.isPending ? (
        <div className="grid gap-3" aria-label="Cargando insumos" role="status">
          {[1, 2, 3].map((n) => (
            <Skeleton key={n} className="h-20" />
          ))}
        </div>
      ) : falloLaCarga(insumos) ? (
        <EstadoDeError error={insumos.error} onReintentar={() => void insumos.refetch()} />
      ) : insumos.data.items.length === 0 ? (
        <p className="rounded-lg border bg-card p-6 text-center text-muted-foreground">
          {buscar
            ? 'Ningún insumo coincide con esa búsqueda.'
            : bajoMinimo
              ? 'Ningún insumo está bajo el mínimo.'
              : pagina > 1
                ? 'No hay más insumos en esta página.'
                : gestiona
                  ? 'Aún no hay insumos. Crea el primero con "Nuevo insumo".'
                  : 'Aún no hay insumos. Los crea quien gestiona los insumos de la empresa.'}
        </p>
      ) : (
        <ul
          aria-label="Insumos"
          aria-busy={insumos.isPlaceholderData}
          className={cn('grid gap-3 transition-opacity', insumos.isPlaceholderData && 'opacity-60')}
        >
          {insumos.data.items.map((i) => (
            <FilaInsumo
              key={i.id}
              insumo={i}
              opera={opera}
              gestiona={gestiona}
              onAccion={(accion) => setAbierto({ accion, insumo: i })}
            />
          ))}
        </ul>
      )}

      {insumos.data && (
        <Paginas
          pagina={pagina}
          total={insumos.data.total}
          tamano={TAMANO_PAGINA}
          onIr={irAPagina}
        />
      )}

      {creando && <DialogoInsumo insumo={null} onCerrar={() => setCreando(false)} />}
      {insumo && abierto?.accion === 'editar' && (
        <DialogoInsumo insumo={insumo} onCerrar={cerrar} />
      )}
      {insumo && abierto?.accion === 'minimo' && (
        <DialogoMinimo insumo={insumo} onCerrar={cerrar} />
      )}
      {insumo && abierto?.accion === 'merma' && <DialogoMerma insumo={insumo} onCerrar={cerrar} />}
    </main>
  );
}

function FilaInsumo({
  insumo: i,
  opera,
  gestiona,
  onAccion,
}: {
  insumo: InsumoDto;
  opera: boolean;
  gestiona: boolean;
  onAccion: (accion: Accion) => void;
}) {
  return (
    <li className="flex min-h-20 items-center gap-4 rounded-lg border bg-card p-4">
      <span className="min-w-0 flex-1 text-sm break-words text-muted-foreground">
        <span className="block text-base font-medium text-foreground">{i.nombre}</span>{' '}
        <span className="block">
          {i.stockMinimo > 0 ? `Mínimo ${conUnidad(i.stockMinimo, i.unidad)}` : 'Sin mínimo'}
          {' · '}
          {i.costo > 0 ? costoLegible(i.costo, i.unidad) : 'Sin costo'}
        </span>
      </span>{' '}
      <span className="flex shrink-0 flex-col items-end gap-1">
        <span className="text-lg font-semibold tabular-nums">{conUnidad(i.stock, i.unidad)}</span>{' '}
        {i.stock < 0 ? (
          <Badge variant="destructive">Falta registrar una compra</Badge>
        ) : (
          i.bajoMinimo && <Badge variant="advertencia">Bajo el mínimo</Badge>
        )}{' '}
        {!i.activo && <Badge variant="apagado">Inactivo</Badge>}
      </span>
      {/* modal={false}: el menú se cierra a la vez que se abre el diálogo y, siendo modal, dejaría la página sin toques. */}
      <DropdownMenu modal={false}>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon" aria-label={`Acciones de ${i.nombre}`}>
            <EllipsisVertical aria-hidden />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          {opera && (
            <>
              <DropdownMenuItem onSelect={() => onAccion('merma')}>
                Registrar merma
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => onAccion('minimo')}>
                Mínimo y costo
              </DropdownMenuItem>
              <DropdownMenuItem asChild>
                <Link to={`/inventario/movimientos?insumo=${i.id}`}>Ver movimientos</Link>
              </DropdownMenuItem>
            </>
          )}
          {gestiona && (
            <DropdownMenuItem onSelect={() => onAccion('editar')}>Editar insumo</DropdownMenuItem>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
    </li>
  );
}
