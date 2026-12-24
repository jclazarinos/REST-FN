import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import type { PromocionDto } from '@/api/generado/modelos';
import { iniciarSesion } from '@/features/auth';
import { crearAuth, localMiraflores, localPrincipal, permisosDeRol } from '@/test/datos';
import { renderizarApp } from '@/test/renderizar';
import { servidor } from '@/test/servidor';
import { duenio, promocion, urlPromociones } from '../datos-de-prueba';

/** Responde el listado y anota los parámetros de cada consulta. */
function enElServidor(items: PromocionDto[], total = items.length) {
  const consultas: Record<string, string>[] = [];
  servidor.use(
    http.get(urlPromociones, ({ request }) => {
      consultas.push(Object.fromEntries(new URL(request.url).searchParams));
      return HttpResponse.json({ items, pagina: 1, tamano: 20, total });
    }),
  );
  return consultas;
}

const filas = async () =>
  within(await screen.findByRole('list', { name: 'Promociones' })).getAllByRole('listitem');

describe('PA-42 Promociones', () => {
  it('Lista_las_promociones_con_su_situacion', async () => {
    duenio();
    const sede = (n: number) => ({ localId: `local-${n}`, nombre: `Local ${n}` });
    enElServidor([
      promocion({ vigenteHasta: '2026-12-31' }),
      promocion({
        id: 'promo-2',
        nombre: 'Colaboradores',
        tipoDescuento: 'MontoFijo',
        valor: 10,
        vigenteHasta: null,
        dirigidaA: 'Colaboradores',
        situacion: 'Inactiva',
        sedes: [1, 2, 3, 4].map(sede),
      }),
    ]);
    renderizarApp('/promociones');

    const [porcentaje, monto] = await filas();
    expect(porcentaje).toHaveTextContent(
      'Fin de año Del 01/12/2026 al 31/12/2026 · Para todos Local principal 20 % Vigente',
    );
    expect(within(porcentaje!).getByRole('link')).toHaveAttribute('href', '/promociones/promo-1');
    expect(monto).toHaveTextContent(
      'Colaboradores Desde el 01/12/2026, sin fecha de fin · Para colaboradores En 4 locales S/ 10.00 Inactiva',
    );
    expect(screen.getByRole('link', { name: 'Nueva promoción' })).toHaveAttribute(
      'href',
      '/promociones/nueva',
    );
  });

  it('Los_filtros_van_en_la_url_y_en_la_consulta', async () => {
    duenio();
    const consultas = enElServidor([promocion()], 45);
    const router = renderizarApp('/promociones?pagina=2');
    await filas();
    expect(consultas[0]).toEqual({ Pagina: '2', Tamano: '20' });

    await userEvent.type(screen.getByLabelText('Buscar por nombre'), 'fin');
    await waitFor(() => expect(consultas.at(-1)).toMatchObject({ Buscar: 'fin' }));
    await userEvent.selectOptions(screen.getByLabelText('Local'), 'Miraflores');
    await userEvent.click(screen.getByRole('button', { name: 'Vencidas' }));

    await waitFor(() =>
      expect(consultas.at(-1)).toEqual({
        Pagina: '1',
        Tamano: '20',
        Buscar: 'fin',
        LocalId: localMiraflores.id,
        Situacion: 'Vencida',
      }),
    );
    expect(router.state.location.search).toBe(
      `?buscar=fin&local=${localMiraflores.id}&situacion=vencidas`,
    );
    for (const [texto, situacion] of [
      ['Vigentes', 'Vigente'],
      ['Programadas', 'Programada'],
      ['Inactivas', 'Inactiva'],
    ] as const) {
      await userEvent.click(screen.getByRole('button', { name: texto }));
      await waitFor(() => expect(consultas.at(-1)).toMatchObject({ Situacion: situacion }));
    }
    await userEvent.click(screen.getByRole('button', { name: 'Siguiente' }));
    await waitFor(() => expect(consultas.at(-1)).toMatchObject({ Pagina: '2', Buscar: 'fin' }));
  });

  it('Una_url_mal_escrita_no_filtra', async () => {
    duenio();
    const consultas = enElServidor([promocion()]);
    renderizarApp('/promociones?local=otro&situacion=rara');
    await filas();
    expect(consultas).toEqual([{ Pagina: '1', Tamano: '20' }]);
  });

  it('Con_un_solo_local_no_se_filtra_por_local', async () => {
    duenio([localPrincipal]);
    enElServidor([promocion()]);
    renderizarApp('/promociones');
    await filas();
    expect(screen.queryByLabelText('Local')).not.toBeInTheDocument();
  });

  it('Vacio_y_sin_resultados', async () => {
    duenio();
    enElServidor([]);
    renderizarApp('/promociones');
    expect(await screen.findByText(/Aún no hay promociones/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Vigentes' }));
    expect(
      await screen.findByText('Ninguna promoción coincide con esos filtros.'),
    ).toBeInTheDocument();
  });

  it('Error_muestra_reintentar', async () => {
    duenio();
    servidor.use(
      http.get(urlPromociones, () => HttpResponse.json({ status: 500 }, { status: 500 })),
    );
    renderizarApp('/promociones');
    const reintentar = await screen.findByRole('button', { name: 'Reintentar' });
    enElServidor([promocion()]);
    await userEvent.click(reintentar);
    expect(await filas()).toHaveLength(1);
  });

  it('Al_volver_a_entrar_se_pide_de_nuevo', async () => {
    duenio();
    const consultas = enElServidor([promocion()]);
    servidor.use(http.get(`${urlPromociones}/promo-1`, () => HttpResponse.json(promocion())));
    renderizarApp('/promociones');
    await userEvent.click(within((await filas())[0]!).getByRole('link'));
    await screen.findByRole('heading', { name: 'Fin de año' });
    await userEvent.click(screen.getByRole('link', { name: 'Volver a las promociones' }));
    await waitFor(() => expect(consultas).toHaveLength(2));
  });

  it('Sin_promociones_gestionar_no_entra', async () => {
    iniciarSesion(crearAuth({ permisos: permisosDeRol.administradorLocal }));
    const consultas = enElServidor([promocion()]);
    const router = renderizarApp('/promociones');
    expect(await screen.findByText(/no tienes permiso/i)).toBeInTheDocument();
    for (const ruta of ['/promociones/nueva', '/promociones/promo-1']) {
      await router.navigate(ruta);
      expect(await screen.findByText(/no tienes permiso/i)).toBeInTheDocument();
    }
    expect(consultas).toHaveLength(0);
  });
});
