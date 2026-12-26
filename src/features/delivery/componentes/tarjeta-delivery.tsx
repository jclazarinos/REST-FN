import { ChefHat, MapPin, PackageCheck, Phone } from 'lucide-react';
import { Link } from 'react-router';
import type { EntregaResumenDto } from '@/api/generado/modelos';
import { formatearDia, formatearHora, formatearSoles } from '@/compartido/formato';
import { Badge } from '@/components/ui/badge';
import { usePantallaCocina } from '@/features/auth';
import { ESTADO_COBRO, ESTADO_ENTREGA } from '../estados';

/**
 * PA-20 · Un delivery del panel. Toda la tarjeta abre el detalle (el enlace del número la cubre con `after:`), salvo el
 * teléfono, que queda por encima y llama. Con la entrega Pendiente dice si ya puede salir (RN-75);
 * sin pantalla de cocina nadie lo sabe (RN-162) y queda en "Por despachar".
 */
export function TarjetaDelivery({ entrega: e, hoy }: { entrega: EntregaResumenDto; hoy: string }) {
  const pantallaCocina = usePantallaCocina();
  const entrega = ESTADO_ENTREGA[e.estado];
  const cobro = ESTADO_COBRO[e.estadoPedido];
  return (
    <li
      aria-label={`Delivery n.º ${e.numero}`}
      className="relative flex min-w-0 flex-col gap-2 rounded-lg border bg-card p-4 transition-colors hover:border-primary"
    >
      <div className="flex items-start justify-between gap-3">
        <Link
          to={`/delivery/${e.pedidoId}`}
          className="text-lg font-semibold outline-none after:absolute after:inset-0 after:rounded-lg focus-visible:after:ring-[3px] focus-visible:after:ring-ring/50"
        >
          Pedido n.º {e.numero}
        </Link>
        <span className="text-sm text-muted-foreground tabular-nums">
          {e.fecha !== hoy && `${formatearDia(e.fecha)} · `}
          {formatearHora(e.creadoEn)}
        </span>
      </div>

      <div className="flex flex-wrap gap-1.5">
        {e.estado !== 'Pendiente' || !pantallaCocina ? (
          <Badge variant={entrega.variante}>{entrega.texto}</Badge>
        ) : e.platosEnCocina > 0 ? (
          <Badge variant="advertencia">
            <ChefHat aria-hidden />
            {e.platosEnCocina === 1 ? 'Falta 1 plato' : `Faltan ${e.platosEnCocina} platos`}
          </Badge>
        ) : (
          <Badge variant="exito">
            <PackageCheck aria-hidden />
            Listo para salir
          </Badge>
        )}
        <Badge variant={cobro.variante}>{cobro.texto}</Badge>
      </div>

      <p className="flex items-start gap-2 text-sm">
        <MapPin className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
        <span className="min-w-0 break-words">{e.direccion}</span>
      </p>

      <div className="mt-auto flex items-end justify-between gap-3 text-sm">
        <div className="min-w-0">
          <p className="truncate">{e.nombreContacto}</p>
          <a
            href={`tel:${e.telefonoContacto.replace(/\s/g, '')}`}
            aria-label={`Llamar a ${e.nombreContacto}, ${e.telefonoContacto}`}
            className="relative z-10 inline-flex min-h-11 items-center gap-2 font-medium text-primary underline-offset-4 hover:underline"
          >
            <Phone className="size-4" aria-hidden />
            {e.telefonoContacto}
          </a>
        </div>
        <span className="pb-2.5 text-base font-semibold tabular-nums">
          {formatearSoles(e.total)}
        </span>
      </div>
    </li>
  );
}
