import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { renderizarApp } from '@/test/renderizar';

describe('rutas', () => {
  it('Sin_sesion_la_raiz_redirige_al_login', async () => {
    const router = renderizarApp('/');
    expect(await screen.findByRole('heading', { name: 'RestSistem' })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/login');
  });

  it('Sin_sesion_elegir_local_redirige_al_login', async () => {
    const router = renderizarApp('/elegir-local');
    expect(await screen.findByRole('heading', { name: 'RestSistem' })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/login');
  });

  it('Una_ruta_inexistente_muestra_no_encontrado', async () => {
    renderizarApp('/no-existe');
    expect(
      await screen.findByRole('heading', { name: 'Página no encontrada' }),
    ).toBeInTheDocument();
  });
});
