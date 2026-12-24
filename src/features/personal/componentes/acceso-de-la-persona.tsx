import { zodResolver } from '@hookform/resolvers/zod';
import { useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { z } from 'zod';
import {
  usePostApiUsuariosIdPassword,
  usePutApiUsuariosId,
} from '@/api/generado/endpoints/usuarios/usuarios';
import type { UsuarioDetalleDto } from '@/api/generado/modelos';
import {
  postApiUsuariosIdPasswordBodyNuevaMax,
  postApiUsuariosIdPasswordBodyNuevaMin,
} from '@/api/generado/zod/usuarios/usuarios.zod';
import { mensajeDeError, mostrarEnFormulario } from '@/compartido/errores';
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
import { useGuardarEnCache } from '../consultas';
import { Confirmacion } from './confirmacion';

/** PA-36 · Restablecer su contraseña (CU-59) y desactivarla o activarla (CU-57). Valen en todos sus locales (RN-126). */
export function AccesoDeLaPersona({ persona }: { persona: UsuarioDetalleDto }) {
  const [abierto, setAbierto] = useState<'password' | 'desactivar' | null>(null);
  const cerrar = () => setAbierto(null);
  const guardarEnCache = useGuardarEnCache();
  const enviando = useRef(false);
  const actualizar = usePutApiUsuariosId({ mutation: { meta: { errorEnPantalla: true } } });

  function cambiarActivo(activo: boolean) {
    if (enviando.current) return;
    enviando.current = true;
    actualizar.mutate(
      { id: persona.id, data: { nombre: persona.nombre, activo } },
      {
        onSuccess: (guardada) => {
          guardarEnCache(guardada);
          toast.success(
            activo ? 'Ya puede volver a entrar.' : `${persona.nombre} ya no puede entrar.`,
          );
          cerrar();
        },
        onSettled: () => {
          enviando.current = false;
        },
      },
    );
  }

  return (
    <section aria-label="Acceso" className="space-y-4 rounded-lg border bg-card p-6">
      <h2 className="text-lg font-medium">Acceso</h2>
      {/* Al activar no hay diálogo: el motivo del rechazo se lee aquí. */}
      {!abierto && actualizar.isError && (
        <ErrorDeFormulario mensaje={mensajeDeError(actualizar.error) ?? undefined} />
      )}
      <div className="flex flex-wrap gap-3">
        <Button variant="outline" onClick={() => setAbierto('password')}>
          Restablecer contraseña
        </Button>
        {persona.activo ? (
          <Button
            variant="destructive"
            onClick={() => {
              actualizar.reset();
              setAbierto('desactivar');
            }}
          >
            Desactivar
          </Button>
        ) : (
          <Button
            variant="outline"
            disabled={actualizar.isPending}
            onClick={() => cambiarActivo(true)}
          >
            {actualizar.isPending ? 'Guardando…' : 'Activar'}
          </Button>
        )}
      </div>

      {abierto === 'desactivar' && (
        <Confirmacion
          titulo={`¿Desactivar a ${persona.nombre}?`}
          descripcion="No podrá entrar a ningún local y se cierran sus sesiones. Su historial se conserva y puedes activarla de nuevo cuando quieras."
          accion="Desactivar"
          pendiente={actualizar.isPending}
          error={actualizar.error}
          onConfirmar={() => cambiarActivo(false)}
          onCerrar={() => {
            actualizar.reset();
            cerrar();
          }}
        />
      )}
      {abierto === 'password' && <RestablecerPassword persona={persona} onCerrar={cerrar} />}
    </section>
  );
}

const esquema = z.object({
  nueva: z
    .string()
    .min(
      postApiUsuariosIdPasswordBodyNuevaMin,
      `Al menos ${postApiUsuariosIdPasswordBodyNuevaMin} caracteres.`,
    )
    .max(
      postApiUsuariosIdPasswordBodyNuevaMax,
      `Hasta ${postApiUsuariosIdPasswordBodyNuevaMax} caracteres.`,
    ),
});
type Valores = z.infer<typeof esquema>;

function RestablecerPassword({
  persona,
  onCerrar,
}: {
  persona: UsuarioDetalleDto;
  onCerrar: () => void;
}) {
  const enviando = useRef(false);
  const restablecer = usePostApiUsuariosIdPassword({
    mutation: { meta: { errorEnPantalla: true } },
  });
  const form = useForm<Valores>({ resolver: zodResolver(esquema), defaultValues: { nueva: '' } });
  const { errors } = form.formState;

  function guardar(data: Valores) {
    if (enviando.current) return;
    enviando.current = true;
    restablecer.mutate(
      { id: persona.id, data },
      {
        onSuccess: () => {
          toast.success('Contraseña restablecida. Dísela en persona.');
          onCerrar();
        },
        onError: (error) => {
          enviando.current = false;
          mostrarEnFormulario(error, form.setError, ['nueva']);
        },
      },
    );
  }

  return (
    <AlertDialog open onOpenChange={(abierto) => !abierto && !restablecer.isPending && onCerrar()}>
      <AlertDialogContent>
        <form noValidate className="space-y-4" onSubmit={(e) => void form.handleSubmit(guardar)(e)}>
          <AlertDialogHeader>
            <AlertDialogTitle>¿Restablecer la contraseña de {persona.nombre}?</AlertDialogTitle>
            <AlertDialogDescription>
              La anterior deja de valer y se cierran sus sesiones. Dile la nueva en persona; después
              puede cambiarla tocando su nombre, arriba.
            </AlertDialogDescription>
          </AlertDialogHeader>
          {/* A la vista: hay que dictársela, y no es la contraseña de quien escribe. */}
          <CampoTexto
            etiqueta="Contraseña temporal"
            autoCapitalize="none"
            spellCheck={false}
            maxLength={postApiUsuariosIdPasswordBodyNuevaMax}
            error={errors.nueva?.message}
            {...form.register('nueva')}
          />
          <ErrorDeFormulario mensaje={errors.root?.message} />
          <AlertDialogFooter>
            <AlertDialogCancel disabled={restablecer.isPending}>Volver</AlertDialogCancel>
            <Button type="submit" variant="destructive" disabled={restablecer.isPending}>
              {restablecer.isPending ? 'Guardando…' : 'Restablecer contraseña'}
            </Button>
          </AlertDialogFooter>
        </form>
      </AlertDialogContent>
    </AlertDialog>
  );
}
