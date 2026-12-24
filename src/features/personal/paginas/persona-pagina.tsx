import { ArrowLeft, CircleAlert } from 'lucide-react';
import type { ReactNode } from 'react';
import { Link, useParams } from 'react-router';
import { ErrorApi } from '@/api/error-api';
import {
  useGetApiUsuariosRolesAsignables,
  useObtenerUsuario,
} from '@/api/generado/endpoints/usuarios/usuarios';
import type { RolAsignableDto, UsuarioDetalleDto } from '@/api/generado/modelos';
import { falloLaCarga } from '@/compartido/consulta';
import { EstadoDeError } from '@/components/estado-de-error';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { useSesion } from '@/features/auth';
import { AccesoDeLaPersona } from '../componentes/acceso-de-la-persona';
import { DatosDeLaPersona } from '../componentes/datos-de-la-persona';
import { FormularioAlta } from '../componentes/formulario-alta';
import { LocalesDeLaPersona } from '../componentes/locales-de-la-persona';

/** PA-36 · Rutas /administracion/personal/nuevo y /administracion/personal/{id} (usuarios.gestionar). */
export function PersonaPagina() {
  const { usuarioId } = useParams();
  if (!usuarioId) {
    return (
      <Pagina titulo="Agregar persona">
        <ConRoles>{(roles) => <FormularioAlta roles={roles} />}</ConRoles>
      </Pagina>
    );
  }
  return <Ficha key={usuarioId} usuarioId={usuarioId} />;
}

function Ficha({ usuarioId }: { usuarioId: string }) {
  const esUnoMismo = useSesion()?.usuario.id === usuarioId;
  // El PUT envía nombre y activo juntos: editar sobre una copia vieja desharía lo que otro guardó. gcTime 0: abrir siempre
  // pide; al volver a la pestaña no se recarga, para no cambiar datos bajo el formulario.
  const persona = useObtenerUsuario(usuarioId, {
    query: { gcTime: 0, staleTime: 0, refetchOnWindowFocus: false },
  });

  if (persona.isPending) {
    return (
      <Pagina titulo="Persona">
        <Skeleton className="h-96" />
      </Pagina>
    );
  }
  if (falloLaCarga(persona)) {
    const noExiste = persona.error instanceof ErrorApi && persona.error.status === 404;
    return (
      <Pagina titulo="Persona">
        {noExiste ? (
          <div
            role="alert"
            className="flex flex-col items-center gap-3 rounded-lg border border-destructive bg-card p-6 text-center text-destructive"
          >
            <CircleAlert className="size-8" aria-hidden />
            <p>Esta persona no existe o no trabaja en tu local.</p>
            <Button asChild variant="outline" className="text-foreground">
              <Link to="/administracion/personal">Ver el personal</Link>
            </Button>
          </div>
        ) : (
          <EstadoDeError error={persona.error} onReintentar={() => void persona.refetch()} />
        )}
      </Pagina>
    );
  }

  const { data } = persona;
  return (
    <Pagina titulo={data.nombre} inactiva={!data.activo}>
      {esUnoMismo ? (
        <FichaPropia persona={data} />
      ) : (
        <>
          <DatosDeLaPersona persona={data} />
          {data.esSuperAdmin ? (
            <p className="rounded-lg border bg-card p-6 text-sm">
              Es super admin: entra a todos los locales y no necesita un rol.
            </p>
          ) : (
            <ConRoles>{(roles) => <LocalesDeLaPersona persona={data} roles={roles} />}</ConRoles>
          )}
          <AccesoDeLaPersona persona={data} />
        </>
      )}
    </Pagina>
  );
}

/** RN-09: nadie se edita a sí mismo desde aquí. */
function FichaPropia({ persona }: { persona: UsuarioDetalleDto }) {
  return (
    <section className="space-y-4 rounded-lg border bg-card p-6">
      <p className="text-sm text-muted-foreground">
        Es tu propia ficha: tus datos y tu rol los cambia otra persona.
      </p>
      <dl className="space-y-3 text-sm">
        <div>
          <dt className="text-muted-foreground">Correo</dt>
          <dd className="font-medium break-words">{persona.email}</dd>
        </div>
        {persona.locales.map((a) => (
          <div key={a.localId}>
            <dt className="text-muted-foreground">{a.local}</dt>
            <dd className="font-medium">{a.rol}</dd>
          </div>
        ))}
      </dl>
      <Button asChild variant="outline">
        <Link to="/mi-cuenta">Cambiar mi contraseña</Link>
      </Button>
    </section>
  );
}

/** Los roles que quien está en la sesión puede dar (CU-66, RN-07). */
function ConRoles({ children }: { children: (roles: RolAsignableDto[]) => ReactNode }) {
  const roles = useGetApiUsuariosRolesAsignables();
  if (roles.isPending) return <Skeleton className="h-40" />;
  if (falloLaCarga(roles)) {
    return <EstadoDeError error={roles.error} onReintentar={() => void roles.refetch()} />;
  }
  return children(roles.data);
}

function Pagina({
  titulo,
  inactiva = false,
  children,
}: {
  titulo: string;
  inactiva?: boolean;
  children: ReactNode;
}) {
  return (
    <main className="mx-auto max-w-2xl space-y-6 p-4 sm:p-6">
      <header className="flex items-center gap-3">
        <Button asChild variant="ghost" size="icon" aria-label="Volver a Personal">
          <Link to="/administracion/personal">
            <ArrowLeft aria-hidden />
          </Link>
        </Button>
        <h1 className="min-w-0 text-2xl font-semibold break-words">{titulo}</h1>
        {inactiva && <Badge variant="destructive">Inactiva</Badge>}
      </header>
      {children}
    </main>
  );
}
