import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useId, useState } from 'react';
import { leerDia, sumarDias } from '@/compartido/formato';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

interface Props {
  dia: string;
  hoy: string;
  onCambiar: (dia: string) => void;
}

/** El día de la agenda: anterior, siguiente, hoy o cualquiera. */
export function CampoDia({ dia, hoy, onCambiar }: Props) {
  const id = useId();
  // Al escribir el año a mano el campo pasa por "0002": se guarda lo escrito y solo se avisa cuando es un día válido.
  const [{ texto, visto }, setEscrito] = useState({ texto: dia, visto: dia });
  if (dia !== visto) setEscrito({ texto: dia, visto: dia });

  return (
    <div className="flex flex-wrap items-end gap-2">
      <Button
        variant="outline"
        size="icon"
        aria-label="Día anterior"
        onClick={() => onCambiar(sumarDias(dia, -1))}
      >
        <ChevronLeft aria-hidden />
      </Button>
      <div className="space-y-2">
        <Label htmlFor={id}>Día</Label>
        <Input
          id={id}
          type="date"
          className="w-44"
          value={texto}
          onChange={(e) => {
            const nuevo = e.target.value;
            setEscrito({ texto: nuevo, visto });
            if (leerDia(nuevo, '')) onCambiar(nuevo);
          }}
        />
      </div>
      <Button
        variant="outline"
        size="icon"
        aria-label="Día siguiente"
        onClick={() => onCambiar(sumarDias(dia, 1))}
      >
        <ChevronRight aria-hidden />
      </Button>
      {dia !== hoy && (
        <Button variant="outline" onClick={() => onCambiar(hoy)}>
          Hoy
        </Button>
      )}
    </div>
  );
}
