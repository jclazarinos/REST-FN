import { useId, useState } from 'react';
import { leerDia } from '@/compartido/formato';
import { FiltroOpciones } from '@/components/filtro-opciones';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { atajos, esRango, type Rango } from '../rango';

interface Props {
  rango: Rango;
  hoy: string;
  /** Por qué ese rango no se puede pedir. */
  problema: string | null;
  onCambiar: (rango: Rango) => void;
}

/** Las fechas del reporte: un atajo o un rango a mano. */
export function RangoFechas({ rango, hoy, problema, onCambiar }: Props) {
  const idError = useId();
  const opciones = atajos(hoy);
  const comun = { hoy, idError: problema ? idError : undefined };
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-end gap-4">
        <FiltroOpciones
          etiqueta="Fechas"
          opciones={opciones}
          valor={opciones.find((o) => esRango(o.rango, rango))?.valor ?? 'otro'}
          onCambiar={(valor) => onCambiar(opciones.find((o) => o.valor === valor)!.rango)}
        />
        <div className="flex flex-wrap gap-4">
          <CampoFecha
            etiqueta="Desde"
            valor={rango.desde}
            onCambiar={(desde) => onCambiar({ ...rango, desde })}
            {...comun}
          />
          <CampoFecha
            etiqueta="Hasta"
            valor={rango.hasta}
            onCambiar={(hasta) => onCambiar({ ...rango, hasta })}
            {...comun}
          />
        </div>
      </div>
      {problema && (
        <p id={idError} role="alert" className="text-sm text-destructive">
          {problema}
        </p>
      )}
    </div>
  );
}

function CampoFecha({
  etiqueta,
  valor,
  hoy,
  idError,
  onCambiar,
}: {
  etiqueta: string;
  valor: string;
  hoy: string;
  idError: string | undefined;
  onCambiar: (dia: string) => void;
}) {
  const id = useId();
  // Al escribir el año a mano el campo pasa por "0002": se guarda lo escrito y solo se avisa cuando es un día válido.
  const [{ texto, visto }, setEscrito] = useState({ texto: valor, visto: valor });
  if (valor !== visto) setEscrito({ texto: valor, visto: valor });
  return (
    <div className="space-y-2">
      <Label htmlFor={id}>{etiqueta}</Label>
      <Input
        id={id}
        type="date"
        className="w-44"
        max={hoy}
        aria-invalid={!!idError}
        aria-describedby={idError}
        value={texto}
        onChange={(e) => {
          const nuevo = e.target.value;
          setEscrito({ texto: nuevo, visto });
          if (leerDia(nuevo, '')) onCambiar(nuevo);
        }}
        // Una fecha a medio escribir no se queda en pantalla: lo que se ve abajo es de la anterior.
        onBlur={() => setEscrito({ texto: valor, visto: valor })}
      />
    </div>
  );
}
