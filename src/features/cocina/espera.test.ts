import { act, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useAhora } from '@/compartido/reloj';
import { estaDemorado, minutosDesde } from './espera';

const ENVIADO = '2026-12-22T18:00:00Z';

afterEach(() => vi.useRealTimers());

describe('RF-17 Tiempo de espera', () => {
  it('Cuenta_minutos_completos', () => {
    expect(minutosDesde(ENVIADO, new Date('2026-12-22T18:00:59Z'))).toBe(0);
    expect(minutosDesde(ENVIADO, new Date('2026-12-22T18:08:30Z'))).toBe(8);
  });

  it('Demorado_desde_los_15_min_y_no_a_los_14', () => {
    expect(estaDemorado(minutosDesde(ENVIADO, new Date('2026-12-22T18:14:59Z')))).toBe(false);
    expect(estaDemorado(minutosDesde(ENVIADO, new Date('2026-12-22T18:15:00Z')))).toBe(true);
  });

  it('Un_reloj_atrasado_da_0_min', () => {
    expect(minutosDesde(ENVIADO, new Date('2026-12-22T17:57:00Z'))).toBe(0);
  });

  it('El_reloj_avanza_solo_cada_30_s', () => {
    vi.useFakeTimers({ now: new Date('2026-12-22T18:07:45Z') });
    const { result, unmount } = renderHook(() => useAhora());
    expect(minutosDesde(ENVIADO, result.current)).toBe(7);

    act(() => vi.advanceTimersByTime(30_000));
    expect(minutosDesde(ENVIADO, result.current)).toBe(8);

    unmount();
    expect(vi.getTimerCount()).toBe(0); // al salir de la pantalla no queda un temporizador vivo
  });
});
