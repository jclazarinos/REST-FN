import type { PlatoCocinaDto } from '@/api/generado/modelos';

/** Los platos que un pedido mandó a cocina juntos: una tarjeta de la cola o del pase. */
export interface Envio {
  /** Estable mientras el envío tenga platos: sirve de `key` en React. */
  clave: string;
  pedidoId: string;
  pedidoNumero: number;
  tipo: PlatoCocinaDto['tipo'];
  mesaNumero: number | null;
  meseroId: string;
  mesero: string;
  creadoEn: string;
  platos: PlatoCocinaDto[];
}

/**
 * RF-16 · Una tarjeta por envío. El backend manda platos sueltos; los que se enviaron juntos comparten `creadoEn` (se
 * guardan en una sola operación). Agrupar por pedido + creadoEn deja un segundo envío de la misma mesa en su propio
 * lugar de la fila. Se conserva el orden del backend (creadoEn, luego id): un Map itera por orden de inserción.
 */
export function agruparPorEnvio(platos: readonly PlatoCocinaDto[]): Envio[] {
  const envios = new Map<string, Envio>();
  for (const plato of platos) {
    const clave = `${plato.pedidoId}|${plato.creadoEn}`;
    const envio = envios.get(clave);
    if (envio) {
      envio.platos.push(plato);
      continue;
    }
    envios.set(clave, {
      clave,
      pedidoId: plato.pedidoId,
      pedidoNumero: plato.pedidoNumero,
      tipo: plato.tipo,
      mesaNumero: plato.mesaNumero,
      meseroId: plato.meseroId,
      mesero: plato.mesero,
      creadoEn: plato.creadoEn,
      platos: [plato],
    });
  }
  return [...envios.values()];
}
