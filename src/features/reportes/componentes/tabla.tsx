interface Props {
  titulo: string;
  /** La primera es el nombre de la fila; las demás son cifras y van a la derecha. */
  columnas: string[];
  filas: { clave: string; celdas: string[] }[];
}

/** Una tabla de cifras. Su título lo lee el lector de pantalla; a la vista ya lo dice la pestaña o el gráfico. */
export function Tabla({ titulo, columnas, filas }: Props) {
  return (
    <div className="overflow-x-auto rounded-lg border bg-card">
      <table className="w-full text-sm">
        <caption className="sr-only">{titulo}</caption>
        <thead>
          <tr className="border-b text-muted-foreground">
            {columnas.map((c, i) => (
              <th
                key={c}
                scope="col"
                className={`px-4 py-3 font-medium ${i === 0 ? 'text-left' : 'text-right'}`}
              >
                {c}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {filas.map(({ clave, celdas: [nombre, ...cifras] }) => (
            <tr key={clave} className="border-b last:border-0">
              <th scope="row" className="px-4 py-3 text-left font-medium">
                {nombre}
              </th>
              {cifras.map((cifra, i) => (
                <td key={columnas[i + 1]} className="px-4 py-3 text-right tabular-nums">
                  {cifra}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
