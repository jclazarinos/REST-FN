import type { PermisoDto } from '@/api/generado/modelos';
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
import { contarAsignaciones } from '../textos';

interface Props {
  nombre: string;
  asignaciones: number;
  agregados: PermisoDto[];
  quitados: PermisoDto[];
  onConfirmar: () => void;
  onCerrar: () => void;
}

/** Un rol en uso cambia lo que puede hacer gente que está trabajando: antes de guardar se lee qué gana y qué pierde. */
export function ConfirmarCambios({
  nombre,
  asignaciones,
  agregados,
  quitados,
  onConfirmar,
  onCerrar,
}: Props) {
  return (
    <AlertDialog open onOpenChange={(abierto) => !abierto && onCerrar()}>
      <AlertDialogContent className="max-h-[90dvh] overflow-y-auto">
        <AlertDialogHeader>
          <AlertDialogTitle>¿Guardar los cambios de {nombre}?</AlertDialogTitle>
          <AlertDialogDescription>
            Tiene {contarAsignaciones(asignaciones)}. El cambio rige en todas las sedes; las
            sesiones abiertas lo reciben en 15 minutos como máximo.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <Lista titulo="Se agrega" permisos={agregados} />
        <Lista titulo="Se quita" permisos={quitados} />
        {agregados.length + quitados.length === 0 && (
          <p className="text-sm">Sus permisos no cambian.</p>
        )}
        <AlertDialogFooter>
          <AlertDialogCancel>Volver</AlertDialogCancel>
          <Button onClick={onConfirmar}>Guardar cambios</Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

function Lista({ titulo, permisos }: { titulo: string; permisos: PermisoDto[] }) {
  if (permisos.length === 0) return null;
  return (
    <div className="text-sm">
      <p className="font-medium">{titulo}</p>
      <ul aria-label={titulo} className="list-disc pl-5">
        {permisos.map((p) => (
          <li key={p.codigo}>
            {p.modulo}: {p.descripcion}
          </li>
        ))}
      </ul>
    </div>
  );
}
