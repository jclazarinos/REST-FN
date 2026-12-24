import { useEffect, useId, useState } from 'react';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

const RETARDO = 300;

interface Props {
  etiqueta: string;
  maxLength: number;
  /** Lo que se está buscando ahora (normalmente, el parámetro de la URL). */
  valor: string;
  /** Se llama al dejar de escribir, sin espacios sobrantes. */
  onBuscar: (texto: string) => void;
}

/** Campo de búsqueda de un listado: espera a que se deje de escribir (una consulta por palabra, no una por letra). */
export function Buscador({ etiqueta, maxLength, valor, onBuscar }: Props) {
  const id = useId();
  const [texto, setTexto] = useState(valor);

  // `onBuscar` cambia en cada render: la espera vuelve a empezar y siempre usa los filtros de ese momento.
  useEffect(() => {
    const nuevo = texto.trim();
    if (nuevo === valor) return;
    const espera = setTimeout(() => onBuscar(nuevo), RETARDO);
    return () => clearTimeout(espera);
  }, [texto, valor, onBuscar]);

  return (
    <div className="min-w-60 flex-1 space-y-2">
      <Label htmlFor={id}>{etiqueta}</Label>
      <Input
        id={id}
        type="search"
        autoComplete="off"
        maxLength={maxLength}
        value={texto}
        onChange={(e) => setTexto(e.target.value)}
      />
    </div>
  );
}
