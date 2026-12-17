import { render, screen } from '@testing-library/react';
import { createMemoryRouter } from 'react-router';
import { RouterProvider } from 'react-router/dom';
import { describe, expect, it } from 'vitest';
import { rutas } from './rutas';

function renderizarEn(ruta: string) {
  const router = createMemoryRouter(rutas, { initialEntries: [ruta] });
  render(<RouterProvider router={router} />);
  return router;
}

describe('rutas', () => {
  it('La_raiz_redirige_al_login', async () => {
    const router = renderizarEn('/');
    expect(await screen.findByRole('heading', { name: 'RestSistem' })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/login');
  });

  it('Una_ruta_inexistente_muestra_no_encontrado', async () => {
    renderizarEn('/no-existe');
    expect(
      await screen.findByRole('heading', { name: 'Página no encontrada' }),
    ).toBeInTheDocument();
  });
});
