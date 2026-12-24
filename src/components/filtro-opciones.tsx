import { cn } from '@/compartido/utils';
import { Button } from '@/components/ui/button';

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
