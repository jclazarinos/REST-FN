import { zodResolver } from '@hookform/resolvers/zod';
import { useRef } from 'react';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { z } from 'zod';
import { usePostApiAuthCambiarPassword } from '@/api/generado/endpoints/auth/auth';
import {
  postApiAuthCambiarPasswordBodyNuevaMax,
  postApiAuthCambiarPasswordBodyNuevaMin,
} from '@/api/generado/zod/auth/auth.zod';
import { ErrorApi } from '@/api/error-api';
import { mensajeDeError, mostrarEnFormulario } from '@/compartido/errores';
import { CampoTexto } from '@/components/campo-texto';
import { ErrorDeFormulario } from '@/components/error-de-formulario';
import { Button } from '@/components/ui/button';
import { iniciarSesion, useSesion } from '../sesion';

// Sin trim: un espacio también es parte de la contraseña.
const esquema = z
  .object({
    actual: z.string().min(1, 'Escribe tu contraseña actual.'),
    nueva: z
      .string()
      .min(
        postApiAuthCambiarPasswordBodyNuevaMin,
        `Al menos ${postApiAuthCambiarPasswordBodyNuevaMin} caracteres.`,
      )
      .max(
        postApiAuthCambiarPasswordBodyNuevaMax,
        `Hasta ${postApiAuthCambiarPasswordBodyNuevaMax} caracteres.`,
      ),
    repetida: z.string(),
  })
  .refine((v) => v.nueva !== v.actual, {
    path: ['nueva'],
    message: 'Debe ser distinta de la actual.',
  })
  .refine((v) => v.nueva === v.repetida, {
    path: ['repetida'],
    message: 'No coincide con la nueva.',
  });
type Valores = z.infer<typeof esquema>;
const VACIO: Valores = { actual: '', nueva: '', repetida: '' };

/**
 * PA-37 · Ruta /mi-cuenta (cualquier sesión con local). POST /api/auth/cambiar-password (CU-58) revoca TODAS las sesiones
 * de la persona (RN-120) y responde una nueva para este equipo: guardarla es lo que evita quedar fuera al renovar.
 */
export function MiCuentaPagina() {
  const sesion = useSesion();
  const enviando = useRef(false);
  const cambiar = usePostApiAuthCambiarPassword({
    mutation: { meta: { errorEnPantalla: true }, onSuccess: (auth) => iniciarSesion(auth) },
  });
  const form = useForm<Valores>({ resolver: zodResolver(esquema), defaultValues: VACIO });
  const { errors } = form.formState;

  function guardar({ actual, nueva }: Valores) {
    if (enviando.current) return;
    enviando.current = true;
    cambiar.mutate(
      { data: { actual, nueva } },
      {
        onSuccess: () => {
          form.reset(VACIO);
          toast.success('Contraseña cambiada.');
        },
        onError: (error) => {
          // El único 422 posible aquí: que la nueva sea igual a la actual ya lo impide el formulario.
          if (error instanceof ErrorApi && error.status === 422) {
            form.setError(
              'actual',
              { message: mensajeDeError(error) ?? undefined },
              { shouldFocus: true },
            );
          } else {
            mostrarEnFormulario(error, form.setError, ['actual', 'nueva']);
          }
        },
        onSettled: () => {
          enviando.current = false;
        },
      },
    );
  }

  return (
    <main className="mx-auto max-w-lg space-y-6 p-4 sm:p-6">
      <header className="space-y-1">
        <h1 className="text-2xl font-semibold">Mi cuenta</h1>
        <p className="text-sm break-words text-muted-foreground">
          {sesion?.usuario.nombre} · {sesion?.usuario.email}
        </p>
      </header>
      <form
        noValidate
        aria-label="Cambiar mi contraseña"
        className="space-y-5 rounded-lg border bg-card p-6"
        onSubmit={(e) => void form.handleSubmit(guardar)(e)}
      >
        <h2 className="text-lg font-medium">Cambiar mi contraseña</h2>
        <CampoTexto
          etiqueta="Contraseña actual"
          type="password"
          autoComplete="current-password"
          error={errors.actual?.message}
          {...form.register('actual')}
        />
        <CampoTexto
          etiqueta="Contraseña nueva"
          type="password"
          autoComplete="new-password"
          maxLength={postApiAuthCambiarPasswordBodyNuevaMax}
          error={errors.nueva?.message}
          {...form.register('nueva')}
        />
        <CampoTexto
          etiqueta="Repite la contraseña nueva"
          type="password"
          autoComplete="new-password"
          maxLength={postApiAuthCambiarPasswordBodyNuevaMax}
          error={errors.repetida?.message}
          {...form.register('repetida')}
        />
        <p className="text-sm text-muted-foreground">
          Aquí sigues dentro. En los otros equipos donde hayas entrado, tendrás que volver a entrar.
        </p>
        <ErrorDeFormulario mensaje={errors.root?.message} />
        <Button type="submit" size="lg" className="w-full" disabled={cambiar.isPending}>
          {cambiar.isPending ? 'Guardando…' : 'Cambiar contraseña'}
        </Button>
      </form>
    </main>
  );
}
