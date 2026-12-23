import { focusManager, QueryClientProvider } from '@tanstack/react-query';
import { renderHook } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { config } from '@/compartido/config';
import { crearQueryClientDePrueba } from '@/test/renderizar';
import { servidor } from '@/test/servidor';
import { useCola, usePase } from './consultas';
import { plato } from './datos-de-prueba';

/** GET /api/cocina/platos: guarda el ?Estado= de cada llamada (null = la cola). */
function platosEnElServidor() {
  const llamadas: (string | null)[] = [];
  servidor.use(
    http.get(`${config.apiUrl}/api/cocina/platos`, ({ request }) => {
      llamadas.push(new URL(request.url).searchParams.get('Estado'));
      return HttpResponse.json([plato('a')]);
    }),
  );
  return llamadas;
}

function montar(hook: typeof useCola, queryClient = crearQueryClientDePrueba()) {
  return renderHook(() => hook(), {
    wrapper: ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    ),
  });
}

afterEach(() => {
  focusManager.setFocused(undefined);
  vi.useRealTimers();
});

describe('RF-15 Cocina al día', () => {
  it('La_cola_se_vuelve_a_pedir_cada_5_s', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const llamadas = platosEnElServidor();
    const { result } = montar(useCola);
    await vi.waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(llamadas).toEqual([null]);

    await vi.advanceTimersByTimeAsync(4_000);
    expect(llamadas).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(1_000);
    expect(llamadas).toEqual([null, null]);
  });

  it('El_pase_pide_solo_los_listos_cada_5_s', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const llamadas = platosEnElServidor();
    const { result } = montar(usePase);
    await vi.waitFor(() => expect(result.current.isSuccess).toBe(true));

    await vi.advanceTimersByTimeAsync(5_000);
    expect(llamadas).toEqual(['Listo', 'Listo']);
  });

  it('Al_volver_a_una_vista_se_pide_en_el_acto', async () => {
    const llamadas = platosEnElServidor();
    const queryClient = crearQueryClientDePrueba();
    const primera = montar(useCola, queryClient);
    await vi.waitFor(() => expect(primera.result.current.isSuccess).toBe(true));
    primera.unmount();

    const segunda = montar(useCola, queryClient);
    expect(segunda.result.current.data).toHaveLength(1); // lo que ya había se ve sin esperar…
    await vi.waitFor(() => expect(llamadas).toHaveLength(2)); // …y se actualiza sin esperar los 5 s
  });

  it('Con_la_pestana_oculta_no_se_pide', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const llamadas = platosEnElServidor();
    const { result } = montar(useCola);
    await vi.waitFor(() => expect(result.current.isSuccess).toBe(true));

    focusManager.setFocused(false);
    await vi.advanceTimersByTimeAsync(20_000);
    expect(llamadas).toHaveLength(1);

    // Con datos aún frescos (staleTime 30 s), volver a la pestaña también debe pedirlos en el acto.
    focusManager.setFocused(true);
    await vi.advanceTimersByTimeAsync(500);
    expect(llamadas).toHaveLength(2);
  });
});
