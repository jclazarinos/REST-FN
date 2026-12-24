import { hoyEnLima } from '@/compartido/formato';
import { cn } from '@/compartido/utils';
import { Campo } from '@/components/campo';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

/** Piezas de filtro que comparten los cierres (PA-38) y los comprobantes (PA-40). */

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

/** Opciones que se excluyen: una siempre está elegida ('' es "Todos"). */
export function FiltroOpciones<Valor extends string>({
  etiqueta,
  opciones,
  valor,
  onCambiar,
}: {
  etiqueta: string;
  opciones: { valor: Valor; texto: string }[];
  valor: Valor;
  onCambiar: (valor: Valor) => void;
}) {
  return (
    <div role="group" aria-label={etiqueta} className="flex flex-wrap gap-2">
      {opciones.map((o) => (
        <Button
          key={o.valor}
          variant={valor === o.valor ? 'secondary' : 'outline'}
          aria-pressed={valor === o.valor}
          className={cn(valor === o.valor && 'border border-secondary')}
          onClick={() => onCambiar(o.valor)}
        >
          {o.texto}
        </Button>
      ))}
    </div>
  );
}
