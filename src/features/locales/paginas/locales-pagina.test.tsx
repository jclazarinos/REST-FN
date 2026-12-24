import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import type { LocalDto } from '@/api/generado/modelos';
import { iniciarSesion } from '@/features/auth';
import { crearAuth, permisosDeRol } from '@/test/datos';
import { renderizarApp } from '@/test/renderizar';
import { servidor } from '@/test/servidor';
import { crearLocal, duenio, urlLocales } from '../datos-de-prueba';

const RUTA = '/administracion/locales';

/** GET /api/locales responde siempre lo mismo y anota cada consulta. */
function enElServidor(items: LocalDto[], total = items.length) {
  const consultas: Record<string, string>[] = [];
  servidor.use(
    http.get(urlLocales, ({ request }) => {
      const p = Object.fromEntries(new URL(request.url).searchParams);
      consultas.push(p);
      return HttpResponse.json({ items, pagina: Number(p.Pagina), tamano: 20, total });
    }),
  );
  return consultas;
}

describe('PA-25 Locales', () => {
  it('Lista_los_locales_con_delivery_reservas_e_inactivo', async () => {
    duenio();
    enElServidor([
      crearLocal({ deliveryHabilitado: true }),
      crearLocal({
        id: 'surco',
        nombre: 'Surco',
        direccion: 'Jr. Lima 1',
        reservasHabilitadas: false,
        activo: false,
      }),
    ]);
    renderizarApp(RUTA);

    const lista = await screen.findByRole('list', { name: 'Locales' });
    const barranco = within(lista).getByRole('link', {
      name: 'Barranco Av. Grau 200, Barranco Delivery Reservas',
    });
    expect(barranco).toHaveAttribute('href', `${RUTA}/${crearLocal().id}`);
    expect(
      within(lista).getByRole('link', { name: 'Surco Jr. Lima 1 Inactivo' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Nuevo local' })).toHaveAttribute(
      'href',
      `${RUTA}/nuevo`,
    );
    expect(screen.queryByRole('navigation', { name: 'Páginas' })).not.toBeInTheDocument();
  });

  it('Buscar_y_solo_activos_van_en_la_url_y_en_la_consulta', async () => {
    duenio();
    const consultas = enElServidor([crearLocal()], 45);
    const router = renderizarApp(`${RUTA}?pagina=2`);

    await userEvent.type(await screen.findByLabelText('Buscar por nombre o dirección'), 'grau ');
    await waitFor(() => expect(router.state.location.search).toBe('?buscar=grau'));
    await waitFor(() => expect(consultas).toHaveLength(2));
    await userEvent.click(screen.getByRole('button', { name: 'Solo activos' }));

    await waitFor(() =>
      expect(consultas).toEqual([
        { Pagina: '2', Tamano: '20' },
        // Una sola consulta por la palabra, no una por letra, y desde la primera página.
        { Pagina: '1', Tamano: '20', Buscar: 'grau' },
        { Pagina: '1', Tamano: '20', Buscar: 'grau', SoloActivos: 'true' },
      ]),
    );
    expect(router.state.location.search).toBe('?buscar=grau&activos=1');
    expect(screen.getByRole('button', { name: 'Solo activos' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
  });

  it('Filtrar_los_activos_vuelve_a_la_primera_pagina', async () => {
    duenio();
    enElServidor([crearLocal()], 45);
    const router = renderizarApp(`${RUTA}?pagina=3`);

    await userEvent.click(await screen.findByRole('button', { name: 'Solo activos' }));

    await waitFor(() => expect(router.state.location.search).toBe('?activos=1'));
  });

  it('La_url_recupera_la_busqueda', async () => {
    duenio();
    const consultas = enElServidor([crearLocal()]);
    renderizarApp(`${RUTA}?buscar=grau&activos=1`);

    expect(await screen.findByLabelText('Buscar por nombre o dirección')).toHaveValue('grau');
    await screen.findByRole('list', { name: 'Locales' });
    expect(consultas).toEqual([{ Pagina: '1', Tamano: '20', Buscar: 'grau', SoloActivos: 'true' }]);
  });

  it('Cambia_de_pagina', async () => {
    duenio();
    const consultas = enElServidor([crearLocal()], 45);
    const router = renderizarApp(RUTA);

    expect(await screen.findByText('Página 1 de 3')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Siguiente' }));

    expect(await screen.findByText('Página 2 de 3')).toBeInTheDocument();
    expect(router.state.location.search).toBe('?pagina=2');
    await waitFor(() => expect(consultas.at(-1)).toEqual({ Pagina: '2', Tamano: '20' }));
  });

  it.each([
    ['', 'Aún no hay locales. Crea el primero con "Nuevo local".'],
    ['?buscar=xyz', 'Ningún local coincide con "xyz".'],
    ['?activos=1', 'No hay locales activos.'],
  ])('Vacio_y_sin_resultados %s', async (consulta, mensaje) => {
    duenio();
    enElServidor([]);
    renderizarApp(RUTA + consulta);

    expect(await screen.findByText(mensaje)).toBeInTheDocument();
  });

  it('Error_muestra_reintentar', async () => {
    duenio();
    servidor.use(http.get(urlLocales, () => HttpResponse.error()));
    renderizarApp(RUTA);

    const aviso = await screen.findByRole('alert');
    expect(aviso).toHaveTextContent('No hay conexión con el servidor');
    enElServidor([crearLocal()]);
    await userEvent.click(within(aviso).getByRole('button', { name: 'Reintentar' }));

    expect(await screen.findByRole('link', { name: /Barranco/ })).toBeInTheDocument();
  });

  it.each([RUTA, `${RUTA}/nuevo`, `${RUTA}/${crearLocal().id}`])(
    'Sin_locales_gestionar_no_entra %s',
    async (ruta) => {
      iniciarSesion(crearAuth({ permisos: permisosDeRol.administradorLocal }));
      renderizarApp(ruta);

      expect(
        await screen.findByRole('heading', { name: 'No tienes permiso para ver esta sección' }),
      ).toBeInTheDocument();
    },
  );

  it('Se_entra_desde_Administracion', async () => {
    duenio();
    enElServidor([crearLocal()]);
    const router = renderizarApp('/administracion');

    await userEvent.click(await screen.findByRole('link', { name: /Locales/ }));

    await waitFor(() => expect(router.state.location.pathname).toBe(RUTA));
  });
});
