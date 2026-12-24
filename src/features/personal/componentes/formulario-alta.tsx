import { zodResolver } from '@hookform/resolvers/zod';
import { useRef } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { useNavigate } from 'react-router';
import { toast } from 'sonner';
import { z } from 'zod';
import { usePostApiUsuarios } from '@/api/generado/endpoints/usuarios/usuarios';
import type { RolAsignableDto } from '@/api/generado/modelos';
import {
  postApiUsuariosBodyEmailMax,
  postApiUsuariosBodyNombreMax,
  postApiUsuariosBodyNombreMin,
  postApiUsuariosBodyPasswordMax,
  postApiUsuariosBodyPasswordMin,
} from '@/api/generado/zod/usuarios/usuarios.zod';
import { mostrarEnFormulario } from '@/compartido/errores';
import { Campo } from '@/components/campo';
import { CampoTexto } from '@/components/campo-texto';
import { ErrorDeFormulario } from '@/components/error-de-formulario';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Selector } from '@/components/ui/selector';
import { useSesion } from '@/features/auth';
import { useGuardarEnCache } from '../consultas';
import { SelectorDeRol } from './selector-de-rol';

const esquema = z.object({
  nombre: z
    .string()
    .trim()
    .min(postApiUsuariosBodyNombreMin, 'Escribe su nombre completo.')
    .max(postApiUsuariosBodyNombreMax, `Hasta ${postApiUsuariosBodyNombreMax} caracteres.`),
  email: z
    .string()
    .trim()
    .min(1, 'Escribe su correo.')
    .max(postApiUsuariosBodyEmailMax, `Hasta ${postApiUsuariosBodyEmailMax} caracteres.`)
    .pipe(z.email('El correo no tiene un formato válido.')),
  localId: z.string().min(1, 'Elige un local.'),
  rolId: z.string().min(1, 'Elige su rol.'),
  // Sin trim: un espacio también es parte de la contraseña.
  password: z
    .string()
    .min(postApiUsuariosBodyPasswordMin, `Al menos ${postApiUsuariosBodyPasswordMin} caracteres.`)
    .max(postApiUsuariosBodyPasswordMax, `Hasta ${postApiUsuariosBodyPasswordMax} caracteres.`),
});
type Valores = z.infer<typeof esquema>;
const CAMPOS = ['nombre', 'email', 'localId', 'rolId', 'password'] as const;

/** PA-36 · Alta con rol y contraseña temporal (CU-08). El administrador crea en su local; el super admin elige en cuál. */
export function FormularioAlta({ roles }: { roles: RolAsignableDto[] }) {
  const sesion = useSesion();
  const navigate = useNavigate();
  const guardarEnCache = useGuardarEnCache();
  const enviando = useRef(false); // dos toques seguidos llegan antes de que el botón se desactive
  const crear = usePostApiUsuarios({ mutation: { meta: { errorEnPantalla: true } } });
  const form = useForm<Valores>({
    resolver: zodResolver(esquema),
    defaultValues: {
      nombre: '',
      email: '',
      localId: sesion?.local?.id ?? '',
      rolId: '',
      password: '',
    },
  });
  const rolId = useWatch({ control: form.control, name: 'rolId' });
  const { errors } = form.formState;

  function guardar(data: Valores) {
    if (enviando.current) return;
    enviando.current = true;
    crear.mutate(
      { data },
      {
        onError: (error) => {
          enviando.current = false;
          mostrarEnFormulario(error, form.setError, CAMPOS);
        },
        // El candado NO se suelta: el formulario sigue a la vista un instante mientras se abre la ficha.
        onSuccess: (persona) => {
          guardarEnCache(persona);
          toast.success(`${persona.nombre} ya puede entrar con su correo.`);
          // Reemplaza a "nuevo": volver atrás no debe ofrecer crearla otra vez.
          void navigate(`/administracion/personal/${persona.id}`, { replace: true });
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
        autoFocus
        maxLength={postApiUsuariosBodyNombreMax}
        error={errors.nombre?.message}
        {...form.register('nombre')}
      />
      <CampoTexto
        etiqueta="Correo"
        type="email"
        maxLength={postApiUsuariosBodyEmailMax}
        error={errors.email?.message}
        {...form.register('email')}
      />
      {sesion?.esSuperAdmin && (
        <Campo etiqueta="Local" error={errors.localId?.message}>
          {(control) => (
            <Selector {...control} {...form.register('localId')}>
              {sesion.localesDisponibles.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.nombre}
                </option>
              ))}
            </Selector>
          )}
        </Campo>
      )}
      <SelectorDeRol
        roles={roles}
        error={errors.rolId?.message}
        {...form.register('rolId')}
        value={rolId}
      />
      <Campo
        etiqueta="Contraseña temporal"
        ayuda="Dísela en persona. Después puede cambiarla tocando su nombre, arriba."
        error={errors.password?.message}
      >
        {(control) => (
          // A la vista: hay que dictársela, y no es la contraseña de quien escribe.
          <Input
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            maxLength={postApiUsuariosBodyPasswordMax}
            {...control}
            {...form.register('password')}
          />
        )}
      </Campo>
      <ErrorDeFormulario mensaje={errors.root?.message} />
      <Button type="submit" size="lg" className="w-full" disabled={crear.isPending}>
        {crear.isPending ? 'Guardando…' : 'Agregar persona'}
      </Button>
    </form>
  );
}
