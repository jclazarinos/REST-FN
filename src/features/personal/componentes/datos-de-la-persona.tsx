import { zodResolver } from '@hookform/resolvers/zod';
import { useRef } from 'react';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { z } from 'zod';
import { usePutApiUsuariosId } from '@/api/generado/endpoints/usuarios/usuarios';
import type { UsuarioDetalleDto } from '@/api/generado/modelos';
import {
  putApiUsuariosIdBodyNombreMax,
  putApiUsuariosIdBodyNombreMin,
} from '@/api/generado/zod/usuarios/usuarios.zod';
import { mostrarEnFormulario } from '@/compartido/errores';
import { CampoTexto } from '@/components/campo-texto';
import { ErrorDeFormulario } from '@/components/error-de-formulario';
import { Button } from '@/components/ui/button';
import { useGuardarEnCache } from '../consultas';

const esquema = z.object({
  nombre: z
    .string()
    .trim()
    .min(putApiUsuariosIdBodyNombreMin, 'Escribe su nombre completo.')
    .max(putApiUsuariosIdBodyNombreMax, `Hasta ${putApiUsuariosIdBodyNombreMax} caracteres.`),
});
type Valores = z.infer<typeof esquema>;

/** PA-36 · Corregir el nombre (CU-57). El correo es su usuario para entrar: no se cambia. */
export function DatosDeLaPersona({ persona }: { persona: UsuarioDetalleDto }) {
  const guardarEnCache = useGuardarEnCache();
  const enviando = useRef(false);
  const actualizar = usePutApiUsuariosId({ mutation: { meta: { errorEnPantalla: true } } });
  const form = useForm<Valores>({
    resolver: zodResolver(esquema),
    defaultValues: { nombre: persona.nombre },
  });
  const { errors, isDirty } = form.formState;

  function guardar({ nombre }: Valores) {
    if (enviando.current) return;
    enviando.current = true;
    actualizar.mutate(
      { id: persona.id, data: { nombre, activo: persona.activo } },
      {
        onSuccess: (guardada) => {
          guardarEnCache(guardada);
          form.reset({ nombre: guardada.nombre });
          toast.success('Nombre guardado.');
        },
        onError: (error) => mostrarEnFormulario(error, form.setError, ['nombre']),
        onSettled: () => {
          enviando.current = false;
        },
      },
    );
  }

  return (
    <form
      noValidate
      aria-label="Datos de la persona"
      className="space-y-5 rounded-lg border bg-card p-6"
      onSubmit={(e) => void form.handleSubmit(guardar)(e)}
    >
      <CampoTexto
        etiqueta="Nombre"
        maxLength={putApiUsuariosIdBodyNombreMax}
        error={errors.nombre?.message}
        {...form.register('nombre')}
      />
      <div className="text-sm">
        <p className="text-muted-foreground">Correo para entrar</p>
        <p className="font-medium break-words">{persona.email}</p>
      </div>
      <ErrorDeFormulario mensaje={errors.root?.message} />
      <Button type="submit" disabled={actualizar.isPending || !isDirty}>
        {actualizar.isPending ? 'Guardando…' : 'Guardar nombre'}
      </Button>
    </form>
  );
}
