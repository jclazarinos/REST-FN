import { zodResolver } from '@hookform/resolvers/zod';
import { useQueryClient } from '@tanstack/react-query';
import { useRef, useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { useNavigate } from 'react-router';
import { toast } from 'sonner';
import {
  getGetApiRolesQueryKey,
  getObtenerRolQueryKey,
  usePostApiRoles,
  usePutApiRolesId,
} from '@/api/generado/endpoints/roles/roles';
import type { PermisoDto, RolDto } from '@/api/generado/modelos';
import {
  postApiRolesBodyDescripcionMax,
  postApiRolesBodyNombreMax,
} from '@/api/generado/zod/roles/roles.zod';
import { mostrarEnFormulario } from '@/compartido/errores';
import { Aviso } from '@/components/aviso';
import { CampoTexto } from '@/components/campo-texto';
import { ErrorDeFormulario } from '@/components/error-de-formulario';
import { Button } from '@/components/ui/button';
import { cuerpoDe, diferencia, escritoDe, esquemaRol, type ValoresRol } from '../esquemas';
import { ConfirmarCambios } from './confirmar-cambios';
import { PermisosPorModulo } from './permisos-por-modulo';

const CAMPOS = ['nombre', 'descripcion'] as const;

/** PA-53 · Crear (rol = null) → POST; editar → PUT, que reemplaza el rol y su conjunto de permisos (CU-07). */
export function FormularioRol({ rol, catalogo }: { rol: RolDto | null; catalogo: PermisoDto[] }) {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  // RN-148: el rol tal como se abrió. Un 409 vuelve a pedirlo; guardar con ESA versión nueva y estos permisos viejos
  // pisaría el cambio de la otra persona, así que solo se avanza al cargar el rol actual.
  // `reemplazada`: la versión que acaba de reemplazar un guardado propio; sin ella el aviso parpadearía.
  const [{ base, reemplazada }, setApertura] = useState<{
    base: RolDto | null;
    reemplazada?: number;
  }>({ base: rol });
  const cambioAjeno = !!rol && !!base && ![base.version, reemplazada].includes(rol.version);

  const form = useForm<ValoresRol>({
    resolver: zodResolver(esquemaRol),
    defaultValues: escritoDe(rol),
  });
  const crear = usePostApiRoles({ mutation: { meta: { errorEnPantalla: true } } });
  const actualizar = usePutApiRolesId({ mutation: { meta: { errorEnPantalla: true } } });
  const enviando = useRef(false); // dos toques seguidos llegan antes de que el botón se desactive
  const [porConfirmar, setPorConfirmar] = useState<ValoresRol | null>(null);
  const { errors, isDirty } = form.formState;
  const guardando = crear.isPending || actualizar.isPending;
  const permisos = useWatch({ control: form.control, name: 'permisos' });
  const { agregados, quitados } = diferencia(catalogo, base?.permisos ?? [], permisos);

  function empezarDe(actual: RolDto) {
    setApertura({ base: actual, reemplazada: base?.version });
    form.reset(escritoDe(actual));
  }

  function guardar(v: ValoresRol) {
    setPorConfirmar(null);
    if (enviando.current) return;
    enviando.current = true;
    const data = cuerpoDe(v);
    const invalidar = () =>
      void queryClient.invalidateQueries({ queryKey: getGetApiRolesQueryKey() });
    const onError = (error: unknown) => {
      enviando.current = false;
      mostrarEnFormulario(error, form.setError, CAMPOS);
    };
    if (!base) {
      crear.mutate(
        { data },
        {
          onError,
          // El candado NO se suelta: el formulario sigue a la vista un instante mientras se abre la lista.
          onSuccess: (creado) => {
            invalidar();
            toast.success(`Rol ${creado.nombre} creado.`);
            void navigate('/administracion/roles', { replace: true });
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
          queryClient.setQueryData(getObtenerRolQueryKey(base.id), guardado);
          invalidar();
          empezarDe(guardado);
          toast.success('Rol guardado.');
        },
      },
    );
  }

  return (
    <form
      onSubmit={(e) =>
        void form.handleSubmit((v) => (rol?.asignaciones ? setPorConfirmar(v) : guardar(v)))(e)
      }
      noValidate
      aria-label="Datos del rol"
      className="space-y-5 rounded-lg border bg-card p-6"
    >
      <CampoTexto
        etiqueta="Nombre"
        maxLength={postApiRolesBodyNombreMax}
        error={errors.nombre?.message}
        {...form.register('nombre')}
      />
      <CampoTexto
        etiqueta="Descripción (opcional)"
        maxLength={postApiRolesBodyDescripcionMax}
        error={errors.descripcion?.message}
        {...form.register('descripcion')}
      />

      <section aria-labelledby="titulo-permisos" className="space-y-4">
        <h2 id="titulo-permisos" className="text-lg font-medium">
          Permisos
        </h2>
        <PermisosPorModulo
          catalogo={catalogo}
          elegidos={permisos}
          onCambiar={(elegidos) => form.setValue('permisos', elegidos, { shouldDirty: true })}
        />
      </section>

      {permisos.length === 0 && (
        <Aviso>
          Sin permisos: quien tenga este rol podrá entrar, pero no usar ninguna sección.
        </Aviso>
      )}
      {base && agregados.length + quitados.length > 0 && (
        <p className="text-sm text-muted-foreground">
          Permisos sin guardar: +{agregados.length} / −{quitados.length}
        </p>
      )}

      {cambioAjeno ? (
        <div role="alert" className="space-y-3 rounded-lg border border-destructive bg-card p-4">
          <p className="text-sm text-destructive">
            Otra persona cambió este rol después de que lo abriste. Carga el rol actual y vuelve a
            hacer tus cambios: lo que marcaste aquí se descarta.
          </p>
          <Button type="button" variant="outline" onClick={() => empezarDe(rol)}>
            Cargar el rol actual
          </Button>
        </div>
      ) : (
        <ErrorDeFormulario mensaje={errors.root?.message} />
      )}

      <Button
        type="submit"
        size="lg"
        className="w-full"
        disabled={guardando || cambioAjeno || (!!base && !isDirty)}
      >
        {guardando ? 'Guardando…' : base ? 'Guardar' : 'Crear rol'}
      </Button>

      {porConfirmar && rol && (
        <ConfirmarCambios
          nombre={rol.nombre}
          asignaciones={rol.asignaciones}
          agregados={agregados}
          quitados={quitados}
          onConfirmar={() => guardar(porConfirmar)}
          onCerrar={() => setPorConfirmar(null)}
        />
      )}
    </form>
  );
}
