import { zodResolver } from '@hookform/resolvers/zod';
import { useQueryClient } from '@tanstack/react-query';
import { useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import { useNavigate } from 'react-router';
import { toast } from 'sonner';
import { z } from 'zod';
import {
  getGetApiLocalesQueryKey,
  getObtenerLocalQueryKey,
  usePostApiLocales,
  usePutApiLocalesId,
} from '@/api/generado/endpoints/locales/locales';
import type { LocalDto } from '@/api/generado/modelos';
import {
  postApiLocalesBodyCodigoSunatRegExp,
  postApiLocalesBodyDireccionMax,
  postApiLocalesBodyDireccionMin,
  postApiLocalesBodyNombreMax,
  postApiLocalesBodyNombreMin,
  postApiLocalesBodyTelefonoMax,
} from '@/api/generado/zod/locales/locales.zod';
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
import { accessToken, renovarSesion, useSesion } from '@/features/auth';

const esquema = z.object({
  nombre: z
    .string()
    .trim()
    .min(postApiLocalesBodyNombreMin, 'Escribe el nombre del local.')
    .max(postApiLocalesBodyNombreMax, `Hasta ${postApiLocalesBodyNombreMax} caracteres.`),
  direccion: z
    .string()
    .trim()
    .min(postApiLocalesBodyDireccionMin, 'Escribe la dirección completa.')
    .max(postApiLocalesBodyDireccionMax, `Hasta ${postApiLocalesBodyDireccionMax} caracteres.`),
  telefono: z
    .string()
    .trim()
    .max(postApiLocalesBodyTelefonoMax, `Hasta ${postApiLocalesBodyTelefonoMax} caracteres.`),
  codigoSunat: z
    .string()
    .trim()
    .refine(
      (v) => v === '' || postApiLocalesBodyCodigoSunatRegExp.test(v),
      'Son 4 dígitos, por ejemplo 0001.',
    ),
  deliveryHabilitado: z.boolean(),
  reservasHabilitadas: z.boolean(),
  pantallaCocina: z.boolean(),
  activo: z.boolean(),
});
type Valores = z.infer<typeof esquema>;
const CAMPOS = ['nombre', 'direccion', 'telefono', 'codigoSunat'] as const;

/**
 * RN-135: los locales (cuáles hay, su nombre y su delivery) viajan en la sesión. Se renueva al guardar cualquiera, para
 * que Delivery, "Cambiar local" y publicar la carta (PA-30) lo vean ya, y no en 15 minutos. Sin red no pasa nada: el
 * local quedó guardado y la próxima renovación lo trae.
 */
function refrescarLocalesDeLaSesion() {
  renovarSesion(accessToken()).catch(() => undefined);
}

function valoresDe(local: LocalDto | null): Valores {
  return {
    nombre: local?.nombre ?? '',
    direccion: local?.direccion ?? '',
    telefono: local?.telefono ?? '',
    codigoSunat: local?.codigoSunat ?? '',
    deliveryHabilitado: local?.deliveryHabilitado ?? false,
    reservasHabilitadas: local?.reservasHabilitadas ?? false,
    pantallaCocina: local?.pantallaCocina ?? false,
    activo: local?.activo ?? true,
  };
}

/** PA-26 · Crear (local = null) → POST; editar → PUT con todos los campos. Desactivar pide confirmación. */
export function FormularioLocal({ local }: { local: LocalDto | null }) {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const esElDeLaSesion = useSesion()?.local?.id === local?.id && local !== null;
  const { base, cambioAjeno, abrir } = useFichaAbierta(local, versionDe); // RN-150
  const form = useForm<Valores>({
    resolver: zodResolver(esquema),
    defaultValues: valoresDe(local),
  });
  const crear = usePostApiLocales({ mutation: { meta: { errorEnPantalla: true } } });
  const actualizar = usePutApiLocalesId({ mutation: { meta: { errorEnPantalla: true } } });
  const [porDesactivar, setPorDesactivar] = useState<Valores | null>(null);
  const enviando = useRef(false); // dos toques seguidos llegan antes de que el botón se desactive
  const { errors, isDirty } = form.formState;
  const guardando = crear.isPending || actualizar.isPending;

  function empezarDe(actual: LocalDto) {
    abrir(actual);
    form.reset(valoresDe(actual));
  }

  function guardar(v: Valores) {
    if (enviando.current) return;
    enviando.current = true;
    const data = { ...v, telefono: v.telefono || null, codigoSunat: v.codigoSunat || null };
    const onError = (error: unknown) => {
      enviando.current = false;
      mostrarEnFormulario(error, form.setError, CAMPOS);
    };
    if (!base) {
      crear.mutate(
        { data },
        {
          onError,
          // El candado NO se suelta: el formulario sigue a la vista un instante mientras se abre el local, y un segundo
          // toque ahí crearía otro.
          onSuccess: (creado) => {
            void queryClient.invalidateQueries({ queryKey: getGetApiLocalesQueryKey() });
            toast.success('Local creado.');
            refrescarLocalesDeLaSesion();
            // Reemplaza a "nuevo": volver atrás no debe ofrecer crearlo otra vez.
            void navigate(`/administracion/locales/${creado.id}`, { replace: true });
          },
        },
      );
      return;
    }
    actualizar.mutate(
      { id: base.id, data: { ...data, version: base.version } },
      {
        onError,
        onSuccess: (guardado) => {
          enviando.current = false;
          queryClient.setQueryData(getObtenerLocalQueryKey(base.id), guardado);
          void queryClient.invalidateQueries({ queryKey: getGetApiLocalesQueryKey() });
          empezarDe(guardado);
          toast.success('Local guardado.');
          refrescarLocalesDeLaSesion();
        },
      },
    );
  }

  function validado(v: Valores) {
    if (base?.activo && !v.activo) setPorDesactivar(v);
    else guardar(v);
  }

  return (
    <>
      <form
        onSubmit={(e) => void form.handleSubmit(validado)(e)}
        noValidate
        aria-label="Datos del local"
        className="space-y-5 rounded-lg border bg-card p-6"
      >
        <CampoTexto
          etiqueta="Nombre"
          maxLength={postApiLocalesBodyNombreMax}
          autoFocus={!local}
          error={errors.nombre?.message}
          {...form.register('nombre')}
        />
        <CampoTexto
          etiqueta="Dirección"
          maxLength={postApiLocalesBodyDireccionMax}
          error={errors.direccion?.message}
          {...form.register('direccion')}
        />
        <div className="grid gap-5 sm:grid-cols-2">
          <CampoTexto
            etiqueta="Teléfono (opcional)"
            type="tel"
            maxLength={postApiLocalesBodyTelefonoMax}
            error={errors.telefono?.message}
            {...form.register('telefono')}
          />
          <CampoTexto
            etiqueta="Código SUNAT (opcional)"
            inputMode="numeric"
            maxLength={4}
            placeholder="0001"
            error={errors.codigoSunat?.message}
            {...form.register('codigoSunat')}
          />
        </div>

        <div className="divide-y border-y">
          <Interruptor
            etiqueta="Delivery"
            ayuda="Permite registrar pedidos a domicilio en este local."
            {...form.register('deliveryHabilitado')}
          />
          <Interruptor
            etiqueta="Reservas"
            ayuda="Permite reservar mesas en este local."
            {...form.register('reservasHabilitadas')}
          />
          <Interruptor
            etiqueta="Pantalla de cocina"
            ayuda="Encendida, la cocina marca sus platos en la pantalla. Apagada, la comanda solo se imprime. Al apagarla, los platos en cocina pasan a listos y no se imprimen."
            {...form.register('pantallaCocina')}
          />
          <Interruptor
            etiqueta="Local activo"
            ayuda="Apagado, nadie puede entrar a trabajar en él. Su historial se conserva."
            {...form.register('activo')}
          />
        </div>

        {cambioAjeno ? (
          <AvisoCambioAjeno
            que="este local"
            actual="el local actual"
            onCargar={() => local && empezarDe(local)}
          />
        ) : (
          <ErrorDeFormulario mensaje={errors.root?.message} />
        )}

        <Button
          type="submit"
          size="lg"
          className="w-full"
          disabled={guardando || cambioAjeno || (!!base && !isDirty)}
        >
          {guardando ? 'Guardando…' : local ? 'Guardar' : 'Crear local'}
        </Button>
      </form>

      <AlertDialog
        open={porDesactivar !== null}
        onOpenChange={(abierto) => !abierto && setPorDesactivar(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>¿Desactivar {local?.nombre}?</AlertDialogTitle>
            <AlertDialogDescription>
              Su personal ya no podrá entrar a este local. Puedes activarlo de nuevo cuando quieras.
              {esElDeLaSesion && ' Es el local en el que estás: saldrás de él al guardar.'}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>No desactivar</AlertDialogCancel>
            <Button
              variant="destructive"
              onClick={() => {
                if (porDesactivar) guardar(porDesactivar);
                setPorDesactivar(null);
              }}
            >
              Desactivar local
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
