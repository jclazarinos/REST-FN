import { keepPreviousData } from '@tanstack/react-query';
import { ChevronRight, ListChecks, Plus, SquareSlash, Tags } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';
import { useGetApiProductos } from '@/api/generado/endpoints/productos/productos';
import type { ProductoDto } from '@/api/generado/modelos';
import { getApiProductosQueryBuscarMax } from '@/api/generado/zod/productos/productos.zod';
import { falloLaCarga } from '@/compartido/consulta';
import { useFiltrosUrl } from '@/compartido/filtros-url';
import { formatearSoles } from '@/compartido/formato';
import { Permisos } from '@/compartido/permisos';
import { cn } from '@/compartido/utils';
import { Buscador } from '@/components/buscador';
import { Campo } from '@/components/campo';
import { EstadoDeError } from '@/components/estado-de-error';
import { Paginas } from '@/components/paginas';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Selector } from '@/components/ui/selector';
import { Skeleton } from '@/components/ui/skeleton';
import { useTienePermiso } from '@/features/auth';
import { DialogoCompletarCarta } from '../componentes/dialogo-completar-carta';
import { useCategorias } from '../consultas';

const TAMANO_PAGINA = 20;

/**
 * PA-28 · Ruta /carta (carta.gestionar). El catálogo de todas las sedes, por nombre: GET /api/productos paginado en el
 * servidor (CU-11). Los filtros van en la URL (?buscar=&categoria=&activos=1&pagina=) y reemplazan la entrada del
 * historial: "atrás" sale de la lista. "Sin publicar" señala lo que ningún local ofrece todavía (RN-20).
 */
export function CartaPagina() {
  const { leer, pagina, cambiar, irAPagina } = useFiltrosUrl<'buscar' | 'categoria' | 'activos'>();
  const buscar = leer('buscar');
  const categoriaId = leer('categoria');
  const soloActivos = leer('activos') === '1';
  const [completando, setCompletando] = useState(false);
  const puedeAgotar = useTienePermiso(Permisos.CartaDisponibilidad);

  const categorias = useCategorias();
  const productos = useGetApiProductos(
    {
      Pagina: pagina,
      Tamano: TAMANO_PAGINA,
      ...(buscar && { Buscar: buscar }),
      ...(categoriaId && { CategoriaId: categoriaId }),
      ...(soloActivos && { SoloActivos: true }),
    },
    { query: { placeholderData: keepPreviousData } },
  );

  const filtrando = !!(buscar || categoriaId || soloActivos);

  return (
    <main className="mx-auto max-w-5xl space-y-6 p-4 sm:p-6">
      <header className="flex flex-wrap items-center gap-3">
        <h1 className="flex-1 text-2xl font-semibold">Carta maestra</h1>
        {puedeAgotar && (
          <Button asChild variant="outline">
            <Link to="/carta/hoy">
              <SquareSlash aria-hidden />
              Agotados de hoy
            </Link>
          </Button>
        )}
        <Button asChild variant="outline">
          <Link to="/carta/categorias">
            <Tags aria-hidden />
            Categorías
          </Link>
        </Button>
        <Button variant="outline" onClick={() => setCompletando(true)}>
          <ListChecks aria-hidden />
          Completar un local
        </Button>
        <Button asChild>
          <Link to="/carta/productos/nuevo">
            <Plus aria-hidden />
            Nuevo producto
          </Link>
        </Button>
      </header>

      <div className="flex flex-wrap items-end gap-3">
        <Buscador
          etiqueta="Buscar por nombre"
          maxLength={getApiProductosQueryBuscarMax}
          valor={buscar}
          onBuscar={(texto) => cambiar('buscar', texto)}
        />
        <div className="w-full sm:w-56">
          <Campo etiqueta="Categoría">
            {(control) => (
              <Selector
                {...control}
                value={categoriaId}
                onChange={(e) => cambiar('categoria', e.target.value)}
              >
                <option value="">Todas</option>
                {categorias.data?.items.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.nombre}
                  </option>
                ))}
              </Selector>
            )}
          </Campo>
        </div>
        <Button
          variant={soloActivos ? 'secondary' : 'outline'}
          aria-pressed={soloActivos}
          className={cn(soloActivos && 'border border-secondary')}
          onClick={() => cambiar('activos', soloActivos ? '' : '1')}
        >
          Solo activos
        </Button>
      </div>

      {productos.isPending ? (
        <div className="grid gap-3" aria-label="Cargando productos" role="status">
          {[1, 2, 3, 4].map((n) => (
            <Skeleton key={n} className="h-20" />
          ))}
        </div>
      ) : falloLaCarga(productos) ? (
        <EstadoDeError error={productos.error} onReintentar={() => void productos.refetch()} />
      ) : productos.data.items.length === 0 ? (
        <p className="rounded-lg border bg-card p-6 text-center text-muted-foreground">
          {pagina > 1
            ? 'No hay más productos en esta página.'
            : filtrando
              ? 'Ningún producto coincide con los filtros.'
              : 'Aún no hay productos. Crea el primero con "Nuevo producto".'}
        </p>
      ) : (
        <ul
          aria-label="Productos"
          aria-busy={productos.isPlaceholderData}
          className={cn(
            'grid gap-3 transition-opacity',
            productos.isPlaceholderData && 'opacity-60',
          )}
        >
          {productos.data.items.map((p) => (
            <FilaProducto key={p.id} producto={p} />
          ))}
        </ul>
      )}

      {productos.data && (
        <Paginas
          pagina={pagina}
          total={productos.data.total}
          tamano={TAMANO_PAGINA}
          onIr={irAPagina}
        />
      )}

      {completando && <DialogoCompletarCarta onCerrar={() => setCompletando(false)} />}
    </main>
  );
}

function FilaProducto({ producto: p }: { producto: ProductoDto }) {
  return (
    <li>
      <Link
        to={`/carta/productos/${p.id}`}
        className="flex min-h-20 items-center gap-4 rounded-lg border bg-card p-4 transition-colors outline-none hover:border-primary focus-visible:ring-[3px] focus-visible:ring-ring/50"
      >
        <span className="min-w-0 flex-1">
          <span className="block font-medium">{p.nombre}</span>{' '}
          <span className="block text-sm text-muted-foreground">{p.categoria}</span>
        </span>{' '}
        <span className="flex flex-wrap justify-end gap-2">
          {!p.activo && <Badge variant="destructive">Inactivo</Badge>}{' '}
          {p.sedes === 0 ? (
            <Badge variant="advertencia">Sin publicar</Badge>
          ) : (
            <Badge variant="secondary">
              {p.sedes === 1 ? 'En 1 local' : `En ${p.sedes} locales`}
            </Badge>
          )}
        </span>{' '}
        <span className="w-24 shrink-0 text-right font-semibold tabular-nums">
          {formatearSoles(p.precioBase)}
        </span>
        <ChevronRight className="size-5 shrink-0 text-muted-foreground" aria-hidden />
      </Link>
    </li>
  );
}
