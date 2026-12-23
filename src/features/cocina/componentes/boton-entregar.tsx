import { useRef } from 'react';
import type { PlatoCocinaDto } from '@/api/generado/modelos';
import { Button } from '@/components/ui/button';
import { useEntregarPlato } from '../acciones';

/** PA-19 · Entregar un plato Listo. Después ya no se puede cancelar (RN-71). */
export function BotonEntregar({ plato }: { plato: PlatoCocinaDto }) {
  const entregar = useEntregarPlato(plato.pedidoId);
  const enviando = useRef(false); // dos toques seguidos llegan antes de que el botón se desactive
  const texto = entregar.isPending ? 'Entregando…' : 'Entregar';

  const alPulsar = () => {
    if (enviando.current) return;
    enviando.current = true;
    entregar.mutate(
      { id: plato.pedidoId, detalleId: plato.id },
      {
        onSettled: () => {
          enviando.current = false;
        },
      },
    );
  };

  return (
    <Button
      size="lg"
      disabled={entregar.isPending}
      aria-label={`${texto}: ${plato.cantidad} × ${plato.producto}`}
      onClick={alPulsar}
    >
      {texto}
    </Button>
  );
}
