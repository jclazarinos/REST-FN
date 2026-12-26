import { useEffect, useRef } from 'react';
import { imprimir } from '@/compartido/impresion';
import { ZonaDeImpresion } from '@/components/zona-de-impresion';
import { useSesion } from '@/features/auth';
import { terminarImpresion, useComandaPorImprimir, type ComandaImpresa } from '../comandas';
import { TicketComanda } from './ticket-comanda';

/**
 * PA-61 · Imprime la comanda en la impresora de este equipo (térmica de 80 mm). Va montada una sola vez, en el armazón: al
 * enviar, la pantalla cambia (de la mesa libre a su pedido, de Registrar delivery a su detalle) y el papel no debe depender
 * de cuál quedó abierta.
 */
export function ImpresoraDeComandas() {
  const comanda = useComandaPorImprimir();
  const local = useSesion()?.local?.nombre ?? '';
  const impresa = useRef<ComandaImpresa | null>(null);

  useEffect(() => {
    if (!comanda || impresa.current === comanda) return;
    impresa.current = comanda; // el modo estricto repite los efectos: una sola hoja
    imprimir();
  }, [comanda]);

  useEffect(() => {
    window.addEventListener('afterprint', terminarImpresion);
    return () => {
      window.removeEventListener('afterprint', terminarImpresion);
      terminarImpresion();
    };
  }, []);

  if (!comanda) return null;
  return (
    <ZonaDeImpresion>
      <TicketComanda comanda={comanda} local={local} />
    </ZonaDeImpresion>
  );
}
