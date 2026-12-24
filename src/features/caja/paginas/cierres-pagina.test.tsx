import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import type { TurnoResumenDto } from '@/api/generado/modelos';
import { config } from '@/compartido/config';
import { iniciarSesion } from '@/features/auth';
import { crearAuth, permisosDeRol } from '@/test/datos';
import { renderizarApp } from '@/test/renderizar';
import { servidor } from '@/test/servidor';
import { turno } from '../datos-de-prueba';

const url = `${config.apiUrl}/api/caja/turnos`;
const ANA = '0193c0de-0000-7000-8000-0000000000aa';
const cerrado = (cambios: Partial<TurnoResumenDto> = {}) =>
  turno({
    abierto: false,
    cerradoEn: '2026-12-20T02:00:00Z',
    montoDeclarado: 315.5,
    diferencia: -5,
    ...cambios,
  });

function conSesion(permisos: string[] = permisosDeRol.administradorLocal) {
  iniciarSesion(crearAuth({ permisos }));
}

/** Responde los turnos y los cajeros, y anota los parámetros de cada consulta de turnos. */
function enElServidor(items: TurnoResumenDto[], total = items.length) {
  const consultas: Record<string, string>[] = [];
  servidor.use(
    http.get(url, ({ request }) => {
      consultas.push(Object.fromEntries(new URL(request.url).searchParams));
      return HttpResponse.json({ items, pagina: 1, tamano: 20, total });
    }),
    http.get(`${url}/cajeros`, () => HttpResponse.json([{ id: ANA, nombre: 'Ana Torres' }])),
  );
  return consultas;
}

const filas = async () =>
  within(await screen.findByRole('list', { name: 'Turnos de caja' })).getAllByRole('listitem');

describe('PA-38 Cierres del local', () => {
  it('Lista_los_turnos_con_su_diferencia', async () => {
    conSesion();
    enElServidor([
      cerrado(),
      cerrado({ id: 'turno-2', cajero: 'Luis Rojas', montoDeclarado: 320.5, diferencia: 0 }),
      turno({ id: 'turno-3', cajero: 'Eva Ríos' }),
    ]);
    renderizarApp('/caja/cierres');

    const [ana, luis, eva] = await filas();
    expect(ana).toHaveTextContent('Ana Torres 19/12/2026 08:00 a 19/12/2026 21:00');
    expect(ana).toHaveTextContent('Faltante S/ 5.00');
    expect(ana).toHaveTextContent(
      'Cobrado S/ 350.50 Efectivo esperado S/ 320.50 Efectivo contado S/ 315.50',
    );
    expect(within(ana!).getByRole('link')).toHaveAttribute('href', '/caja/cierres/turno-1');
    expect(luis).toHaveTextContent('Cuadra');
    expect(eva).toHaveTextContent('Abierto');
    expect(eva).toHaveTextContent('Efectivo contado Sin contar');
  });

  it('Los_filtros_van_en_la_url_y_en_la_consulta', async () => {
    conSesion();
    const consultas = enElServidor([cerrado()], 45);
    const router = renderizarApp('/caja/cierres?pagina=2');
    await filas();
    expect(consultas[0]).toEqual({ Pagina: '2', Tamano: '20' });
    expect(screen.getByText('Página 2 de 3')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Día'), { target: { value: '2026-12-19' } });
    await screen.findByRole('option', { name: 'Ana Torres' });
    await userEvent.selectOptions(screen.getByLabelText('Cajero'), 'Ana Torres');
    await userEvent.click(screen.getByRole('button', { name: 'Cerrados' }));

    await waitFor(() =>
      expect(consultas.at(-1)).toEqual({
        Pagina: '1',
        Tamano: '20',
        Fecha: '2026-12-19',
        CajeroId: ANA,
        Abiertos: 'false',
      }),
    );
    expect(router.state.location.search).toBe(`?fecha=2026-12-19&cajero=${ANA}&estado=cerrados`);
    expect(screen.getByRole('button', { name: 'Cerrados' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );

    await userEvent.click(screen.getByRole('button', { name: 'Abiertos' }));
    await waitFor(() => expect(consultas.at(-1)).toMatchObject({ Abiertos: 'true' }));
    await userEvent.click(screen.getByRole('button', { name: 'Siguiente' }));
    await waitFor(() =>
      expect(consultas.at(-1)).toMatchObject({ Pagina: '2', Fecha: '2026-12-19' }),
    );
  });

  it('Una_url_mal_escrita_no_filtra', async () => {
    conSesion();
    const consultas = enElServidor([cerrado()]);
    renderizarApp('/caja/cierres?fecha=ayer&estado=otro');
    await filas();
    expect(consultas).toEqual([{ Pagina: '1', Tamano: '20' }]);
  });

  it('Vacio_y_sin_resultados', async () => {
    conSesion();
    enElServidor([]);
    renderizarApp('/caja/cierres');
    expect(await screen.findByText('Aún no se ha abierto caja en este local.')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Abiertos' }));
    expect(await screen.findByText('Ningún turno coincide con esos filtros.')).toBeInTheDocument();
  });

  it('Error_muestra_reintentar', async () => {
    conSesion();
    servidor.use(http.get(url, () => HttpResponse.json({ status: 500 }, { status: 500 })));
    renderizarApp('/caja/cierres');
    const reintentar = await screen.findByRole('button', { name: 'Reintentar' });

    enElServidor([cerrado()]);
    await userEvent.click(reintentar);
    expect(await filas()).toHaveLength(1);
  });

  it('Al_volver_a_entrar_se_pide_de_nuevo', async () => {
    conSesion();
    const consultas = enElServidor([turno()]);
    servidor.use(http.get(`${url}/turno-1`, () => HttpResponse.json(turno())));
    renderizarApp('/caja/cierres');
    await userEvent.click(within((await filas())[0]!).getByRole('link'));
    await screen.findByRole('heading', { name: 'Turno de Ana Torres' });

    await userEvent.click(screen.getByRole('link', { name: 'Ver los cierres' }));
    await waitFor(() => expect(consultas).toHaveLength(2)); // mientras tanto pudo cerrarse
  });

  it('Solo_ver_cierres_llega_desde_caja', async () => {
    conSesion(['caja.ver_cierres']);
    enElServidor([cerrado()]);
    const router = renderizarApp('/caja');
    await filas();
    expect(router.state.location.pathname).toBe('/caja/cierres');
    expect(screen.queryByRole('link', { name: 'Volver a Caja' })).not.toBeInTheDocument();
  });

  it('Quien_opera_caja_sigue_en_su_turno_con_acceso_a_los_cierres', async () => {
    conSesion();
    enElServidor([cerrado()]);
    servidor.use(http.get(`${url}/actual`, () => HttpResponse.json(turno())));
    renderizarApp('/caja');
    await screen.findByRole('heading', { name: 'Turno abierto' });

    await userEvent.click(screen.getByRole('link', { name: 'Cierres del local' }));
    await filas();
    expect(screen.getByRole('link', { name: 'Volver a Caja' })).toHaveAttribute('href', '/caja');
  });

  it('Quien_abre_caja_sin_cobrar_tambien_ve_su_turno', async () => {
    conSesion(['caja.operar', 'caja.ver_cierres']);
    servidor.use(http.get(`${url}/actual`, () => HttpResponse.json(turno())));
    const router = renderizarApp('/caja');
    await screen.findByRole('heading', { name: 'Turno abierto' });
    expect(router.state.location.pathname).toBe('/caja');
  });

  it('Sin_caja_ver_cierres_no_entra', async () => {
    conSesion(permisosDeRol.cajero);
    const consultas = enElServidor([cerrado()]);
    servidor.use(http.get(`${url}/actual`, () => HttpResponse.json(turno())));
    const router = renderizarApp('/caja/cierres');
    expect(await screen.findByText(/no tienes permiso/i)).toBeInTheDocument();
    expect(consultas).toHaveLength(0);

    await router.navigate('/caja');
    await screen.findByRole('heading', { name: 'Turno abierto' });
    expect(screen.queryByRole('link', { name: 'Cierres del local' })).not.toBeInTheDocument();
  });
});
