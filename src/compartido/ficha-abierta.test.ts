import { act, renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { useFichaAbierta, versionDe } from './ficha-abierta';

const ficha = (version: number, nombre = 'Lomo') => ({ version, nombre });
type Ficha = ReturnType<typeof ficha> | null;

const abrirFicha = (inicial: Ficha) =>
  renderHook(({ actual }: { actual: Ficha }) => useFichaAbierta(actual, versionDe), {
    initialProps: { actual: inicial },
  });

describe('RF-23 useFichaAbierta', () => {
  it('Conserva_la_ficha_con_que_se_abrio_y_avisa_si_llega_otra', () => {
    const { result, rerender } = abrirFicha(ficha(7));
    expect(result.current.cambioAjeno).toBe(false);

    rerender({ actual: ficha(7) }); // una recarga sin cambios
    expect(result.current.cambioAjeno).toBe(false);

    rerender({ actual: ficha(8, 'Lomo fino') });
    expect(result.current.cambioAjeno).toBe(true);
    expect(result.current.base).toEqual(ficha(7));

    act(() => result.current.abrir(ficha(8, 'Lomo fino')));
    expect(result.current.cambioAjeno).toBe(false);
    expect(result.current.base).toEqual(ficha(8, 'Lomo fino'));
  });

  it('Un_guardado_propio_no_avisa_aunque_los_datos_lleguen_despues', () => {
    const { result, rerender } = abrirFicha(ficha(7));

    act(() => result.current.abrir(ficha(8))); // guardó, y la caché aún tiene la 7
    expect(result.current.cambioAjeno).toBe(false);
    rerender({ actual: ficha(8) });
    expect(result.current.cambioAjeno).toBe(false);

    rerender({ actual: ficha(9) }); // ahora sí, otra persona
    expect(result.current.cambioAjeno).toBe(true);
  });

  it('Avisa_aunque_vuelva_a_los_valores_que_habia_antes', () => {
    // RN-151: un precio puede cambiar y volver a ser el de antes; una versión, no.
    const { result, rerender } = renderHook(
      ({ precio }: { precio: number }) => useFichaAbierta(precio, (p) => p),
      { initialProps: { precio: 30 } },
    );
    rerender({ precio: 35 });
    act(() => result.current.abrir(35));
    expect(result.current.cambioAjeno).toBe(false);

    rerender({ precio: 30 });
    expect(result.current.cambioAjeno).toBe(true);
  });

  it('Una_ficha_nueva_no_tiene_nada_que_avisar', () => {
    expect(abrirFicha(null).result.current).toMatchObject({ base: null, cambioAjeno: false });
  });
});
