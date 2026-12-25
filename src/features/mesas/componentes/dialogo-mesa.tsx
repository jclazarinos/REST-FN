import { zodResolver } from '@hookform/resolvers/zod';
import { useQueryClient } from '@tanstack/react-query';
import { useId, useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { z } from 'zod';
import {
  getGetApiMesasQueryKey,
  usePostApiMesas,
  usePutApiMesasId,
} from '@/api/generado/endpoints/mesas/mesas';
import type { MesaDto } from '@/api/generado/modelos';
import {
  postApiMesasBodyCapacidadMax,
  postApiMesasBodyCapacidadMin,
  postApiMesasBodyNumeroMax,
  postApiMesasBodyNumeroMin,
  postApiMesasBodyZonaMax,
} from '@/api/generado/zod/mesas/mesas.zod';
import { mostrarEnFormulario } from '@/compartido/errores';
import { useFichaAbierta, versionDe } from '@/compartido/ficha-abierta';
import { AvisoCambioAjeno } from '@/components/aviso-cambio-ajeno';
import { CampoTexto } from '@/components/campo-texto';
import { ErrorDeFormulario } from '@/components/error-de-formulario';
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
import { Interruptor } from '@/components/ui/interruptor';

const entero = (min: number, max: number) =>
  z
    .string()
    .trim()
    .refine(
      (v) => /^\d+$/.test(v) && Number(v) >= min && Number(v) <= max,
      `Escribe un número entero de ${min} a ${max}.`,
    );

const esquema = z.object({
  numero: entero(postApiMesasBodyNumeroMin, postApiMesasBodyNumeroMax),
  capacidad: entero(postApiMesasBodyCapacidadMin, postApiMesasBodyCapacidadMax),
  zona: z
    .string()
    .trim()
    .max(postApiMesasBodyZonaMax, `Hasta ${postApiMesasBodyZonaMax} caracteres.`),
  activa: z.boolean(),
});
type Valores = z.infer<typeof esquema>;
const CAMPOS = ['numero', 'capacidad', 'zona'] as const;

const escritoDe = (mesa: MesaDto | null, numeroSugerido: number): Valores => ({
  numero: String(mesa?.numero ?? Math.min(numeroSugerido, postApiMesasBodyNumeroMax)),
  capacidad: String(mesa?.capacidad ?? 4),
  zona: mesa?.zona ?? '',
  activa: mesa?.activa ?? true,
});

interface Props {
  /** La mesa como está ahora en la lista: si cambia con el cuadro abierto, se avisa (RF-23). */
  mesa: MesaDto | null;
  numeroSugerido: number;
  /** Las zonas que ya existen: se sugieren para no acabar con "Terraza" y "terrasa". */
  zonas: string[];
  onCerrar: () => void;
}

/**
 * PA-34 · Crear (mesa = null) o editar. Desactivarla pasa por un segundo paso, porque sale del plano. Si está en uso
 * (RN-138) o el número se repite (RN-26), se vuelve al formulario con el motivo y lo escrito.
 */
export function DialogoMesa({ mesa, numeroSugerido, zonas, onCerrar }: Props) {
  const queryClient = useQueryClient();
  const idZonas = useId();
  const [porDesactivar, setPorDesactivar] = useState<Valores | null>(null);
  const enviando = useRef(false);
  const { base, cambioAjeno, abrir } = useFichaAbierta(mesa, versionDe); // RN-150
  const form = useForm<Valores>({
    resolver: zodResolver(esquema),
    defaultValues: escritoDe(mesa, numeroSugerido),
  });
  const crear = usePostApiMesas({ mutation: { meta: { errorEnPantalla: true } } });
  const actualizar = usePutApiMesasId({ mutation: { meta: { errorEnPantalla: true } } });
  const guardando = crear.isPending || actualizar.isPending;
  const { errors } = form.formState;

  function empezarDe(actual: MesaDto) {
    abrir(actual);
    form.reset(escritoDe(actual, numeroSugerido));
  }

  function guardar({ activa, ...v }: Valores) {
    if (enviando.current) return;
    enviando.current = true;
    const datos = {
      numero: Number(v.numero),
      capacidad: Number(v.capacidad),
      zona: v.zona || null,
    };
    const respuesta = {
      onSuccess: () => {
        // La lista de aquí y el plano del salón (la misma clave, con otros parámetros).
        void queryClient.invalidateQueries({ queryKey: getGetApiMesasQueryKey() });
        toast.success(mesa ? 'Mesa guardada.' : 'Mesa creada.');
        onCerrar();
      },
      // El candado solo se suelta si falla: al guardar, el diálogo se cierra.
      onError: (error: unknown) => {
        enviando.current = false;
        setPorDesactivar(null);
        mostrarEnFormulario(error, form.setError, CAMPOS);
      },
    };
    if (base)
      actualizar.mutate(
        { id: base.id, data: { ...datos, activa, version: base.version } },
        respuesta,
      );
    else crear.mutate({ data: datos }, respuesta);
  }

  function validado(v: Valores) {
    if (base?.activa && !v.activa) setPorDesactivar(v);
    else guardar(v);
  }

  return (
    <AlertDialog open onOpenChange={(abierto) => !abierto && !guardando && onCerrar()}>
      <AlertDialogContent>
        {porDesactivar ? (
          <>
            <AlertDialogHeader>
              <AlertDialogTitle>¿Desactivar la mesa {mesa?.numero}?</AlertDialogTitle>
              <AlertDialogDescription>
                Sale del plano del salón y no se puede reservar. Puedes activarla de nuevo cuando
                quieras.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <Button variant="outline" disabled={guardando} onClick={() => setPorDesactivar(null)}>
                Volver
              </Button>
              <Button
                variant="destructive"
                disabled={guardando}
                onClick={() => guardar(porDesactivar)}
              >
                {guardando ? 'Guardando…' : 'Desactivar mesa'}
              </Button>
            </AlertDialogFooter>
          </>
        ) : (
          <form
            noValidate
            className="space-y-4"
            onSubmit={(e) => void form.handleSubmit(validado)(e)}
          >
            <AlertDialogHeader>
              <AlertDialogTitle>{mesa ? 'Editar mesa' : 'Nueva mesa'}</AlertDialogTitle>
              <AlertDialogDescription>
                El número es el que ve el mesero en el plano.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <div className="grid grid-cols-2 gap-4">
              <CampoTexto
                etiqueta="Número"
                inputMode="numeric"
                maxLength={4}
                className="tabular-nums"
                error={errors.numero?.message}
                {...form.register('numero')}
              />
              <CampoTexto
                etiqueta="Personas"
                inputMode="numeric"
                maxLength={2}
                className="tabular-nums"
                error={errors.capacidad?.message}
                {...form.register('capacidad')}
              />
            </div>
            <CampoTexto
              etiqueta="Zona (opcional)"
              list={idZonas}
              maxLength={postApiMesasBodyZonaMax}
              placeholder="Terraza"
              error={errors.zona?.message}
              {...form.register('zona')}
            />
            <datalist id={idZonas}>
              {zonas.map((z) => (
                <option key={z} value={z} />
              ))}
            </datalist>
            {mesa && (
              <Interruptor
                etiqueta="Activa"
                ayuda="Apagada, no aparece en el plano del salón."
                {...form.register('activa')}
              />
            )}
            {cambioAjeno ? (
              <AvisoCambioAjeno
                que="esta mesa"
                actual="la mesa actual"
                onCargar={() => mesa && empezarDe(mesa)}
              />
            ) : (
              <ErrorDeFormulario mensaje={errors.root?.message} />
            )}
            <AlertDialogFooter>
              <AlertDialogCancel disabled={guardando}>Cancelar</AlertDialogCancel>
              <Button type="submit" disabled={guardando || cambioAjeno}>
                {guardando ? 'Guardando…' : mesa ? 'Guardar' : 'Crear mesa'}
              </Button>
            </AlertDialogFooter>
          </form>
        )}
      </AlertDialogContent>
    </AlertDialog>
  );
}
