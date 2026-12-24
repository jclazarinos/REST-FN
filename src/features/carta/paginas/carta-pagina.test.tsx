import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import type { ProductoDto } from '@/api/generado/modelos';
import { iniciarSesion } from '@/features/auth';
import { crearAuth, localMiraflores, localPrincipal, permisosDeRol } from '@/test/datos';
import { renderizarApp } from '@/test/renderizar';
import { servidor } from '@/test/servidor';
import {
  conCategorias,
  crearProducto,
  duenio,
  problema,
  urlCategorias,
  urlProductos,
} from '../datos-de-prueba';

/** GET /api/productos responde siempre lo mismo y anota cada consulta. */
function enElServidor(items: ProductoDto[], total = items.length) {
  const consultas: Record<string, string>[] = [];
  conCategorias();
  servidor.use(
    http.get(urlProductos, ({ request }) => {
      const p = Object.fromEntries(new URL(request.url).searchParams);
      consultas.push(p);
      return HttpResponse.json({ items, pagina: Number(p.Pagina), tamano: 20, total });
    }),
  );
  return consultas;
}

const boton = (nombre: string) => screen.getByRole('button', { name: nombre });

describe('PA-28 Carta maestra', () => {
  it('Lista_los_productos_con_categoria_precio_y_sedes', async () => {
    duenio();
    enElServidor([
      crearProducto({ sedes: 2 }),
      crearProducto({ id: 'p2', nombre: 'Ceviche', precioBase: 28.5, sedes: 1 }),
      crearProducto({ id: 'p3', nombre: 'Tiradito', sedes: 0, activo: false }),
    ]);
    renderizarApp('/carta');

    const lista = await screen.findByRole('list', { name: 'Productos' });
    const enlaces = within(lista).getAllByRole('link');
    expect(enlaces).toHaveLength(3);
    expect(enlaces[0]).toHaveTextContent(/Lomo saltado Fondos\s+En 2 locales\s+S\/\s32\.00/);
    expect(enlaces[0]).toHaveAttribute('href', '/carta/productos/prod-lomo');
    expect(enlaces[1]).toHaveTextContent(/En 1 local\s+S\/\s28\.50/);
    expect(enlaces[2]).toHaveTextContent(/Inactivo\s+Sin publicar/);
    expect(enlaces[0]).not.toHaveTextContent('Inactivo');
    expect(screen.getByRole('link', { name: 'Categorías' })).toHaveAttribute(
      'href',
      '/carta/categorias',
    );
    expect(screen.getByRole('link', { name: 'Nuevo producto' })).toHaveAttribute(
      'href',
      '/carta/productos/nuevo',
    );
  });

  it('Buscar_y_filtrar_van_en_la_url_y_en_la_consulta', async () => {
    duenio();
    const consultas = enElServidor([crearProducto()], 45);
    const router = renderizarApp('/carta?pagina=2');
    await screen.findByRole('option', { name: 'Fondos' });

    await userEvent.type(screen.getByLabelText('Buscar por nombre'), 'lomo ');
    await waitFor(() => expect(router.state.location.search).toBe('?buscar=lomo'));
    await userEvent.selectOptions(screen.getByLabelText('Categoría'), 'Fondos');
    await userEvent.click(boton('Solo activos'));

    await waitFor(() =>
      expect(consultas.at(-1)).toEqual({
        Pagina: '1',
        Tamano: '20',
        Buscar: 'lomo',
        CategoriaId: 'cat-fondos',
        SoloActivos: 'true',
      }),
    );
    expect(router.state.location.search).toBe('?buscar=lomo&categoria=cat-fondos&activos=1');
    expect(boton('Solo activos')).toHaveAttribute('aria-pressed', 'true');
  });

  it('Dos_filtros_seguidos_no_se_pisan', async () => {
    duenio();
    enElServidor([crearProducto()]);
    const router = renderizarApp('/carta');
    await screen.findByRole('option', { name: 'Fondos' });

    // En el mismo act: el segundo toque llega con la URL ya cambiada y la pantalla sin volver a dibujar.
    act(() => {
      fireEvent.change(screen.getByLabelText('Categoría'), { target: { value: 'cat-fondos' } });
      fireEvent.click(boton('Solo activos'));
    });

    await waitFor(() =>
      expect(router.state.location.search).toBe('?categoria=cat-fondos&activos=1'),
    );
  });

  it('La_url_recupera_los_filtros_y_cambia_de_pagina', async () => {
    duenio();
    const consultas = enElServidor([crearProducto()], 45);
    const router = renderizarApp('/carta?buscar=lomo&categoria=cat-fondos');

    await screen.findByRole('option', { name: 'Fondos' });
    expect(screen.getByLabelText('Buscar por nombre')).toHaveValue('lomo');
    expect(screen.getByLabelText('Categoría')).toHaveValue('cat-fondos');
    expect(await screen.findByText('Página 1 de 3')).toBeInTheDocument();
    await userEvent.click(boton('Siguiente'));

    await waitFor(() => expect(consultas.at(-1)).toMatchObject({ Pagina: '2', Buscar: 'lomo' }));
    expect(router.state.location.search).toBe('?buscar=lomo&categoria=cat-fondos&pagina=2');
  });

  it.each([
    ['', 'Aún no hay productos. Crea el primero con "Nuevo producto".'],
    ['?buscar=xyz', 'Ningún producto coincide con los filtros.'],
    ['?categoria=cat-fondos', 'Ningún producto coincide con los filtros.'],
  ])('Vacio_y_sin_resultados %s', async (consulta, mensaje) => {
    duenio();
    enElServidor([]);
    renderizarApp(`/carta${consulta}`);

    expect(await screen.findByText(mensaje)).toBeInTheDocument();
  });

  it('Error_muestra_reintentar', async () => {
    duenio();
    conCategorias();
    servidor.use(http.get(urlProductos, () => HttpResponse.error()));
    renderizarApp('/carta');

    const aviso = await screen.findByRole('alert');
    enElServidor([crearProducto()]);
    await userEvent.click(within(aviso).getByRole('button', { name: 'Reintentar' }));

    expect(await screen.findByRole('link', { name: /Lomo saltado/ })).toBeInTheDocument();
  });

  it('Con_disponibilidad_enlaza_a_los_agotados_de_hoy', async () => {
    iniciarSesion(crearAuth({ permisos: ['carta.gestionar', 'carta.disponibilidad'] }));
    conCategorias();
    enElServidor([crearProducto()]);
    renderizarApp('/carta');

    expect(await screen.findByRole('link', { name: 'Agotados de hoy' })).toHaveAttribute(
      'href',
      '/carta/hoy',
    );
  });

  it('Sin_disponibilidad_no_enlaza_a_los_agotados', async () => {
    duenio();
    conCategorias();
    enElServidor([crearProducto()]);
    renderizarApp('/carta');

    await screen.findByRole('link', { name: 'Categorías' });
    expect(screen.queryByRole('link', { name: 'Agotados de hoy' })).not.toBeInTheDocument();
  });

  it.each(['/carta/categorias', '/carta/productos/nuevo', '/carta/productos/prod-lomo'])(
    'Sin_carta_gestionar_no_entra %s',
    async (ruta) => {
      iniciarSesion(crearAuth({ permisos: permisosDeRol.cocinero }));
      renderizarApp(ruta);

      expect(
        await screen.findByRole('heading', { name: 'No tienes permiso para ver esta sección' }),
      ).toBeInTheDocument();
    },
  );
});

describe('PA-32 Completar la carta de un local (CU-65)', () => {
  async function abrir(respuesta: () => Response) {
    duenio();
    const consultas = enElServidor([crearProducto()]);
    const envios: { local: unknown; cuerpo: unknown }[] = [];
    servidor.use(
      http.post(`${urlProductos}/locales/:localId/completar`, async ({ params, request }) => {
        envios.push({ local: params.localId, cuerpo: await request.json() });
        return respuesta();
      }),
    );
    renderizarApp('/carta');
    await screen.findByRole('list', { name: 'Productos' });
    await userEvent.click(boton('Completar un local'));
    const dialogo = await screen.findByRole('alertdialog');
    await within(dialogo).findByRole('option', { name: 'Solo Fondos' });
    return { dialogo, envios, consultas };
  }

  it('Completar_envia_local_y_categoria_y_dice_cuantos', async () => {
    const { dialogo, envios, consultas } = await abrir(() => HttpResponse.json({ publicados: 3 }));
    expect(within(dialogo).getByLabelText('Local')).toHaveValue(localPrincipal.id); // el de la sesión
    expect(within(dialogo).queryByRole('option', { name: /Temporada/ })).not.toBeInTheDocument();

    await userEvent.selectOptions(within(dialogo).getByLabelText('Local'), 'Miraflores');
    await userEvent.selectOptions(within(dialogo).getByLabelText('Qué publicar'), 'Solo Fondos');
    await userEvent.click(within(dialogo).getByRole('button', { name: 'Publicar lo que falta' }));

    expect(await screen.findByText('Se publicaron 3 productos en Miraflores.')).toBeInTheDocument();
    expect(envios).toEqual([{ local: localMiraflores.id, cuerpo: { categoriaId: 'cat-fondos' } }]);
    await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument());
    await waitFor(() => expect(consultas).toHaveLength(2)); // la lista se vuelve a pedir
  });

  it('Sin_faltantes_lo_dice', async () => {
    const { dialogo, envios } = await abrir(() => HttpResponse.json({ publicados: 0 }));
    await userEvent.click(within(dialogo).getByRole('button', { name: 'Publicar lo que falta' }));

    expect(
      await screen.findByText('A Local principal no le faltaba ningún producto.'),
    ).toBeInTheDocument();
    expect(envios).toEqual([{ local: localPrincipal.id, cuerpo: { categoriaId: null } }]);
  });

  it('Error_422_muestra_el_motivo', async () => {
    const { dialogo } = await abrir(() => problema(422, { detail: 'El local está inactivo.' }));
    await userEvent.click(within(dialogo).getByRole('button', { name: 'Publicar lo que falta' }));

    expect(await within(dialogo).findByRole('alert')).toHaveTextContent('El local está inactivo.');
    expect(within(dialogo).getByRole('button', { name: 'Publicar lo que falta' })).toBeEnabled();
  });

  it('Doble_toque_envia_una_vez', async () => {
    const { dialogo, envios } = await abrir(() => HttpResponse.json({ publicados: 1 }));
    const publicar = within(dialogo).getByRole('button', { name: 'Publicar lo que falta' });
    fireEvent.click(publicar);
    fireEvent.click(publicar);

    expect(
      await screen.findByText('Se publicó 1 producto en Local principal.'),
    ).toBeInTheDocument();
    expect(envios).toHaveLength(1);
  });
});

it('Sin_categorias_la_lista_funciona_igual', async () => {
  duenio();
  enElServidor([crearProducto()]);
  servidor.use(http.get(urlCategorias, () => HttpResponse.error()));
  renderizarApp('/carta');

  expect(await screen.findByRole('link', { name: /Lomo saltado/ })).toBeInTheDocument();
});
