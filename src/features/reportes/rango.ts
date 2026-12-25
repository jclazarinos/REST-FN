import type { VentaPorDiaDto } from '@/api/generado/modelos';
import { leerDia, sumarDias } from '@/compartido/formato';

/** Días de Lima ("2026-12-24"), ambos inclusive. */
export interface Rango {
  desde: string;
  hasta: string;
}

/** RN-96, como RangoFechasQuery.MaximoDias del backend. El OpenAPI no lo trae: si cambia allá, un 400 lo dirá aquí. */
export const MAXIMO_DIAS = 92;

/** El rango de la URL, con las reglas del backend: sin fechas, hoy; con una sola, ese día. */
export function leerRango(desde: string, hasta: string, hoy: string): Rango {
  const d = leerDia(desde, '');
  const h = leerDia(hasta, '');
  return { desde: d || h || hoy, hasta: h || d || hoy };
}

export function esRango(a: Rango, b: Rango): boolean {
  return a.desde === b.desde && a.hasta === b.hasta;
}

/** Por qué no se puede pedir ese rango, o null si se puede. Las fechas AAAA-MM-DD se comparan como texto. */
export function problemaDelRango({ desde, hasta }: Rango, hoy: string): string | null {
  if (desde > hasta) return 'La fecha inicial no puede ser posterior a la final.';
  if (hasta > hoy) return 'Elige fechas hasta hoy: aún no hay ventas de los días que vienen.';
  if (sumarDias(desde, MAXIMO_DIAS - 1) < hasta)
    return `Elige ${MAXIMO_DIAS} días como máximo (unos tres meses).`;
  return null;
}

/** Los rangos de un toque. El 1 del mes "Hoy" y "Este mes" son el mismo: se marca el primero. */
export function atajos(hoy: string): { valor: string; texto: string; rango: Rango }[] {
  const inicioDeMes = `${hoy.slice(0, 8)}01`;
  const finMesPasado = sumarDias(inicioDeMes, -1);
  return [
    { valor: 'hoy', texto: 'Hoy', rango: { desde: hoy, hasta: hoy } },
    { valor: '7-dias', texto: '7 días', rango: { desde: sumarDias(hoy, -6), hasta: hoy } },
    { valor: 'este-mes', texto: 'Este mes', rango: { desde: inicioDeMes, hasta: hoy } },
    {
      valor: 'mes-pasado',
      texto: 'Mes pasado',
      rango: { desde: `${finMesPasado.slice(0, 8)}01`, hasta: finMesPasado },
    },
  ];
}

/** El backend solo trae los días con ventas: los demás van en cero, para que un día cerrado se vea en el gráfico. */
export function completarDias(porDia: VentaPorDiaDto[], { desde, hasta }: Rango): VentaPorDiaDto[] {
  const conVentas = new Map(porDia.map((d) => [d.fecha, d]));
  const dias: VentaPorDiaDto[] = [];
  for (let fecha = desde; fecha <= hasta; fecha = sumarDias(fecha, 1)) {
    dias.push(conVentas.get(fecha) ?? { fecha, pedidos: 0, total: 0 });
  }
  return dias;
}
