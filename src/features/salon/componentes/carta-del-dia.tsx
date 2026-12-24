import { useGetApiCarta } from '@/api/generado/endpoints/carta/carta';
import type { ItemCartaDto } from '@/api/generado/modelos';
import { falloLaCarga } from '@/compartido/consulta';
import { formatearSoles } from '@/compartido/formato';
import { EstadoDeError } from '@/components/estado-de-error';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';

/**
 * La carta de hoy (GET /api/carta) para elegir platos: categorías en pestañas según su orden y cada producto como un
 * botón grande con nombre y precio. Agotado = desactivado con la etiqueta "Agotado" (RN-24).
 */
export function CartaDelDia({ onElegir }: { onElegir: (producto: ItemCartaDto) => void }) {
  const carta = useGetApiCarta();

  if (carta.isPending) {
    return (
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-3" aria-busy="true">
        <span className="sr-only">Cargando la carta…</span>
        {Array.from({ length: 6 }, (_, i) => (
          <Skeleton key={i} className="h-20" />
        ))}
      </div>
    );
  }
  if (falloLaCarga(carta)) {
    return <EstadoDeError error={carta.error} onReintentar={() => void carta.refetch()} />;
  }

  const categorias = [...carta.data.categorias]
    .filter((c) => c.productos.length > 0)
    .sort((a, b) => a.orden - b.orden);
  if (categorias.length === 0) {
    return (
      <p className="rounded-lg border bg-card p-6 text-center text-muted-foreground">
        La carta de hoy está vacía.
      </p>
    );
  }

  return (
    <Tabs defaultValue={categorias[0]!.id}>
      <TabsList aria-label="Categorías de la carta">
        {categorias.map((c) => (
          <TabsTrigger key={c.id} value={c.id}>
            {c.nombre}
          </TabsTrigger>
        ))}
      </TabsList>
      {categorias.map((c) => (
        <TabsContent key={c.id} value={c.id}>
          <ul className="grid grid-cols-2 gap-3 xl:grid-cols-3">
            {c.productos.map((p) => (
              <li key={p.productoId} className="grid">
                <BotonProducto producto={p} onElegir={onElegir} />
              </li>
            ))}
          </ul>
        </TabsContent>
      ))}
    </Tabs>
  );
}

function BotonProducto({
  producto,
  onElegir,
}: {
  producto: ItemCartaDto;
  onElegir: (producto: ItemCartaDto) => void;
}) {
  return (
    <button
      type="button"
      disabled={producto.agotado}
      onClick={() => onElegir(producto)}
      className="flex min-h-20 flex-col justify-between gap-2 rounded-lg border bg-card p-3 text-left transition-colors outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 enabled:hover:border-primary enabled:active:bg-accent disabled:bg-muted disabled:text-muted-foreground"
    >
      <span className="font-medium">{producto.nombre}</span>
      <span className="flex items-center justify-between gap-2">
        <span className="tabular-nums">{formatearSoles(producto.precio)}</span>
        {producto.agotado && <Badge variant="apagado">Agotado</Badge>}
      </span>
    </button>
  );
}
