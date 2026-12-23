import { describe, expect, it } from 'vitest';
import { plato } from './datos-de-prueba';
import { agruparPorEnvio } from './envios';

const LAS_13_00 = '2026-12-22T18:00:00Z';
const LAS_13_05 = '2026-12-22T18:05:00Z';

const resumen = (envios: ReturnType<typeof agruparPorEnvio>) =>
  envios.map((e) => [e.pedidoNumero, e.platos.map((p) => p.id)]);

describe('RF-16 Una tarjeta por envío', () => {
  it('Platos_del_mismo_envio_van_en_una_tarjeta', () => {
    const [envio, ...otros] = agruparPorEnvio([plato('a'), plato('b'), plato('c')]);

    expect(otros).toEqual([]);
    expect(envio).toMatchObject({ pedidoNumero: 12, mesaNumero: 4, mesero: 'Ana Torres' });
    expect(envio?.platos.map((p) => p.id)).toEqual(['a', 'b', 'c']);
  });

  it('Un_segundo_envio_de_la_misma_mesa_es_otra_tarjeta', () => {
    const otraMesa = { pedidoId: 'pedido-13', pedidoNumero: 13, creadoEn: '2026-12-22T18:02:00Z' };

    const envios = agruparPorEnvio([
      plato('a', { creadoEn: LAS_13_00 }),
      plato('b', otraMesa),
      plato('c', { creadoEn: LAS_13_05 }),
    ]);

    // El segundo envío del 12 espera su turno detrás del 13: no se suma a la primera tarjeta.
    expect(resumen(envios)).toEqual([
      [12, ['a']],
      [13, ['b']],
      [12, ['c']],
    ]);
    expect(new Set(envios.map((e) => e.clave)).size).toBe(3);
  });

  it('Dos_pedidos_con_la_misma_hora_no_se_mezclan', () => {
    const envios = agruparPorEnvio([
      plato('a'),
      plato('b', { pedidoId: 'pedido-13', pedidoNumero: 13 }),
      plato('c'),
    ]);

    expect(resumen(envios)).toEqual([
      [12, ['a', 'c']],
      [13, ['b']],
    ]);
  });

  it('Sin_platos_no_hay_tarjetas', () => {
    expect(agruparPorEnvio([])).toEqual([]);
  });
});
