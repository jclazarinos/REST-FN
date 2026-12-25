import { describe, expect, it } from 'vitest';
import { atajos, completarDias, leerRango, problemaDelRango } from './rango';

const HOY = '2026-12-24';

describe('PA-49 El rango de fechas', () => {
  it('Sin_fechas_hoy_y_con_una_sola_ese_dia', () => {
    expect(leerRango('', '', HOY)).toEqual({ desde: HOY, hasta: HOY });
    expect(leerRango('2026-12-01', '', HOY)).toEqual({ desde: '2026-12-01', hasta: '2026-12-01' });
    expect(leerRango('', '2026-12-02', HOY)).toEqual({ desde: '2026-12-02', hasta: '2026-12-02' });
    expect(leerRango('2026-02-31', 'ayer', HOY)).toEqual({ desde: HOY, hasta: HOY });
  });

  it('Noventa_y_dos_dias_si_y_noventa_y_tres_no', () => {
    // Del 24/09 al 24/12 hay 92 días, contando ambos.
    expect(problemaDelRango({ desde: '2026-09-24', hasta: HOY }, HOY)).toBeNull();
    expect(problemaDelRango({ desde: '2026-09-23', hasta: HOY }, HOY)).toMatch(/92 días/);
  });

  it('Ni_invertido_ni_futuro', () => {
    expect(problemaDelRango({ desde: HOY, hasta: '2026-12-23' }, HOY)).toMatch(/posterior/);
    expect(problemaDelRango({ desde: HOY, hasta: '2026-12-25' }, HOY)).toMatch(/hasta hoy/);
  });

  it('El_mes_pasado_cruza_el_anio_y_respeta_febrero', () => {
    const mesPasado = (hoy: string) => atajos(hoy).find((a) => a.valor === 'mes-pasado')!.rango;
    expect(mesPasado('2027-01-15')).toEqual({ desde: '2026-12-01', hasta: '2026-12-31' });
    expect(mesPasado('2028-03-31')).toEqual({ desde: '2028-02-01', hasta: '2028-02-29' });
  });

  it('Los_dias_que_faltan_van_en_cero', () => {
    const venta = { fecha: '2026-12-31', pedidos: 2, total: 50 };
    expect(completarDias([venta], { desde: '2026-12-30', hasta: '2027-01-01' })).toEqual([
      { fecha: '2026-12-30', pedidos: 0, total: 0 },
      venta,
      { fecha: '2027-01-01', pedidos: 0, total: 0 },
    ]);
  });
});
