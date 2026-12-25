import { afterAll, describe, expect, it, vi } from 'vitest';

const NBSP = '\u00a0';

// El proceso corre en otra zona (Tokio, UTC+9), como un equipo mal configurado: lo que sale tiene que ser la hora de
// Lima igual. La zona se fija ANTES de importar formato.ts, porque sus formateadores se crean al cargar el módulo
// (y en un equipo que ya está en Lima, una prueba sin esto pasaría aunque faltara el timeZone).
vi.stubEnv('TZ', 'Asia/Tokyo');
afterAll(() => {
  vi.unstubAllEnvs();
});
const {
  contarPersonas,
  diaEnLima,
  formatearDia,
  formatearDiaMes,
  formatearFecha,
  formatearFechaHora,
  formatearHora,
  formatearNumero,
  formatearPorcentaje,
  formatearSoles,
  hoyEnLima,
  instanteDeLima,
  leerDia,
  sumarDias,
} = await import('./formato');

describe('Cantidades y porcentajes', () => {
  it('Formatea_cantidades_y_porcentajes', () => {
    expect(formatearNumero(1200)).toBe('1,200');
    expect(formatearPorcentaje(0.3819)).toBe('38.2%');
    expect(formatearPorcentaje(1)).toBe('100%');
  });
});

describe('RF-06 Fechas en hora de Lima', () => {
  it('Formatea_una_fecha_UTC_en_hora_de_Lima', () => {
    // 15:30 UTC = 10:30 en Lima (UTC-5, sin horario de verano) = 00:30 del día siguiente en Tokio.
    expect(formatearFecha('2026-12-18T15:30:00Z')).toBe('18/12/2026');
    expect(formatearHora('2026-12-18T15:30:00Z')).toBe('10:30');
    expect(formatearFechaHora('2026-12-18T15:30:00Z')).toBe('18/12/2026 10:30');
  });

  it('El_dia_de_Lima_no_es_el_dia_UTC', () => {
    // 03:00 UTC del 19 = 22:00 del 18 en Lima: el pedido es del 18.
    const instante = '2026-12-19T03:00:00Z';
    expect(formatearFecha(instante)).toBe('18/12/2026');
    expect(formatearDiaMes(instante)).toBe('18/12');
    expect(formatearHora(instante)).toBe('22:00');
    expect(diaEnLima(instante)).toBe('2026-12-18');
    expect(hoyEnLima(new Date(instante))).toBe('2026-12-18');
  });

  it('Las_horas_van_en_24_h', () => {
    expect(formatearHora('2026-12-19T01:30:00Z')).toBe('20:30');
    expect(formatearHora('2026-12-19T05:05:00Z')).toBe('00:05');
  });

  it('Un_DateOnly_no_se_corre_al_dia_anterior', () => {
    expect(formatearDia('2026-12-20')).toBe('20/12/2026');
    expect(formatearDia('2027-01-01')).toBe('01/01/2027');
    expect(() => formatearDia('20/12/2026')).toThrow(RangeError);
  });

  it('Un_instante_sin_zona_se_toma_como_UTC', () => {
    expect(formatearHora('2026-12-18T15:30:00')).toBe('10:30');
    expect(formatearHora('2026-12-18T15:30:00.1234567')).toBe('10:30');
    expect(formatearHora('2026-12-18T10:30:00-05:00')).toBe('10:30');
    expect(formatearHora(new Date('2026-12-18T15:30:00Z'))).toBe('10:30');
    expect(() => formatearHora('ayer')).toThrow(RangeError);
  });
});

describe('RF-06 Días de la agenda', () => {
  it('Leer_un_dia_acepta_futuros_y_descarta_los_que_no_existen', () => {
    expect(leerDia('2027-03-01', 'hoy')).toBe('2027-03-01');
    expect(leerDia('2028-02-29', 'hoy')).toBe('2028-02-29');
    for (const malo of [null, '', '2027-02-31', '2027-13-01', '0002-01-01', '1/3/2027']) {
      expect(leerDia(malo, 'hoy')).toBe('hoy');
    }
  });

  it('Sumar_dias_cruza_meses_y_anios', () => {
    expect(sumarDias('2026-12-31', 1)).toBe('2027-01-01');
    expect(sumarDias('2027-03-01', -1)).toBe('2027-02-28');
  });

  it('Un_dia_y_hora_de_Lima_como_instante', () => {
    expect(instanteDeLima('2026-12-24', '20:30').toISOString()).toBe('2026-12-25T01:30:00.000Z');
  });

  it('Cuenta_personas', () => {
    expect([1, 4].map(contarPersonas)).toEqual(['1 persona', '4 personas']);
  });
});

describe('RF-06 Montos en soles', () => {
  it('Soles_con_dos_decimales_y_miles', () => {
    expect(formatearSoles(12.5)).toBe(`S/${NBSP}12.50`);
    expect(formatearSoles(0)).toBe(`S/${NBSP}0.00`);
    expect(formatearSoles(1234.5)).toBe(`S/${NBSP}1,234.50`);
    expect(formatearSoles(7.005)).toMatch(/^S\/\u00a07\.0[01]$/); // redondeo de Intl, nunca 3 decimales
    expect(formatearSoles(-3)).toBe(`-S/${NBSP}3.00`);
  });
});
