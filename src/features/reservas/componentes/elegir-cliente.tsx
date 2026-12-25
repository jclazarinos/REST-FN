import { zodResolver } from '@hookform/resolvers/zod';
import { UserPlus } from 'lucide-react';
import { useId, useRef, useState, type KeyboardEvent } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { useGetApiClientes, usePostApiClientes } from '@/api/generado/endpoints/clientes/clientes';
import type { ClienteDto } from '@/api/generado/modelos';
import {
  getApiClientesQueryBuscarMax,
  postApiClientesBodyNombresMax as NOMBRE_MAXIMO,
  postApiClientesBodyTelefonoMax as TELEFONO_MAXIMO,
} from '@/api/generado/zod/clientes/clientes.zod';
import { falloLaCarga } from '@/compartido/consulta';
import { mostrarEnFormulario } from '@/compartido/errores';
import { Buscador } from '@/components/buscador';
import { CampoTexto } from '@/components/campo-texto';
import { ErrorDeFormulario } from '@/components/error-de-formulario';
import { EstadoDeError } from '@/components/estado-de-error';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import type { ClienteElegido } from '../esquemas';

const RESULTADOS = 5;
const MINIMO = 2;

interface Props {
  cliente: ClienteElegido | null;
  /** clientes.gestionar: sin él se conserva el que ya tiene la reserva. */
  puedeElegir: boolean;
  error?: string;
  onElegir: (cliente: ClienteElegido | null) => void;
}

const elegidoDe = (c: ClienteDto): ClienteElegido => ({
  id: c.id,
  nombre: c.nombres,
  telefono: c.telefono,
});

/** Va dentro del formulario de la reserva: Enter en un campo de aquí no la envía. */
function sinEnviar(e: KeyboardEvent) {
  if (e.key === 'Enter' && e.target instanceof HTMLInputElement) e.preventDefault();
}

/** PA-47 · Para quién es la reserva: se busca en la cartera o se registra ahí mismo. */
export function ElegirCliente({ cliente, puedeElegir, error, onElegir }: Props) {
  const id = useId();
  const [nuevo, setNuevo] = useState(false);

  return (
    <div
      role="group"
      aria-labelledby={id}
      aria-describedby={error ? `${id}-error` : undefined}
      className="space-y-3"
      onKeyDown={sinEnviar}
    >
      <h2 id={id} className="text-sm font-medium">
        Cliente
      </h2>
      {cliente ? (
        <div className="flex items-center justify-between gap-3 rounded-lg border p-3">
          <p className="min-w-0 break-words">
            <span className="font-medium">{cliente.nombre}</span>{' '}
            <span className="block text-sm text-muted-foreground">
              {cliente.telefono ?? 'Sin teléfono'}
            </span>
          </p>
          {puedeElegir && (
            <Button type="button" variant="outline" onClick={() => onElegir(null)}>
              Cambiar cliente
            </Button>
          )}
        </div>
      ) : nuevo ? (
        <ClienteNuevo
          onVolver={() => setNuevo(false)}
          onCreado={(c) => {
            setNuevo(false);
            onElegir(elegidoDe(c));
          }}
        />
      ) : (
        <BuscarCliente onElegir={(c) => onElegir(elegidoDe(c))} onNuevo={() => setNuevo(true)} />
      )}
      {error && (
        <p id={`${id}-error`} className="text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}

function BuscarCliente({
  onElegir,
  onNuevo,
}: {
  onElegir: (c: ClienteDto) => void;
  onNuevo: () => void;
}) {
  // El texto no va en la URL: puede ser un DNI o un teléfono (igual que en Clientes, PA-44).
  const [texto, setTexto] = useState('');
  const buscar = texto.length >= MINIMO;
  const clientes = useGetApiClientes(
    { Buscar: texto, Tamano: RESULTADOS },
    { query: { enabled: buscar, staleTime: 0 } },
  );

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-end gap-3">
        <Buscador
          etiqueta="Buscar por nombre, documento o teléfono"
          maxLength={getApiClientesQueryBuscarMax}
          valor={texto}
          onBuscar={setTexto}
        />
        <Button type="button" variant="outline" onClick={onNuevo}>
          <UserPlus aria-hidden />
          Cliente nuevo
        </Button>
      </div>
      {!buscar ? null : clientes.isPending ? (
        <div role="status" aria-label="Buscando clientes">
          <Skeleton className="h-16" />
        </div>
      ) : falloLaCarga(clientes) ? (
        <EstadoDeError error={clientes.error} onReintentar={() => void clientes.refetch()} />
      ) : clientes.data.items.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          Ningún cliente coincide. Regístralo con "Cliente nuevo".
        </p>
      ) : (
        <>
          <ul aria-label="Clientes encontrados" className="divide-y rounded-lg border">
            {clientes.data.items.map((c) => (
              <li key={c.id} className="flex items-center justify-between gap-3 p-3">
                <p className="min-w-0 break-words">
                  <span className="font-medium">{c.nombres}</span>{' '}
                  <span className="block text-sm text-muted-foreground">
                    {[c.tipoDoc && c.numDoc && `${c.tipoDoc} ${c.numDoc}`, c.telefono]
                      .filter(Boolean)
                      .join(' · ') || 'Sin documento ni teléfono'}
                  </span>
                </p>
                <Button
                  type="button"
                  variant="outline"
                  aria-label={`Elegir a ${c.nombres}`}
                  onClick={() => onElegir(c)}
                >
                  Elegir
                </Button>
              </li>
            ))}
          </ul>
          {clientes.data.total > clientes.data.items.length && (
            <p className="text-sm text-muted-foreground">
              Hay {clientes.data.total}: escribe algo más para encontrarlo.
            </p>
          )}
        </>
      )}
    </div>
  );
}

const esquemaNuevo = z.object({
  nombres: z
    .string()
    .trim()
    .min(1, 'Escribe el nombre del cliente.')
    .max(NOMBRE_MAXIMO, `Hasta ${NOMBRE_MAXIMO} caracteres.`),
  telefono: z.string().trim().max(TELEFONO_MAXIMO, `Hasta ${TELEFONO_MAXIMO} caracteres.`),
});

/** Lo mínimo para reservar por teléfono. Lo demás se completa después en su ficha (PA-45). */
function ClienteNuevo({
  onVolver,
  onCreado,
}: {
  onVolver: () => void;
  onCreado: (c: ClienteDto) => void;
}) {
  const form = useForm<z.infer<typeof esquemaNuevo>>({
    resolver: zodResolver(esquemaNuevo),
    defaultValues: { nombres: '', telefono: '' },
  });
  const crear = usePostApiClientes({ mutation: { meta: { errorEnPantalla: true } } });
  const enviando = useRef(false); // dos toques seguidos registrarían a la persona dos veces
  const { errors } = form.formState;

  function registrar(v: z.infer<typeof esquemaNuevo>) {
    if (enviando.current) return;
    enviando.current = true;
    crear.mutate(
      { data: { tipo: 'Cliente', nombres: v.nombres, telefono: v.telefono || null } },
      {
        onSuccess: onCreado,
        onError: (e) => {
          enviando.current = false;
          mostrarEnFormulario(e, form.setError, ['nombres', 'telefono']);
        },
      },
    );
  }

  return (
    <div className="space-y-4 rounded-lg border p-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <CampoTexto
          etiqueta="Nombre del cliente"
          autoFocus
          maxLength={NOMBRE_MAXIMO}
          error={errors.nombres?.message}
          {...form.register('nombres')}
        />
        <CampoTexto
          etiqueta="Teléfono (opcional)"
          type="tel"
          maxLength={TELEFONO_MAXIMO}
          error={errors.telefono?.message}
          {...form.register('telefono')}
        />
      </div>
      <ErrorDeFormulario mensaje={errors.root?.message} />
      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          variant="secondary"
          disabled={crear.isPending}
          onClick={(e) => void form.handleSubmit(registrar)(e)}
        >
          {crear.isPending ? 'Registrando…' : 'Registrar y elegir'}
        </Button>
        <Button type="button" variant="ghost" disabled={crear.isPending} onClick={onVolver}>
          Volver a buscar
        </Button>
      </div>
    </div>
  );
}
