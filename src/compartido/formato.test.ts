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
  diaEnLima,
  formatearDia,
  formatearFecha,
  formatearFechaHora,
  formatearHora,
  formatearSoles,
  hoyEnLima,
} = await import('./formato');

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

describe('RF-06 Montos en soles', () => {
  it('Soles_con_dos_decimales_y_miles', () => {
    expect(formatearSoles(12.5)).toBe(`S/${NBSP}12.50`);
    expect(formatearSoles(0)).toBe(`S/${NBSP}0.00`);
    expect(formatearSoles(1234.5)).toBe(`S/${NBSP}1,234.50`);
    expect(formatearSoles(7.005)).toMatch(/^S\/\u00a07\.0[01]$/); // redondeo de Intl, nunca 3 decimales
    expect(formatearSoles(-3)).toBe(`-S/${NBSP}3.00`);
  });
});
