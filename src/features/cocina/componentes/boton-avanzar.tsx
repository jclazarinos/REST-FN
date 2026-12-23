import { useEffect, useRef, useState } from 'react';
import type { PlatoCocinaDto } from '@/api/generado/modelos';
import { Button } from '@/components/ui/button';
import { useAvanzarPlato } from '../acciones';

/** Tras "Empezar", el botón pasa a ser "Listo" en el mismo sitio: esta pausa evita que un doble toque lo pulse. */
export const PAUSA_TRAS_EMPEZAR = 1_000;

/**
 * PA-18 · El único avance posible del plato: Pendiente → "Empezar", En preparación → "Listo". Desde Pendiente no se ofrece
 * "Listo": no hay vuelta atrás (RN-33) y un toque accidental mandaría al pase un plato sin cocinar.
 */
export function BotonAvanzar({ plato }: { plato: PlatoCocinaDto }) {
  const avanzar = useAvanzarPlato(plato.pedidoId);
  const enviando = useRef(false); // dos toques seguidos llegan antes de que el botón se desactive
  const [enPausa, setEnPausa] = useState(false);

  useEffect(() => {
    if (!enPausa) return;
    const fin = setTimeout(() => setEnPausa(false), PAUSA_TRAS_EMPEZAR);
    return () => clearTimeout(fin);
  }, [enPausa]);

  const empezar = plato.estado === 'Pendiente';
  const texto = empezar
    ? avanzar.isPending
      ? 'Empezando…'
      : 'Empezar'
    : avanzar.isPending
      ? 'Marcando…'
      : 'Listo';

  const alPulsar = () => {
    if (enviando.current) return;
    enviando.current = true;
    avanzar.mutate(
      { detalleId: plato.id, data: { estado: empezar ? 'EnPreparacion' : 'Listo' } },
      {
        onSuccess: () => setEnPausa(empezar),
        onSettled: () => {
          enviando.current = false;
        },
      },
    );
  };

  return (
    <Button
      size="lg"
      variant={empezar ? 'outline' : 'default'}
      disabled={avanzar.isPending || enPausa}
      aria-label={`${texto}: ${plato.cantidad} × ${plato.producto}`}
      onClick={alPulsar}
    >
      {texto}
    </Button>
  );
}
