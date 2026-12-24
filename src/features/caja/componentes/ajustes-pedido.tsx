import { zodResolver } from '@hookform/resolvers/zod';
import { keepPreviousData } from '@tanstack/react-query';
import { useEffect, useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { useGetApiClientes } from '@/api/generado/endpoints/clientes/clientes';
import {
  useDeleteApiPedidosPedidoIdPromocion,
  useGetApiPedidosPedidoIdPromociones,
  usePutApiPedidosPedidoIdCliente,
  usePutApiPedidosPedidoIdPromocion,
} from '@/api/generado/endpoints/pedido-promociones/pedido-promociones';
import { usePutApiPedidosIdDescuento } from '@/api/generado/endpoints/pedidos/pedidos';
import type { PedidoDto } from '@/api/generado/modelos';
import { falloLaCarga } from '@/compartido/consulta';
import { formatearSoles } from '@/compartido/formato';
import { aCentimos, esquemaMonto } from '@/compartido/montos';
import { EstadoDeError } from '@/components/estado-de-error';
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { CampoSoles } from '@/components/ui/campo-soles';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';

const META = { meta: { errorEnPantalla: true } } as const;

interface PropsAjuste {
  abierto: boolean;
  pedido: PedidoDto;
  onCerrar: () => void;
  onHecho: (mensaje: string) => void;
  onError: (error: unknown) => void;
}

// ---------- Descuento (CU-22, pedidos.aplicar_descuento) ----------

/** Descuento manual en soles; 0 lo quita. No puede superar el subtotal (RN). Con la cuenta dividida, el backend lo rechaza. */
export function DialogoDescuento(props: PropsAjuste) {
  return (
    <AlertDialog open={props.abierto} onOpenChange={(a) => !a && props.onCerrar()}>
      {props.abierto && <FormularioDescuento {...props} />}
    </AlertDialog>
  );
}

function FormularioDescuento({ pedido, onHecho, onError }: PropsAjuste) {
  const esquema = useMemo(
    () =>
      z.object({
        monto: esquemaMonto().refine(
          (m) => aCentimos(m) <= aCentimos(pedido.subtotal),
          `No puede superar el subtotal (${formatearSoles(pedido.subtotal)}).`,
        ),
      }),
    [pedido.subtotal],
  );
  const form = useForm<z.input<typeof esquema>, unknown, z.output<typeof esquema>>({
    resolver: zodResolver(esquema),
    defaultValues: { monto: pedido.descuento > 0 ? pedido.descuento.toFixed(2) : '' },
  });
  const descontar = usePutApiPedidosIdDescuento({ mutation: META });
  const error = form.formState.errors.monto?.message;

  const enviar = form.handleSubmit(({ monto }) =>
    descontar.mutate(
      { id: pedido.id, data: { monto } },
      {
        onSuccess: () => onHecho(monto > 0 ? 'Descuento aplicado.' : 'Descuento quitado.'),
        onError,
      },
    ),
  );

  return (
    <AlertDialogContent>
      <AlertDialogHeader>
        <AlertDialogTitle>Descuento del pedido n.º {pedido.numero}</AlertDialogTitle>
        <AlertDialogDescription>
          Subtotal: {formatearSoles(pedido.subtotal)}. Escribe 0 para quitar el descuento.
        </AlertDialogDescription>
      </AlertDialogHeader>
      <form id="form-descuento" onSubmit={enviar} noValidate className="space-y-2">
        <Label htmlFor="descuento-monto">Descuento</Label>
        <CampoSoles
          id="descuento-monto"
          autoFocus
          aria-invalid={!!error}
          aria-describedby={error ? 'descuento-error' : undefined}
          {...form.register('monto')}
        />
        {error && (
          <p id="descuento-error" className="text-sm text-destructive">
            {error}
          </p>
        )}
      </form>
      <AlertDialogFooter>
        <AlertDialogCancel disabled={descontar.isPending}>Volver</AlertDialogCancel>
        <Button type="submit" form="form-descuento" disabled={descontar.isPending}>
          {descontar.isPending ? 'Aplicando…' : 'Aplicar descuento'}
        </Button>
      </AlertDialogFooter>
    </AlertDialogContent>
  );
}

// ---------- Promoción (CU-54, promociones.aplicar) ----------

/** Las promociones que hoy se le pueden aplicar, con el descuento que darían (mayor primero). */
export function DialogoPromocion(props: PropsAjuste) {
  return (
    <AlertDialog open={props.abierto} onOpenChange={(a) => !a && props.onCerrar()}>
      {props.abierto && <ListaPromociones {...props} />}
    </AlertDialog>
  );
}

function ListaPromociones({ pedido, onHecho, onError }: PropsAjuste) {
  const aplicables = useGetApiPedidosPedidoIdPromociones(pedido.id);
  const aplicar = usePutApiPedidosPedidoIdPromocion({ mutation: META });
  const quitar = useDeleteApiPedidosPedidoIdPromocion({ mutation: META });
  const ocupado = aplicar.isPending || quitar.isPending;

  return (
    <AlertDialogContent>
      <AlertDialogHeader>
        <AlertDialogTitle>Promoción del pedido n.º {pedido.numero}</AlertDialogTitle>
        <AlertDialogDescription>
          {pedido.promocion ? `Aplicada: ${pedido.promocion.nombre}.` : 'Sin promoción.'}
        </AlertDialogDescription>
      </AlertDialogHeader>
      <div className="max-h-[50dvh] overflow-y-auto">
        {aplicables.isPending ? (
          <Skeleton className="h-24" />
        ) : falloLaCarga(aplicables) ? (
          <EstadoDeError error={aplicables.error} onReintentar={() => void aplicables.refetch()} />
        ) : aplicables.data.length === 0 ? (
          <p className="text-sm text-muted-foreground">Hoy no hay promociones para este pedido.</p>
        ) : (
          <ul className="divide-y rounded-lg border">
            {aplicables.data.map((p) => (
              <li key={p.id} className="flex items-center justify-between gap-3 p-3">
                <div className="min-w-0">
                  <p className="font-medium">{p.nombre}</p>
                  {p.descripcion && (
                    <p className="text-sm text-muted-foreground">{p.descripcion}</p>
                  )}
                  <p className="text-sm tabular-nums">Descuento: {formatearSoles(p.descuento)}</p>
                </div>
                <Button
                  variant="outline"
                  disabled={ocupado || pedido.promocion?.id === p.id}
                  aria-label={`Aplicar ${p.nombre}`}
                  onClick={() =>
                    aplicar.mutate(
                      { pedidoId: pedido.id, data: { promocionId: p.id } },
                      { onSuccess: () => onHecho(`Promoción "${p.nombre}" aplicada.`), onError },
                    )
                  }
                >
                  {pedido.promocion?.id === p.id ? 'Aplicada' : 'Aplicar'}
                </Button>
              </li>
            ))}
          </ul>
        )}
      </div>
      <AlertDialogFooter>
        <AlertDialogCancel disabled={ocupado}>Volver</AlertDialogCancel>
        {pedido.promocion && (
          <Button
            variant="ghost"
            className="text-destructive"
            disabled={ocupado}
            onClick={() =>
              quitar.mutate(
                { pedidoId: pedido.id },
                { onSuccess: () => onHecho('Promoción quitada.'), onError },
              )
            }
          >
            Quitar promoción
          </Button>
        )}
      </AlertDialogFooter>
    </AlertDialogContent>
  );
}

// ---------- Cliente (CU-53, clientes.gestionar) ----------

/** Busca un cliente ya registrado (por nombre, documento o teléfono) y lo asocia al pedido. Crearlo es de Gestión. */
export function DialogoCliente(props: PropsAjuste) {
  return (
    <AlertDialog open={props.abierto} onOpenChange={(a) => !a && props.onCerrar()}>
      {props.abierto && <BuscarCliente {...props} />}
    </AlertDialog>
  );
}

function BuscarCliente({ pedido, onHecho, onError }: PropsAjuste) {
  const [texto, setTexto] = useState('');
  const buscar = useConRetardo(texto.trim(), 300);
  const clientes = useGetApiClientes(
    { Buscar: buscar, Tamano: 10 },
    { query: { enabled: buscar.length >= 2, placeholderData: keepPreviousData } },
  );
  const asignar = usePutApiPedidosPedidoIdCliente({ mutation: META });

  function cambiar(clienteId: string | null, mensaje: string) {
    asignar.mutate(
      { pedidoId: pedido.id, data: { clienteId } },
      { onSuccess: () => onHecho(mensaje), onError },
    );
  }

  return (
    <AlertDialogContent>
      <AlertDialogHeader>
        <AlertDialogTitle>Cliente del pedido n.º {pedido.numero}</AlertDialogTitle>
        <AlertDialogDescription>
          {pedido.cliente ? `Asociado: ${pedido.cliente.nombres}.` : 'Sin cliente asociado.'}
        </AlertDialogDescription>
      </AlertDialogHeader>
      <div className="space-y-2">
        <Label htmlFor="buscar-cliente">Buscar cliente</Label>
        <Input
          id="buscar-cliente"
          autoFocus
          autoComplete="off"
          placeholder="Nombre, documento o teléfono"
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
        />
      </div>
      <div className="max-h-[40dvh] overflow-y-auto">
        {buscar.length < 2 ? (
          <p className="text-sm text-muted-foreground">Escribe al menos 2 letras o números.</p>
        ) : clientes.isPending ? (
          <Skeleton className="h-16" />
        ) : falloLaCarga(clientes) ? (
          <EstadoDeError error={clientes.error} onReintentar={() => void clientes.refetch()} />
        ) : clientes.data.items.length === 0 ? (
          <p className="text-sm text-muted-foreground">No hay clientes con "{buscar}".</p>
        ) : (
          <ul className="divide-y rounded-lg border">
            {clientes.data.items.map((c) => (
              <li key={c.id} className="flex items-center justify-between gap-3 p-3">
                <div className="min-w-0">
                  <p className="truncate font-medium">{c.nombres}</p>
                  <p className="text-sm text-muted-foreground">
                    {[c.tipoDoc && c.numDoc ? `${c.tipoDoc} ${c.numDoc}` : null, c.telefono]
                      .filter(Boolean)
                      .join(' · ')}
                  </p>
                </div>
                <Button
                  variant="outline"
                  aria-label={`Asociar a ${c.nombres}`}
                  disabled={asignar.isPending || pedido.cliente?.id === c.id}
                  onClick={() => cambiar(c.id, `Cliente ${c.nombres} asociado.`)}
                >
                  {pedido.cliente?.id === c.id ? 'Asociado' : 'Asociar'}
                </Button>
              </li>
            ))}
          </ul>
        )}
      </div>
      <AlertDialogFooter>
        <AlertDialogCancel disabled={asignar.isPending}>Volver</AlertDialogCancel>
        {pedido.cliente && (
          <Button
            variant="ghost"
            className="text-destructive"
            disabled={asignar.isPending}
            onClick={() => cambiar(null, 'Cliente quitado del pedido.')}
          >
            Quitar cliente
          </Button>
        )}
      </AlertDialogFooter>
    </AlertDialogContent>
  );
}

/** El valor, pero solo cuando dejó de cambiar `ms` milisegundos (búsqueda con retardo, /diseno-ui). */
function useConRetardo(valor: string, ms: number) {
  const [estable, setEstable] = useState(valor);
  useEffect(() => {
    const t = setTimeout(() => setEstable(valor), ms);
    return () => clearTimeout(t);
  }, [valor, ms]);
  return estable;
}
