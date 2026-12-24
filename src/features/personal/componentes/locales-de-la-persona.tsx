import { useQueryClient } from '@tanstack/react-query';
import { useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import { toast } from 'sonner';
import {
  getGetApiUsuariosQueryKey,
  useDeleteApiUsuariosIdLocalesLocalId,
  usePutApiUsuariosIdLocalesLocalId,
} from '@/api/generado/endpoints/usuarios/usuarios';
import type { AsignacionDto, RolAsignableDto, UsuarioDetalleDto } from '@/api/generado/modelos';
import { mensajeDeError } from '@/compartido/errores';
import { Campo } from '@/components/campo';
import { ErrorDeFormulario } from '@/components/error-de-formulario';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Selector } from '@/components/ui/selector';
import { useSesion } from '@/features/auth';
import { useGuardarEnCache } from '../consultas';
import { Confirmacion } from './confirmacion';
import { SelectorDeRol } from './selector-de-rol';

interface Props {
  persona: UsuarioDetalleDto;
  roles: RolAsignableDto[];
}

/**
 * PA-36 · Dónde trabaja y con qué rol (CU-09). El administrador ve solo su local (RN-08); el super admin, todos, y puede
 * sumarle otro.
 */
export function LocalesDeLaPersona({ persona, roles }: Props) {
  const sesion = useSesion();
  const libres = sesion?.esSuperAdmin
    ? sesion.localesDisponibles.filter((l) => !persona.locales.some((a) => a.localId === l.id))
    : [];

  return (
    <section aria-label="Rol en el local" className="divide-y rounded-lg border bg-card">
      {persona.locales.length === 0 && (
        <p className="p-6 text-sm text-muted-foreground">
          No trabaja en ningún local: no puede entrar hasta que le des uno.
        </p>
      )}
      {persona.locales.map((a) => (
        <Asignacion
          // Al cambiar el rol guardado, el selector vuelve a empezar desde él.
          key={`${a.localId}-${a.rolId}-${a.activo}`}
          persona={persona}
          asignacion={a}
          roles={roles}
        />
      ))}
      {libres.length > 0 && (
        <OtroLocal key={persona.locales.length} persona={persona} roles={roles} locales={libres} />
      )}
    </section>
  );
}

function useAsignar(persona: UsuarioDetalleDto) {
  const guardarEnCache = useGuardarEnCache();
  const enviando = useRef(false);
  const asignar = usePutApiUsuariosIdLocalesLocalId({
    mutation: { meta: { errorEnPantalla: true } },
  });
  return {
    pendiente: asignar.isPending,
    error: asignar.isError ? (mensajeDeError(asignar.error) ?? undefined) : undefined,
    enviar(localId: string, rolId: string, activo: boolean, aviso: string) {
      if (enviando.current) return;
      enviando.current = true;
      asignar.mutate(
        { id: persona.id, localId, data: { rolId, activo } },
        {
          onSuccess: (guardada) => {
            guardarEnCache(guardada);
            toast.success(aviso);
          },
          onSettled: () => {
            enviando.current = false;
          },
        },
      );
    },
  };
}

function Asignacion({
  persona,
  asignacion,
  roles,
}: Props & {
  asignacion: AsignacionDto;
}) {
  const [rolId, setRolId] = useState(asignacion.rolId);
  const [quitando, setQuitando] = useState(false);
  const { pendiente, error, enviar } = useAsignar(persona);

  return (
    <div role="group" aria-label={asignacion.local} className="space-y-4 p-6">
      <div className="flex items-center gap-3">
        <h2 className="min-w-0 flex-1 text-lg font-medium">{asignacion.local}</h2>
        {!asignacion.activo && <Badge variant="apagado">En pausa</Badge>}
      </div>
      <SelectorDeRol
        roles={roles}
        actual={{ id: asignacion.rolId, nombre: asignacion.rol }}
        value={rolId}
        onChange={(e) => setRolId(e.target.value)}
      />
      <p className="text-sm text-muted-foreground">
        Si está trabajando ahora, el cambio de rol le llega en unos 15 minutos o al volver a entrar.
      </p>
      <ErrorDeFormulario mensaje={error} />
      <div className="flex flex-wrap gap-3">
        <Button
          disabled={pendiente || rolId === asignacion.rolId}
          onClick={() => enviar(asignacion.localId, rolId, asignacion.activo, 'Rol guardado.')}
        >
          {pendiente ? 'Guardando…' : 'Guardar rol'}
        </Button>
        {!asignacion.activo && (
          <Button
            variant="outline"
            disabled={pendiente}
            onClick={() =>
              enviar(asignacion.localId, asignacion.rolId, true, 'Ya puede entrar a este local.')
            }
          >
            Quitar la pausa
          </Button>
        )}
        <Button variant="outline" disabled={pendiente} onClick={() => setQuitando(true)}>
          Quitar del local
        </Button>
      </div>
      {quitando && (
        <QuitarDelLocal
          persona={persona}
          asignacion={asignacion}
          onCerrar={() => setQuitando(false)}
        />
      )}
    </div>
  );
}

function QuitarDelLocal({
  persona,
  asignacion,
  onCerrar,
}: {
  persona: UsuarioDetalleDto;
  asignacion: AsignacionDto;
  onCerrar: () => void;
}) {
  const esSuperAdmin = useSesion()?.esSuperAdmin ?? false;
  const queryClient = useQueryClient();
  const guardarEnCache = useGuardarEnCache();
  const navigate = useNavigate();
  const enviando = useRef(false);
  const quitar = useDeleteApiUsuariosIdLocalesLocalId({
    mutation: { meta: { errorEnPantalla: true } },
  });

  function confirmar() {
    if (enviando.current) return;
    enviando.current = true;
    quitar.mutate(
      { id: persona.id, localId: asignacion.localId },
      {
        onSuccess: () => {
          toast.success(`${persona.nombre} ya no trabaja en ${asignacion.local}.`);
          if (esSuperAdmin) {
            guardarEnCache({
              ...persona,
              locales: persona.locales.filter((a) => a.localId !== asignacion.localId),
            });
            return;
          }
          // Para el administrador, esa persona deja de existir (RN-08): su ficha respondería 404.
          void queryClient.invalidateQueries({ queryKey: getGetApiUsuariosQueryKey() });
          void navigate('/administracion/personal', { replace: true });
        },
        onError: () => {
          enviando.current = false;
        },
      },
    );
  }

  return (
    <Confirmacion
      titulo={`¿Quitar a ${persona.nombre} de ${asignacion.local}?`}
      descripcion={
        esSuperAdmin
          ? 'Ya no podrá entrar a este local. Sus ventas y su historial se conservan.'
          : 'Ya no podrá entrar a este local ni aparecerá en tu personal. Sus ventas y su historial se conservan. Para devolverla, tendrás que pedírselo a un super admin.'
      }
      accion="Quitar del local"
      pendiente={quitar.isPending}
      error={quitar.error}
      onConfirmar={confirmar}
      onCerrar={onCerrar}
    />
  );
}

function OtroLocal({
  persona,
  roles,
  locales,
}: Props & {
  locales: { id: string; nombre: string }[];
}) {
  const [localId, setLocalId] = useState(locales[0]?.id ?? '');
  const [rolId, setRolId] = useState('');
  const { pendiente, error, enviar } = useAsignar(persona);
  const local = locales.find((l) => l.id === localId);

  return (
    <div role="group" aria-label="Agregar a otro local" className="space-y-4 p-6">
      <h2 className="text-lg font-medium">Agregar a otro local</h2>
      <Campo etiqueta="Local">
        {(control) => (
          <Selector {...control} value={localId} onChange={(e) => setLocalId(e.target.value)}>
            {locales.map((l) => (
              <option key={l.id} value={l.id}>
                {l.nombre}
              </option>
            ))}
          </Selector>
        )}
      </Campo>
      <SelectorDeRol roles={roles} value={rolId} onChange={(e) => setRolId(e.target.value)} />
      <ErrorDeFormulario mensaje={error} />
      <Button
        variant="outline"
        disabled={pendiente || !rolId || !local}
        onClick={() => enviar(localId, rolId, true, `Ya puede entrar a ${local?.nombre}.`)}
      >
        {pendiente ? 'Guardando…' : 'Agregar al local'}
      </Button>
    </div>
  );
}
