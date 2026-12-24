import { ArrowLeft } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { Link } from 'react-router';
import { useGetApiCarta } from '@/api/generado/endpoints/carta/carta';
import type { ItemCartaDto } from '@/api/generado/modelos';
import { falloLaCarga } from '@/compartido/consulta';
import { formatearSoles } from '@/compartido/formato';
import { Permisos } from '@/compartido/permisos';
import { CampoTexto } from '@/components/campo-texto';
import { EstadoDeError } from '@/components/estado-de-error';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { useTienePermiso } from '@/features/auth';
import { useDisponibilidad } from '../disponibilidad';

/** "limon" encuentra "Limón": en la tablet casi nadie escribe las tildes. */
const sinTildes = (texto: string) =>
  texto
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase();

/**
 * PA-33 · Ruta /carta/hoy (carta.disponibilidad), y también /carta para quien no tiene carta.gestionar. La carta de hoy
 * del local de la sesión (CU-14): un toque marca agotado y otro repone, sin confirmación (CU-13).
 *
 * Un plato agotado aparece arriba y TAMBIÉN sigue en su categoría: si se fuera de su sitio, los de abajo subirían y un
 * segundo toque caería en otro plato.
 */
export function AgotadosPagina() {
  const carta = useGetApiCarta();
  const { cambiar, guardando } = useDisponibilidad();
  const puedeGestionar = useTienePermiso(Permisos.CartaGestionar);
  const [buscar, setBuscar] = useState('');

  const texto = sinTildes(buscar.trim());
  const categorias = [...(carta.data?.categorias ?? [])]
    .sort((a, b) => a.orden - b.orden)
    .map((c) => ({
      ...c,
      productos: c.productos.filter((p) => sinTildes(p.nombre).includes(texto)),
    }))
    .filter((c) => c.productos.length > 0);
  const agotados = categorias.flatMap((c) => c.productos.filter((p) => p.agotado));

  const fila = (p: ItemCartaDto) => (
    <Fila
      key={p.productoId}
      producto={p}
      guardando={guardando.has(p.productoId)}
      onCambiar={() => cambiar(p)}
    />
  );

  return (
    <main className="mx-auto max-w-4xl space-y-6 p-4 sm:p-6">
      <header className="space-y-1">
        <div className="flex items-center gap-3">
          {puedeGestionar && (
            <Button asChild variant="ghost" size="icon" aria-label="Volver a la carta">
              <Link to="/carta">
                <ArrowLeft aria-hidden />
              </Link>
            </Button>
          )}
          <h1 className="text-2xl font-semibold">Agotados de hoy</h1>
        </div>
        <p className="text-sm text-muted-foreground">
          Lo que marques no se puede pedir hoy en este local. Mañana vuelve a estar disponible.
        </p>
      </header>

      {carta.isPending ? (
        <div className="grid gap-3" aria-label="Cargando la carta" role="status">
          {[1, 2, 3, 4].map((n) => (
            <Skeleton key={n} className="h-18" />
          ))}
        </div>
      ) : falloLaCarga(carta) ? (
        <EstadoDeError error={carta.error} onReintentar={() => void carta.refetch()} />
      ) : (
        <>
          <CampoTexto
            etiqueta="Buscar un plato"
            type="search"
            maxLength={100}
            value={buscar}
            onChange={(e) => setBuscar(e.target.value)}
          />
          {agotados.length > 0 && (
            <Lista titulo={`Agotados (${agotados.length})`}>{agotados.map(fila)}</Lista>
          )}
          {categorias.map((c) => (
            <Lista key={c.id} titulo={c.nombre}>
              {c.productos.map(fila)}
            </Lista>
          ))}
          {categorias.length === 0 && (
            <p className="rounded-lg border bg-card p-6 text-center text-muted-foreground">
              {texto
                ? `Ningún plato de hoy coincide con "${buscar.trim()}".`
                : 'La carta de hoy está vacía.'}
            </p>
          )}
        </>
      )}
    </main>
  );
}

function Lista({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <section className="space-y-3">
      <h2 className="text-lg font-medium">{titulo}</h2>
      <ul aria-label={titulo} className="divide-y rounded-lg border bg-card">
        {children}
      </ul>
    </section>
  );
}

function Fila({
  producto,
  guardando,
  onCambiar,
}: {
  producto: ItemCartaDto;
  guardando: boolean;
  onCambiar: () => void;
}) {
  const { nombre, precio, agotado } = producto;
  return (
    <li className="flex min-h-18 items-center gap-4 px-4 py-3">
      <span className="min-w-0 flex-1">
        <span className="block font-medium">{nombre}</span>{' '}
        <span className="block text-sm text-muted-foreground tabular-nums">
          {formatearSoles(precio)}
        </span>
      </span>{' '}
      {agotado && <Badge variant="apagado">Agotado</Badge>}
      <Button
        variant="outline"
        size="lg"
        className="w-40 px-3 text-sm"
        disabled={guardando}
        aria-label={agotado ? `Reponer ${nombre}` : `Marcar agotado ${nombre}`}
        onClick={onCambiar}
      >
        {guardando ? 'Guardando…' : agotado ? 'Reponer' : 'Marcar agotado'}
      </Button>
    </li>
  );
}
