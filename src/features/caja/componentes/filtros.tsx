import { hoyEnLima } from '@/compartido/formato';
import { Campo } from '@/components/campo';
import { Input } from '@/components/ui/input';

/** El filtro por día que comparten los cierres (PA-38) y los comprobantes (PA-40). */

export function FiltroDia({
  valor,
  onCambiar,
}: {
  valor: string;
  onCambiar: (dia: string) => void;
}) {
  return (
    <div className="w-44">
      <Campo etiqueta="Día">
        {(control) => (
          <Input
            {...control}
            type="date"
            max={hoyEnLima()}
            value={valor}
            onChange={(e) => onCambiar(e.target.value)}
          />
        )}
      </Campo>
    </div>
  );
}
