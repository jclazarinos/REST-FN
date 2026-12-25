import type { PermisoDto, RolDto } from '@/api/generado/modelos';
import { Aviso } from '@/components/aviso';
import { PermisosPorModulo } from './permisos-por-modulo';

/** RN-147: un rol con permisos que la sesión no tiene se mira, pero no se edita ni se elimina. */
export function RolSoloLectura({ rol, catalogo }: { rol: RolDto; catalogo: PermisoDto[] }) {
  return (
    <>
      <Aviso>
        Solo lectura: este rol tiene permisos que tú no tienes. Lo puede cambiar quien los tenga
        todos.
      </Aviso>
      <section aria-label="Permisos del rol" className="space-y-5 rounded-lg border bg-card p-6">
        {rol.descripcion && <p className="text-sm text-muted-foreground">{rol.descripcion}</p>}
        <PermisosPorModulo catalogo={catalogo} elegidos={rol.permisos} />
      </section>
    </>
  );
}
