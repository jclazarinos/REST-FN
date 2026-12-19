import { describe, expect, it } from 'vitest';
import { esquemaMonto, leerMonto, restar, sumar } from './montos';

describe('RF-11 Montos que se escriben', () => {
  it('Acepta_coma_o_punto_y_hasta_dos_decimales', () => {
    expect(leerMonto('12,50')).toBe(12.5);
    expect(leerMonto(' 12.5 ')).toBe(12.5);
    expect(leerMonto('100')).toBe(100);
    expect(leerMonto('12.345')).toBeNull();
    expect(leerMonto('-3')).toBeNull();
    expect(leerMonto('1e3')).toBeNull();
    expect(leerMonto('')).toBeNull();
    expect(leerMonto('100000000')).toBeNull();
  });

  it('Las_sumas_en_centimos_no_arrastran_errores', () => {
    expect(0.1 + 0.2).not.toBe(0.3); // por qué existe esta regla
    expect(sumar(0.1, 0.2)).toBe(0.3);
    expect(restar(100, 33.3)).toBe(66.7);
    expect(sumar(33.33, 33.33, 33.34)).toBe(100);
    expect(restar(150, 150.1)).toBe(-0.1);
  });

  it('El_esquema_da_mensajes_en_espanol', () => {
    const pago = esquemaMonto({ minimo: 0.01 });
    expect(pago.safeParse('25,90')).toEqual({ success: true, data: 25.9 });
    expect(pago.safeParse('').error?.issues[0]?.message).toBe('Escribe el monto.');
    expect(pago.safeParse('abc').error?.issues[0]?.message).toBe(
      'Escribe un monto válido, con hasta 2 decimales.',
    );
    expect(pago.safeParse('0').error?.issues[0]?.message).toBe('El monto debe ser mayor que cero.');
    expect(esquemaMonto().safeParse('0')).toEqual({ success: true, data: 0 });
  });
});
