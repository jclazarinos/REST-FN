import type { MesaDto } from '@/api/generado/modelos';

const SIN_ZONA = 'Sin zona';

/** Las mesas por zona, en orden alfabético y por número; "Sin zona" va al final. La usan el plano y cambiar de mesa. */
export function agruparPorZona(mesas: MesaDto[]): [string, MesaDto[]][] {
  const porZona = new Map<string, MesaDto[]>();
  for (const mesa of [...mesas].sort((a, b) => a.numero - b.numero)) {
    const zona = mesa.zona?.trim() || SIN_ZONA;
    porZona.set(zona, [...(porZona.get(zona) ?? []), mesa]);
  }
  return [...porZona].sort(([a], [b]) =>
    a === SIN_ZONA ? 1 : b === SIN_ZONA ? -1 : a.localeCompare(b, 'es'),
  );
}
