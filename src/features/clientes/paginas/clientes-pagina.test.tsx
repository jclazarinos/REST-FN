import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import type { ClienteDto } from '@/api/generado/modelos';
import { iniciarSesion } from '@/features/auth';
import { crearAuth, permisosDeRol } from '@/test/datos';
import { renderizarApp } from '@/test/renderizar';
import { servidor } from '@/test/servidor';
import { cliente, entrarCajero, urlClientes } from '../datos-de-prueba';

/** Responde el listado y anota los parámetros de cada consulta. */
function enElServidor(items: ClienteDto[], total = items.length) {
  const consultas: Record<string, string>[] = [];
  servidor.use(
    http.get(urlClientes, ({ request }) => {
      consultas.push(Object.fromEntries(new URL(request.url).searchParams));
      return HttpResponse.json({ items, pagina: 1, tamano: 20, total });
    }),
  );
  return consultas;
}

const filas = async () =>
  within(await screen.findByRole('list', { name: 'Clientes' })).getAllByRole('listitem');
const buscador = () => screen.getByLabelText('Buscar por nombre, documento o teléfono');

describe('PA-44 Clientes', () => {
  it('Lista_los_clientes_con_sus_datos', async () => {
    entrarCajero();
    enElServidor([
      cliente({ email: 'rosa@correo.pe', aceptaPromociones: true }),
      cliente({
        id: 'cli-2',
        nombres: 'Luis Rojas',
        tipo: 'Colaborador',
        tipoDoc: null,
        numDoc: null,
        telefono: null,
      }),
      cliente({
        id: 'cli-3',
        nombres: 'Cliente anonimizado',
        tipoDoc: null,
        numDoc: null,
        telefono: null,
        anonimizado: true,
      }),
    ]);
    renderizarApp('/clientes');

    const [rosa, luis, anonimo] = await filas();
    expect(rosa).toHaveTextContent(
      /^Rosa Quispe DNI 12345678 · 987654321 · rosa@correo\.pe Acepta promociones$/,
    );
    expect(within(rosa!).getByRole('link')).toHaveAttribute('href', '/clientes/cli-1');
    expect(luis).toHaveTextContent(/^Luis Rojas Sin documento ni contacto Colaborador$/);
    expect(anonimo).toHaveTextContent(/^Cliente anonimizado Sin datos personales Anonimizado$/);
    expect(screen.getByRole('link', { name: 'Nuevo cliente' })).toHaveAttribute(
      'href',
      '/clientes/nuevo',
    );
  });

  it('Los_filtros_van_en_la_url_pero_el_texto_buscado_no', async () => {
    entrarCajero();
    const consultas = enElServidor([cliente()], 45);
    const router = renderizarApp('/clientes?pagina=2');
    await filas();
    expect(consultas).toEqual([{ Pagina: '2', Tamano: '20' }]);

    await userEvent.type(buscador(), '12345678');
    await waitFor(() =>
      expect(consultas.at(-1)).toEqual({ Pagina: '1', Tamano: '20', Buscar: '12345678' }),
    );
    expect(router.state.location.search).toBe('');

    await userEvent.click(screen.getByRole('button', { name: 'Siguiente' }));
    await waitFor(() =>
      expect(consultas.at(-1)).toEqual({ Pagina: '2', Tamano: '20', Buscar: '12345678' }),
    );
    expect(router.state.location.search).toBe('');

    await userEvent.click(screen.getByRole('button', { name: 'Colaboradores' }));
    await userEvent.click(screen.getByRole('switch', { name: 'Incluir anonimizados' }));
    await waitFor(() =>
      expect(consultas.at(-1)).toEqual({
        Pagina: '1',
        Tamano: '20',
        Buscar: '12345678',
        Tipo: 'Colaborador',
        IncluirAnonimizados: 'true',
      }),
    );
    expect(router.state.location.search).toBe('?tipo=colaboradores&anonimizados=si');

    await userEvent.click(screen.getByRole('button', { name: 'Clientes' }));
    await userEvent.click(screen.getByRole('switch', { name: 'Incluir anonimizados' }));
    await waitFor(() =>
      expect(consultas.at(-1)).toEqual({
        Pagina: '1',
        Tamano: '20',
        Buscar: '12345678',
        Tipo: 'Cliente',
      }),
    );
  });

  it('Pagina_en_el_servidor', async () => {
    entrarCajero();
    const consultas = enElServidor([cliente()], 45);
    const router = renderizarApp('/clientes');
    await filas();
    await userEvent.click(screen.getByRole('button', { name: 'Siguiente' }));
    await waitFor(() => expect(consultas.at(-1)).toEqual({ Pagina: '2', Tamano: '20' }));
    expect(router.state.location.search).toBe('?pagina=2');
    expect(screen.getByText('Página 2 de 3')).toBeInTheDocument();
  });

  it('Vacio_y_sin_resultados', async () => {
    entrarCajero();
    enElServidor([]);
    renderizarApp('/clientes');
    expect(await screen.findByText(/Aún no hay clientes/)).toBeInTheDocument();
    await userEvent.type(buscador(), 'nadie');
    expect(await screen.findByText('Ningún cliente coincide con esa búsqueda.')).toBeVisible();
  });

  it('Error_muestra_reintentar', async () => {
    entrarCajero();
    servidor.use(http.get(urlClientes, () => HttpResponse.json({ status: 500 }, { status: 500 })));
    renderizarApp('/clientes');
    const reintentar = await screen.findByRole('button', { name: 'Reintentar' });
    enElServidor([cliente()]);
    await userEvent.click(reintentar);
    expect(await filas()).toHaveLength(1);
  });

  it('Al_volver_a_entrar_se_pide_de_nuevo', async () => {
    entrarCajero();
    const consultas = enElServidor([cliente()]);
    servidor.use(http.get(`${urlClientes}/cli-1`, () => HttpResponse.json(cliente())));
    renderizarApp('/clientes');
    await userEvent.click(within((await filas())[0]!).getByRole('link'));
    await screen.findByRole('heading', { name: 'Rosa Quispe' });
    await userEvent.click(screen.getByRole('link', { name: 'Volver a los clientes' }));
    await waitFor(() => expect(consultas).toHaveLength(2));
  });

  it('Sin_clientes_gestionar_no_entra', async () => {
    iniciarSesion(crearAuth({ permisos: permisosDeRol.mesero }));
    const consultas = enElServidor([cliente()]);
    const router = renderizarApp('/clientes');
    expect(await screen.findByText(/no tienes permiso/i)).toBeInTheDocument();
    for (const ruta of ['/clientes/nuevo', '/clientes/cli-1']) {
      await router.navigate(ruta);
      expect(await screen.findByText(/no tienes permiso/i)).toBeInTheDocument();
    }
    expect(consultas).toHaveLength(0);
  });
});
