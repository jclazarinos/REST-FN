import { Button } from '@/components/ui/button';

interface Props {
  /** Qué cambió: "este rol", "esta mesa". */
  que: string;
  /** Qué se carga: "el rol actual", "la mesa actual". */
  actual: string;
  onCargar: () => void;
}

/** RF-23 · Otra persona guardó la misma ficha: no se puede guardar encima, solo cargar la actual (useFichaAbierta). */
export function AvisoCambioAjeno({ que, actual, onCargar }: Props) {
  return (
    <div role="alert" className="space-y-3 rounded-lg border border-destructive bg-card p-4">
      <p className="text-sm text-destructive">
        Otra persona cambió {que} después de que empezaste a editar. Carga {actual} y vuelve a hacer
        tus cambios: lo que escribiste aquí se descarta.
      </p>
      <Button type="button" variant="outline" onClick={onCargar}>
        Cargar {actual}
      </Button>
    </div>
  );
}
