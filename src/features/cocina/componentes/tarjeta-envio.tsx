import type { ReactNode } from 'react';
import type { PlatoCocinaDto } from '@/api/generado/modelos';
import { diaEnLima, formatearDiaMes, hoyEnLima } from '@/compartido/formato';
import { describirTipo } from '@/compartido/pedido';
import { cn } from '@/compartido/utils';
import type { Envio } from '../envios';

interface Props {
  envio: Envio;
  /** La hora de la vista (useAhora): al pasar la medianoche de Lima, la fecha aparece sola. */
  ahora: Date;
  /** Arriba a la derecha: la espera en la cola, el mesero en el pase. */
  lateral: ReactNode;
  /** Borde de advertencia (envío demorado). Siempre junto a un texto en `lateral`. */
  destacada?: boolean;
  /** Bajo cada plato: su estado y su acción. */
  pie: (plato: PlatoCocinaDto) => ReactNode;
}

/**
 * RF-16 · Un envío: de quién es y sus platos, con cantidad y nombre grandes para leerlos de lejos.
 *
 * RF-19 · El número se reinicia cada día: si el envío no es de hoy en Lima, lleva su fecha ("#1 · 23/12"). Sale de
 * `creadoEn`, el momento en que se mandó a cocina, porque PlatoCocinaDto no trae la fecha del pedido.
 */
export function TarjetaEnvio({ envio, ahora, lateral, destacada = false, pie }: Props) {
  const destino = describirTipo(envio);
  const fecha =
    diaEnLima(envio.creadoEn) === hoyEnLima(ahora) ? null : formatearDiaMes(envio.creadoEn);
  return (
    <li
      aria-label={`Pedido ${envio.pedidoNumero}${fecha ? ` del ${fecha}` : ''}, ${destino}`}
      className={cn(
        'min-w-0 rounded-lg border bg-card',
        destacada && 'border-2 border-advertencia',
      )}
    >
      <header className="flex items-start justify-between gap-3 border-b p-4">
        <div className="shrink-0">
          <h2 className="text-xl font-semibold tabular-nums">
            #{envio.pedidoNumero}
            {fecha && ` · ${fecha}`}
          </h2>
          <p className="text-muted-foreground">{destino}</p>
        </div>
        <div className="flex min-w-0 flex-col items-end gap-1 text-right">{lateral}</div>
      </header>
      <ul className="divide-y">
        {envio.platos.map((plato) => (
          <li
            key={plato.id}
            aria-label={`${plato.cantidad} × ${plato.producto}`}
            className="space-y-3 p-4"
          >
            <p className="text-lg font-semibold break-words">
              <span className="tabular-nums">{plato.cantidad} ×</span> {plato.producto}
            </p>
            {plato.nota && (
              <p className="rounded-md bg-secondary px-3 py-2 font-medium break-words text-secondary-foreground">
                Nota: {plato.nota}
              </p>
            )}
            <div className="flex flex-wrap items-center justify-between gap-2">{pie(plato)}</div>
          </li>
        ))}
      </ul>
    </li>
  );
}
