import { ShieldAlert } from 'lucide-react';
import type { PermisoDto } from '@/api/generado/modelos';
import type { Permiso } from '@/compartido/permisos';
import { Badge } from '@/components/ui/badge';
import { tienePermiso, useSesion } from '@/features/auth';
import { ordenar } from '../esquemas';

/** El módulo del catálogo que abre las demás puertas: locales, usuarios y los propios roles. */
const MODULO_SENSIBLE = 'Acceso';

interface Props {
  catalogo: PermisoDto[];
  elegidos: string[];
  /** Sin él, se ven pero no se cambian. */
  onCambiar?: (elegidos: string[]) => void;
}

/** El catálogo por módulo, con su descripción (el código es cosa del sistema) y cuántos están marcados. */
export function PermisosPorModulo({ catalogo, elegidos, onCambiar }: Props) {
  const sesion = useSesion();
  const modulos = [...new Set(catalogo.map((p) => p.modulo))];
  const alternar = (codigo: string) =>
    onCambiar?.(
      ordenar(
        elegidos.includes(codigo) ? elegidos.filter((p) => p !== codigo) : [...elegidos, codigo],
      ),
    );

  return (
    <div className="space-y-6">
      {modulos.map((modulo) => {
        const permisos = catalogo.filter((p) => p.modulo === modulo);
        const marcados = permisos.filter((p) => elegidos.includes(p.codigo)).length;
        return (
          <fieldset key={modulo}>
            <legend className="mb-2 flex items-center gap-2 text-sm font-medium">
              <span>
                {modulo} ({marcados} de {permisos.length})
              </span>{' '}
              {modulo === MODULO_SENSIBLE && (
                <Badge variant="advertencia">
                  <ShieldAlert aria-hidden />
                  Sensible
                </Badge>
              )}
            </legend>
            {modulo === MODULO_SENSIBLE && (
              <p className="mb-2 text-sm text-muted-foreground">
                Abren la administración del negocio. Dalos solo a quien lo dirige.
              </p>
            )}
            <div className="divide-y border-y">
              {permisos.map((p) => {
                const suyo = tienePermiso(sesion, p.codigo as Permiso);
                const marcado = elegidos.includes(p.codigo);
                return (
                  <label
                    key={p.codigo}
                    className="flex min-h-12 items-center gap-3 py-2 text-sm has-enabled:cursor-pointer"
                  >
                    <input
                      type="checkbox"
                      className="size-5 shrink-0 accent-primary"
                      checked={marcado}
                      disabled={!onCambiar || !suyo}
                      onChange={() => alternar(p.codigo)}
                    />
                    <span className="min-w-0 break-words">
                      {p.descripcion}{' '}
                      {/* En solo lectura, solo los que lo impiden: los que el rol tiene y la sesión no. */}
                      {!suyo && (onCambiar || marcado) && (
                        <span className="text-muted-foreground">(tú no tienes este permiso)</span>
                      )}
                    </span>
                  </label>
                );
              })}
            </div>
          </fieldset>
        );
      })}
    </div>
  );
}
