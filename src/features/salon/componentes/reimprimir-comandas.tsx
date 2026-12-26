import { Printer } from 'lucide-react';
import type { PedidoDto } from '@/api/generado/modelos';
import { formatearHora } from '@/compartido/formato';
import { Button } from '@/components/ui/button';
import { usePantallaCocina } from '@/features/auth';
import { enviosACocina, reimprimir } from '../comandas';

/**
 * PA-61 · Se atascó el papel o la comanda se envió desde un equipo sin etiquetera: se vuelve a sacar desde aquí. Un botón
 * por envío, para no repetirle a cocina lo que ya preparó.
 */
export function ReimprimirComandas({ pedido }: { pedido: PedidoDto }) {
  const pantallaCocina = usePantallaCocina();
  const envios = enviosACocina(pedido);
  if (pantallaCocina || envios.length === 0) return null;

  return (
    <div className="flex flex-wrap gap-2">
      {envios.map((envio) => (
        <Button key={envio.enviadoEn} variant="outline" onClick={() => reimprimir(pedido, envio)}>
          <Printer aria-hidden />
          {envios.length === 1
            ? 'Reimprimir comanda'
            : `Reimprimir comanda de las ${formatearHora(envio.enviadoEn)}`}
        </Button>
      ))}
    </div>
  );
}
