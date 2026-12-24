import { zodResolver } from '@hookform/resolvers/zod';
import { useQueryClient } from '@tanstack/react-query';
import { useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { z } from 'zod';
import {
  getGetApiLocalesLocalIdSeriesQueryKey,
  usePostApiLocalesLocalIdSeries,
} from '@/api/generado/endpoints/series/series';
import {
  postApiLocalesLocalIdSeriesBodySerieRegExp,
  postApiLocalesLocalIdSeriesBodyUltimoCorrelativoMax,
} from '@/api/generado/zod/series/series.zod';
import { mostrarEnFormulario } from '@/compartido/errores';
import { CampoTexto } from '@/components/campo-texto';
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
import type { TipoDeSerie } from '../series';

const crearEsquema = ({ prefijo, enFrase, ejemplo }: TipoDeSerie) =>
  z.object({
    serie: z
      .string()
      .trim()
      .toUpperCase()
      .regex(
        postApiLocalesLocalIdSeriesBodySerieRegExp,
        `Son 4 letras o números, por ejemplo ${ejemplo}.`,
      )
      .refine(
        (v) => !prefijo || v.startsWith(prefijo),
        `La serie de ${enFrase} empieza con ${prefijo}.`,
      ),
    ultimoCorrelativo: z
      .string()
      .trim()
      .refine(
        (v) => /^\d*$/.test(v) && Number(v) <= postApiLocalesLocalIdSeriesBodyUltimoCorrelativoMax,
        'Escribe un número entero, sin puntos ni letras.',
      ),
  });
type Valores = z.infer<ReturnType<typeof crearEsquema>>;
const CAMPOS = ['serie', 'ultimoCorrelativo'] as const;

/**
 * PA-27 · Crear una serie, en dos pasos: escribir y confirmar repitiendo lo escrito, porque el backend no la deja
 * corregir ni borrar. Si la rechaza, se vuelve al primer paso con el motivo y lo escrito.
 */
export function DialogoCrearSerie({
  localId,
  tipo,
  onCerrar,
}: {
  localId: string;
  tipo: TipoDeSerie;
  onCerrar: () => void;
}) {
  const queryClient = useQueryClient();
  const [porConfirmar, setPorConfirmar] = useState<Valores | null>(null);
  const enviando = useRef(false);
  const form = useForm<Valores>({
    resolver: zodResolver(crearEsquema(tipo)),
    defaultValues: { serie: '', ultimoCorrelativo: '' },
  });
  const crear = usePostApiLocalesLocalIdSeries({ mutation: { meta: { errorEnPantalla: true } } });
  const { errors } = form.formState;

  function confirmar({ serie, ultimoCorrelativo }: Valores) {
    if (enviando.current) return;
    enviando.current = true;
    crear.mutate(
      { localId, data: { tipo: tipo.tipo, serie, ultimoCorrelativo: Number(ultimoCorrelativo) } },
      {
        onSuccess: () => {
          void queryClient.invalidateQueries({
            queryKey: getGetApiLocalesLocalIdSeriesQueryKey(localId),
          });
          toast.success(`Serie ${serie} creada.`);
          onCerrar();
        },
        // El candado solo se suelta si falla: al crearla, el diálogo se cierra.
        onError: (error) => {
          enviando.current = false;
          setPorConfirmar(null);
          mostrarEnFormulario(error, form.setError, CAMPOS);
        },
      },
    );
  }

  return (
    <AlertDialog open onOpenChange={(abierto) => !abierto && !crear.isPending && onCerrar()}>
      <AlertDialogContent>
        {porConfirmar ? (
          <>
            <AlertDialogHeader>
              <AlertDialogTitle>
                ¿Crear la serie {porConfirmar.serie} de {tipo.enFrase}?
              </AlertDialogTitle>
              <AlertDialogDescription>
                El próximo comprobante será {porConfirmar.serie}-
                {Number(porConfirmar.ultimoCorrelativo) + 1}. Una vez creada no se puede corregir ni
                borrar.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <Button
                variant="outline"
                disabled={crear.isPending}
                onClick={() => setPorConfirmar(null)}
              >
                Corregir
              </Button>
              <Button disabled={crear.isPending} onClick={() => confirmar(porConfirmar)}>
                {crear.isPending ? 'Creando…' : 'Crear serie'}
              </Button>
            </AlertDialogFooter>
          </>
        ) : (
          <form
            noValidate
            className="space-y-4"
            onSubmit={(e) => void form.handleSubmit(setPorConfirmar)(e)}
          >
            <AlertDialogHeader>
              <AlertDialogTitle>Serie de {tipo.enFrase}</AlertDialogTitle>
              <AlertDialogDescription>
                {tipo.prefijo
                  ? 'La que registraste en SUNAT para este local.'
                  : 'Es interna: no se envía a SUNAT.'}
              </AlertDialogDescription>
            </AlertDialogHeader>
            <CampoTexto
              etiqueta="Serie"
              maxLength={4}
              placeholder={tipo.ejemplo}
              className="uppercase placeholder:normal-case"
              error={errors.serie?.message}
              {...form.register('serie')}
            />
            <CampoTexto
              etiqueta="Último número usado (opcional)"
              inputMode="numeric"
              maxLength={10}
              placeholder="0"
              error={errors.ultimoCorrelativo?.message}
              {...form.register('ultimoCorrelativo')}
            />
            <p className="text-sm text-muted-foreground">
              Escríbelo solo si vienes de otro sistema y quieres seguir su numeración.
            </p>
            {errors.root && (
              <p
                role="alert"
                className="rounded-md border border-destructive bg-card px-3 py-2 text-sm text-destructive"
              >
                {errors.root.message}
              </p>
            )}
            <AlertDialogFooter>
              <AlertDialogCancel>Cancelar</AlertDialogCancel>
              <Button type="submit">Continuar</Button>
            </AlertDialogFooter>
          </form>
        )}
      </AlertDialogContent>
    </AlertDialog>
  );
}
