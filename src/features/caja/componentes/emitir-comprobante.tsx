import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { CircleAlert, Printer, Search } from 'lucide-react';
import { useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { z } from 'zod';
import {
  useObtenerComprobante,
  usePostApiPedidosPedidoIdCuentasNumeroComprobantes,
} from '@/api/generado/endpoints/comprobantes/comprobantes';
import { getGetApiDocumentosTipoNumeroQueryOptions } from '@/api/generado/endpoints/documentos/documentos';
import type {
  ComprobanteDto,
  CuentaDto,
  DocumentoConsultadoDto,
  TipoComprobante,
  TipoDocumentoCliente,
} from '@/api/generado/modelos';
import { mensajeDeError, mostrarEnFormulario } from '@/compartido/errores';
import { formatearSoles } from '@/compartido/formato';
import { imprimir } from '@/compartido/impresion';
import { aCentimos } from '@/compartido/montos';
import { cn } from '@/compartido/utils';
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
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import { ZonaDeImpresion } from '@/components/zona-de-impresion';
import { nombreDeCuenta, TEXTO_SUNAT, TEXTO_TIPO_COMPROBANTE } from '../estados';
import { TicketComprobante } from './ticket-comprobante';

/** Una boleta desde este monto necesita el documento del cliente (regla de SUNAT; el backend responde 422). */
export const BOLETA_CON_DOCUMENTO = 700;

const TIPOS: { tipo: TipoComprobante; texto: string }[] = [
  { tipo: 'Boleta', texto: 'Boleta' },
  { tipo: 'Factura', texto: 'Factura' },
  { tipo: 'NotaVenta', texto: 'Nota de venta' },
];

const DOCUMENTOS: { tipo: TipoDocumentoCliente; texto: string }[] = [
  { tipo: 'Ninguno', texto: 'Sin documento' },
  { tipo: 'DNI', texto: 'DNI' },
  { tipo: 'RUC', texto: 'RUC' },
  { tipo: 'CE', texto: 'CE' },
];

interface Props {
  pedidoId: string;
  /** La cuenta pagada (null = cerrado). */
  cuenta: CuentaDto | null;
  local: string;
  onCerrar: () => void;
  onEmitido: (comprobante: ComprobanteDto) => void;
}

/**
 * PA-11 · Emitir comprobante de una cuenta PAGADA (CU-33, RN-87). Con DNI o RUC, "Buscar" completa nombre y dirección
 * (CU-38). Las reglas de SUNAT se validan antes de enviar (el backend las exige igual). Emitido, se imprime en el ticket
 * de 80 mm (RF-13).
 */
export function EmitirComprobante(props: Props) {
  return (
    <AlertDialog open={!!props.cuenta} onOpenChange={(a) => !a && props.onCerrar()}>
      {props.cuenta && <EmitirYMostrar {...props} cuenta={props.cuenta} />}
    </AlertDialog>
  );
}

/** Montado solo mientras el diálogo está abierto: al emitir, muestra el comprobante para imprimirlo. */
function EmitirYMostrar(props: Props & { cuenta: CuentaDto }) {
  const [emitido, setEmitido] = useState<ComprobanteDto | null>(null);
  return emitido ? (
    <Emitido comprobante={emitido} local={props.local} />
  ) : (
    <Formulario
      {...props}
      onEmitido={(comprobante) => {
        setEmitido(comprobante);
        props.onEmitido(comprobante);
      }}
    />
  );
}

/**
 * PA-10 · Reimprimir un comprobante vigente de la cuenta (CuentaDto.comprobantes, CU-47): se pide completo con
 * GET /api/comprobantes/{id} (CU-49, comprobantes.emitir, el mismo permiso que emitir) y se muestra con su ticket.
 */
export function ReimprimirComprobante({
  comprobanteId,
  local,
  onCerrar,
}: {
  comprobanteId: string | null;
  local: string;
  onCerrar: () => void;
}) {
  return (
    <AlertDialog open={!!comprobanteId} onOpenChange={(a) => !a && onCerrar()}>
      {comprobanteId && <CargarComprobante id={comprobanteId} local={local} />}
    </AlertDialog>
  );
}

function CargarComprobante({ id, local }: { id: string; local: string }) {
  const comprobante = useObtenerComprobante(id);
  if (comprobante.data) return <Emitido comprobante={comprobante.data} local={local} />;
  return (
    <AlertDialogContent>
      <AlertDialogHeader>
        <AlertDialogTitle>Reimprimir comprobante</AlertDialogTitle>
        <AlertDialogDescription>
          {comprobante.isPending ? 'Cargando el comprobante…' : 'No se pudo cargar el comprobante.'}
        </AlertDialogDescription>
      </AlertDialogHeader>
      {comprobante.isPending ? (
        <Skeleton className="h-24" />
      ) : (
        <EstadoDeError error={comprobante.error} onReintentar={() => void comprobante.refetch()} />
      )}
      <AlertDialogFooter>
        <AlertDialogCancel>Volver</AlertDialogCancel>
      </AlertDialogFooter>
    </AlertDialogContent>
  );
}

function esquemaComprobante(monto: number) {
  return z
    .object({
      tipo: z.enum(['Boleta', 'Factura', 'NotaVenta']),
      clienteTipoDoc: z.enum(['Ninguno', 'DNI', 'RUC', 'CE']),
      clienteNumDoc: z.string().trim(),
      clienteNombre: z.string().trim().max(200, 'Hasta 200 caracteres.'),
      clienteDireccion: z.string().trim().max(250, 'Hasta 250 caracteres.'),
    })
    .superRefine((v, ctx) => {
      const falta = (path: keyof typeof v, message: string) =>
        ctx.addIssue({ code: 'custom', path: [path], message });
      if (v.clienteTipoDoc === 'DNI' && !/^\d{8}$/.test(v.clienteNumDoc))
        falta('clienteNumDoc', 'El DNI tiene 8 dígitos.');
      if (v.clienteTipoDoc === 'RUC' && !/^\d{11}$/.test(v.clienteNumDoc))
        falta('clienteNumDoc', 'El RUC tiene 11 dígitos.');
      if (v.clienteTipoDoc === 'CE' && !/^[A-Za-z0-9]{1,15}$/.test(v.clienteNumDoc)) {
        falta('clienteNumDoc', 'Escribe el carné de extranjería (hasta 15 letras o números).');
      }
      if (v.clienteTipoDoc === 'CE' && !v.clienteNombre)
        falta('clienteNombre', 'Escribe el nombre del cliente.');
      if (v.tipo === 'Factura') {
        if (v.clienteTipoDoc !== 'RUC') falta('clienteTipoDoc', 'La factura se emite a un RUC.');
        if (!v.clienteNombre)
          falta('clienteNombre', 'Escribe la razón social (o búscala con el RUC).');
        if (!v.clienteDireccion)
          falta('clienteDireccion', 'Escribe la dirección fiscal (o búscala con el RUC).');
      }
      if (
        v.tipo === 'Boleta' &&
        v.clienteTipoDoc === 'Ninguno' &&
        aCentimos(monto) >= aCentimos(BOLETA_CON_DOCUMENTO)
      ) {
        falta(
          'clienteTipoDoc',
          `Una boleta de ${formatearSoles(BOLETA_CON_DOCUMENTO)} o más necesita el documento del cliente.`,
        );
      }
    });
}

type Valores = z.infer<ReturnType<typeof esquemaComprobante>>;
const CAMPOS = [
  'tipo',
  'clienteTipoDoc',
  'clienteNumDoc',
  'clienteNombre',
  'clienteDireccion',
] as const;

function Formulario({ pedidoId, cuenta, onEmitido }: Props & { cuenta: CuentaDto }) {
  const queryClient = useQueryClient();
  const form = useForm<Valores>({
    resolver: zodResolver(esquemaComprobante(cuenta.monto)),
    defaultValues: {
      tipo: 'Boleta',
      clienteTipoDoc: 'Ninguno',
      clienteNumDoc: '',
      clienteNombre: '',
      clienteDireccion: '',
    },
  });
  const emitir = usePostApiPedidosPedidoIdCuentasNumeroComprobantes({
    mutation: { meta: { errorEnPantalla: true } },
  });
  const { errors } = form.formState;
  const [tipo, tipoDoc, numDocCrudo] = useWatch({
    control: form.control,
    name: ['tipo', 'clienteTipoDoc', 'clienteNumDoc'],
  });
  const numDoc = numDocCrudo.trim();
  const sePuedeBuscar =
    (tipoDoc === 'DNI' && /^\d{8}$/.test(numDoc)) || (tipoDoc === 'RUC' && /^\d{11}$/.test(numDoc));

  // CU-38: consulta con la caché de TanStack Query delante (el backend también tiene la suya).
  const consulta = useMutation({
    mutationFn: ({ tipo, numero }: { tipo: TipoDocumentoCliente; numero: string }) =>
      queryClient.fetchQuery(getGetApiDocumentosTipoNumeroQueryOptions(tipo, numero)),
    meta: { errorEnPantalla: true },
    onSuccess: (doc: DocumentoConsultadoDto) => {
      form.setValue('clienteNombre', doc.nombre, { shouldValidate: form.formState.isSubmitted });
      if (doc.direccion)
        form.setValue('clienteDireccion', doc.direccion, {
          shouldValidate: form.formState.isSubmitted,
        });
    },
  });
  const avisosDelDocumento = consulta.data
    ? [
        ...consulta.data.alertas,
        ...(consulta.data.desactualizado ? ['Dato del padrón posiblemente desactualizado.'] : []),
      ]
    : [];
  const errorDeConsulta = consulta.error
    ? mensajeDeError(consulta.error, {
        porCodigo: {
          404: 'No se encontró ese documento: revisa el número o escribe el nombre a mano.',
          503: 'No se pudo consultar el documento: escribe el nombre a mano.',
        },
      })
    : null;

  const enviar = form.handleSubmit((v) =>
    emitir.mutate(
      {
        pedidoId,
        numero: cuenta.numero,
        data: {
          tipo: v.tipo,
          clienteTipoDoc: v.clienteTipoDoc,
          clienteNumDoc: v.clienteTipoDoc === 'Ninguno' ? null : v.clienteNumDoc,
          clienteNombre: v.clienteNombre || null,
          clienteDireccion: v.clienteDireccion || null,
        },
      },
      {
        onSuccess: onEmitido,
        onError: (error) => mostrarEnFormulario(error, form.setError, CAMPOS),
      },
    ),
  );

  return (
    <AlertDialogContent className="sm:max-w-xl">
      <AlertDialogHeader>
        <AlertDialogTitle>Comprobante de la {nombreDeCuenta(cuenta)}</AlertDialogTitle>
        <AlertDialogDescription>
          Total pagado: {formatearSoles(cuenta.monto)}
        </AlertDialogDescription>
      </AlertDialogHeader>
      <form
        id="form-comprobante"
        onSubmit={enviar}
        noValidate
        className="max-h-[60dvh] space-y-4 overflow-y-auto"
      >
        <Opciones
          etiqueta="Tipo de comprobante"
          opciones={TIPOS.map((t) => ({ valor: t.tipo, texto: t.texto }))}
          valor={tipo}
          onCambiar={(v) =>
            form.setValue('tipo', v as TipoComprobante, {
              shouldValidate: form.formState.isSubmitted,
            })
          }
        />
        {tipo === 'NotaVenta' && (
          <p className="text-sm text-muted-foreground">
            La nota de venta es interna: no va a SUNAT.
          </p>
        )}
        <div className="space-y-2">
          <Opciones
            etiqueta="Documento del cliente"
            opciones={DOCUMENTOS.map((d) => ({ valor: d.tipo, texto: d.texto }))}
            valor={tipoDoc}
            onCambiar={(v) =>
              form.setValue('clienteTipoDoc', v as TipoDocumentoCliente, {
                shouldValidate: form.formState.isSubmitted,
              })
            }
          />
          <MensajeDeCampo id="clienteTipoDoc" error={errors.clienteTipoDoc?.message} />
        </div>
        {tipoDoc !== 'Ninguno' && (
          <div className="space-y-2">
            <Label htmlFor="clienteNumDoc">Número de {tipoDoc}</Label>
            <div className="flex gap-2">
              <Input
                id="clienteNumDoc"
                inputMode={tipoDoc === 'CE' ? 'text' : 'numeric'}
                autoComplete="off"
                maxLength={15}
                aria-invalid={!!errors.clienteNumDoc}
                aria-describedby={errors.clienteNumDoc ? 'clienteNumDoc-error' : undefined}
                {...form.register('clienteNumDoc')}
              />
              {tipoDoc !== 'CE' && (
                <Button
                  type="button"
                  variant="outline"
                  disabled={!sePuedeBuscar || consulta.isPending}
                  onClick={() => consulta.mutate({ tipo: tipoDoc, numero: numDoc })}
                >
                  <Search aria-hidden />
                  {consulta.isPending ? 'Buscando…' : 'Buscar'}
                </Button>
              )}
            </div>
            <MensajeDeCampo id="clienteNumDoc" error={errors.clienteNumDoc?.message} />
            {errorDeConsulta && <p className="text-sm text-destructive">{errorDeConsulta}</p>}
            {avisosDelDocumento.length > 0 && (
              <ul
                role="status"
                className="space-y-1 rounded-md border border-advertencia p-2 text-sm"
              >
                {avisosDelDocumento.map((a) => (
                  <li key={a} className="flex items-center gap-2">
                    <CircleAlert className="size-4 shrink-0" aria-hidden />
                    {a}
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
        {tipoDoc !== 'Ninguno' && (
          <>
            <div className="space-y-2">
              <Label htmlFor="clienteNombre">
                {tipo === 'Factura' ? 'Razón social' : 'Nombre'}
              </Label>
              <Input
                id="clienteNombre"
                maxLength={200}
                aria-invalid={!!errors.clienteNombre}
                aria-describedby={errors.clienteNombre ? 'clienteNombre-error' : undefined}
                {...form.register('clienteNombre')}
              />
              <MensajeDeCampo id="clienteNombre" error={errors.clienteNombre?.message} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="clienteDireccion">
                {tipo === 'Factura' ? 'Dirección fiscal' : 'Dirección (opcional)'}
              </Label>
              <Input
                id="clienteDireccion"
                maxLength={250}
                aria-invalid={!!errors.clienteDireccion}
                aria-describedby={errors.clienteDireccion ? 'clienteDireccion-error' : undefined}
                {...form.register('clienteDireccion')}
              />
              <MensajeDeCampo id="clienteDireccion" error={errors.clienteDireccion?.message} />
            </div>
          </>
        )}
        {errors.root && (
          <p
            role="alert"
            className="rounded-md border border-destructive bg-card px-3 py-2 text-sm text-destructive"
          >
            {errors.root.message}
          </p>
        )}
      </form>
      <AlertDialogFooter>
        <AlertDialogCancel disabled={emitir.isPending}>Volver</AlertDialogCancel>
        <Button type="submit" form="form-comprobante" disabled={emitir.isPending}>
          {emitir.isPending ? 'Emitiendo…' : 'Emitir'}
        </Button>
      </AlertDialogFooter>
    </AlertDialogContent>
  );
}

function Emitido({ comprobante: c, local }: { comprobante: ComprobanteDto; local: string }) {
  const sunat = c.estadoSunat;
  return (
    <AlertDialogContent>
      <AlertDialogHeader>
        <AlertDialogTitle>
          {TEXTO_TIPO_COMPROBANTE[c.tipo]} {c.numero}
          {c.estado === 'Anulado' ? ' (anulada)' : ' emitida'}
        </AlertDialogTitle>
        <AlertDialogDescription>
          Total {formatearSoles(c.total)}
          {c.tipo !== 'NotaVenta' && ` · IGV ${formatearSoles(c.igv)}`}
        </AlertDialogDescription>
      </AlertDialogHeader>
      {sunat && (
        <div className="space-y-1">
          <Badge
            variant={
              sunat === 'Aceptado' ? 'exito' : sunat === 'Pendiente' ? 'advertencia' : 'destructive'
            }
          >
            {TEXTO_SUNAT[sunat]}
          </Badge>
          {sunat === 'Pendiente' && (
            <p className="text-sm text-muted-foreground">
              SUNAT no respondió; la venta está guardada y el comprobante se reenviará.
            </p>
          )}
        </div>
      )}
      <AlertDialogFooter>
        <AlertDialogCancel>Listo</AlertDialogCancel>
        <Button onClick={imprimir}>
          <Printer aria-hidden />
          Imprimir
        </Button>
      </AlertDialogFooter>
      <ZonaDeImpresion>
        <TicketComprobante comprobante={c} local={local} />
      </ZonaDeImpresion>
    </AlertDialogContent>
  );
}

function Opciones({
  etiqueta,
  opciones,
  valor,
  onCambiar,
}: {
  etiqueta: string;
  opciones: { valor: string; texto: string }[];
  valor: string;
  onCambiar: (v: string) => void;
}) {
  return (
    <div role="radiogroup" aria-label={etiqueta} className="space-y-2">
      <p className="text-sm font-medium">{etiqueta}</p>
      <div className={cn('grid gap-2', opciones.length > 3 ? 'grid-cols-4' : 'grid-cols-3')}>
        {opciones.map((o) => (
          <Button
            key={o.valor}
            type="button"
            role="radio"
            aria-checked={valor === o.valor}
            variant={valor === o.valor ? 'secondary' : 'outline'}
            onClick={() => onCambiar(o.valor)}
          >
            {o.texto}
          </Button>
        ))}
      </div>
    </div>
  );
}

function MensajeDeCampo({ id, error }: { id: string; error?: string }) {
  return error ? (
    <p id={`${id}-error`} className="text-sm text-destructive">
      {error}
    </p>
  ) : null;
}
