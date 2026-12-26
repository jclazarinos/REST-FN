import { describe, expect, it } from 'vitest';
import {
  conUnidad,
  costoLegible,
  esquemaCantidad,
  leerCantidad,
  restarCantidad,
} from './cantidades';

describe('Cantidades de inventario', () => {
  it.each([
    ['200', 200],
    ['0,5', 0.5],
    [' 1.125 ', 1.125],
    ['0', 0],
    ['1.1234', null],
    ['1,000.5', null],
    ['-3', null],
    ['12345678', null],
    ['', null],
  ])('Lee_%s', (texto, esperado) => expect(leerCantidad(texto)).toBe(esperado));

  it('Muestra_la_unidad_y_el_costo_por_kilo', () => {
    expect(conUnidad(5000, 'Gramo')).toBe('5,000 g');
    expect(conUnidad(-0.5, 'Unidad')).toBe('-0.5 unid.');
    expect(costoLegible(0.032, 'Gramo').replace(/\s/g, ' ')).toBe('S/ 32.00 por kg');
    expect(costoLegible(2.5, 'Unidad').replace(/\s/g, ' ')).toBe('S/ 2.50 por unidad');
  });

  it('Resta_sin_error_de_coma_flotante', () => expect(restarCantidad(0.3, 0.1)).toBe(0.2));

  it('El_cero_solo_vale_si_se_admite', () => {
    expect(esquemaCantidad().safeParse('0').success).toBe(false);
    expect(esquemaCantidad({ admiteCero: true }).parse('0')).toBe(0);
  });
});
