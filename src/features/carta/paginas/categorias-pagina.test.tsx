import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import type { CategoriaDto } from '@/api/generado/modelos';
import { renderizarApp } from '@/test/renderizar';
import { servidor } from '@/test/servidor';
import {
  crearCategoria,
  duenio,
  entradas,
  problema,
  temporada,
  urlCategorias,
} from '../datos-de-prueba';

type Envio = { metodo: string; id: string | undefined; cuerpo: unknown };

/** Las categorías viven en el "servidor"; crear, editar y borrar las cambian, o responden `rechazo`. */
async function abrir(iniciales: CategoriaDto[], rechazo?: () => Response) {
  duenio();
  let items = iniciales;
  const envios: Envio[] = [];
  servidor.use(
    http.get(urlCategorias, () =>
      HttpResponse.json({ items, pagina: 1, tamano: 100, total: items.length }),
    ),
    http.post(urlCategorias, async ({ request }) => {
      const cuerpo = (await request.json()) as Partial<CategoriaDto>;
      envios.push({ metodo: 'POST', id: undefined, cuerpo });
      if (rechazo) return rechazo();
      const nueva = crearCategoria({ id: 'cat-nueva', ...cuerpo });
      items = [...items, nueva];
      return HttpResponse.json(nueva, { status: 201 });
    }),
    http.put(`${urlCategorias}/:id`, async ({ params, request }) => {
      const cuerpo = (await request.json()) as Partial<CategoriaDto>;
      envios.push({ metodo: 'PUT', id: String(params.id), cuerpo });
      if (rechazo) return rechazo();
      items = items.map((c) => (c.id === params.id ? { ...c, ...cuerpo } : c));
      return HttpResponse.json(items.find((c) => c.id === params.id));
    }),
    http.delete(`${urlCategorias}/:id`, ({ params }) => {
      envios.push({ metodo: 'DELETE', id: String(params.id), cuerpo: null });
      if (rechazo) return rechazo();
      items = items.filter((c) => c.id !== params.id);
      return new HttpResponse(null, { status: 204 });
    }),
  );
  renderizarApp('/carta/categorias');
  await waitFor(() =>
    expect(screen.getByRole('button', { name: 'Nueva categoría' })).toBeEnabled(),
  );
  return envios;
}

const tocar = (nombre: string) => userEvent.click(screen.getByRole('button', { name: nombre }));
const campo = (etiqueta: string) => screen.getByLabelText(etiqueta);

async function escribir(etiqueta: string, texto: string) {
  await userEvent.clear(campo(etiqueta));
  await userEvent.type(campo(etiqueta), texto);
}

/** Dos toques en el acto, antes de que el botón alcance a desactivarse. */
function dobleToque(nombre: string) {
  const elBoton = screen.getByRole('button', { name: nombre });
  fireEvent.click(elBoton);
  fireEvent.click(elBoton);
}

describe('PA-31 Categorías', () => {
  it('Lista_en_el_orden_de_la_carta', async () => {
    await abrir([entradas, crearCategoria(), temporada]);

    const filas = within(screen.getByRole('list', { name: 'Categorías' })).getAllByRole('listitem');
    expect(filas.map((f) => f.textContent)).toEqual([
      expect.stringContaining('Entradas'),
      expect.stringMatching(/Posición 2.*Fondos.*Platos principales/),
      expect.stringMatching(/Temporada.*Inactiva/),
    ]);
    expect(filas[0]).not.toHaveTextContent('Inactiva');
  });

  it('Sin_categorias_lo_dice', async () => {
    await abrir([]);
    expect(screen.getByText(/Aún no hay categorías/)).toBeInTheDocument();
    await tocar('Nueva categoría');
    expect(campo('Posición')).toHaveValue('0');
  });

  it('Error_muestra_reintentar', async () => {
    duenio();
    servidor.use(http.get(urlCategorias, () => HttpResponse.error()));
    renderizarApp('/carta/categorias');

    const aviso = await screen.findByRole('alert');
    expect(screen.getByRole('button', { name: 'Nueva categoría' })).toBeDisabled();
    servidor.use(
      http.get(urlCategorias, () =>
        HttpResponse.json({ items: [entradas], pagina: 1, tamano: 100, total: 1 }),
      ),
    );
    await userEvent.click(within(aviso).getByRole('button', { name: 'Reintentar' }));

    expect(await screen.findByText('Entradas')).toBeInTheDocument();
  });

  it('Crear_envia_los_datos', async () => {
    const envios = await abrir([entradas, crearCategoria()]);
    await tocar('Nueva categoría');
    expect(campo('Posición')).toHaveValue('3'); // al final de la carta
    expect(screen.queryByRole('switch')).not.toBeInTheDocument();
    await escribir('Nombre', ' Postres ');
    await tocar('Crear categoría');

    expect(await screen.findByText('Categoría creada.')).toBeInTheDocument();
    expect(envios).toEqual([
      { metodo: 'POST', id: undefined, cuerpo: { nombre: 'Postres', descripcion: null, orden: 3 } },
    ]);
    expect(await screen.findByText('Postres')).toBeInTheDocument();
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
  });

  it('Editar_envia_los_datos', async () => {
    const envios = await abrir([entradas, crearCategoria()]);
    await tocar('Editar Fondos');
    expect(campo('Nombre')).toHaveValue('Fondos');
    expect(campo('Descripción (opcional)')).toHaveValue('Platos principales');
    await escribir('Posición', '0');
    await tocar('Guardar');

    expect(await screen.findByText('Categoría guardada.')).toBeInTheDocument();
    expect(envios).toEqual([
      {
        metodo: 'PUT',
        id: 'cat-fondos',
        cuerpo: { nombre: 'Fondos', descripcion: 'Platos principales', orden: 0, activa: true },
      },
    ]);
  });

  it.each(['', '1.5', '-1', '1001'])(
    'Datos_invalidos_no_se_envian posición "%s"',
    async (orden) => {
      const envios = await abrir([entradas]);
      await tocar('Nueva categoría');
      await userEvent.clear(campo('Posición'));
      if (orden) await userEvent.type(campo('Posición'), orden);
      await tocar('Crear categoría');

      expect(await screen.findByText('Escribe el nombre de la categoría.')).toBeInTheDocument();
      expect(screen.getByText('Escribe un número entero de 0 a 1000.')).toBeInTheDocument();
      expect(envios).toHaveLength(0);
    },
  );

  it('Desactivar_avisa_que_salen_sus_productos', async () => {
    const envios = await abrir([crearCategoria()]);
    await tocar('Editar Fondos');
    await userEvent.click(screen.getByRole('switch', { name: 'Activa' }));
    await tocar('Guardar');

    expect(await screen.findByRole('heading', { name: '¿Desactivar Fondos?' })).toBeInTheDocument();
    expect(screen.getByRole('alertdialog')).toHaveTextContent(
      'Todos sus productos salen de la carta de todos los locales',
    );
    await tocar('Volver');
    expect(envios).toHaveLength(0);
    expect(screen.getByRole('switch', { name: 'Activa' })).not.toBeChecked(); // lo elegido sigue ahí

    await tocar('Guardar');
    await userEvent.click(await screen.findByRole('button', { name: 'Desactivar categoría' }));
    expect(await screen.findByText('Categoría guardada.')).toBeInTheDocument();
    expect(envios).toEqual([
      expect.objectContaining({ cuerpo: expect.objectContaining({ activa: false }) as unknown }),
    ]);
  });

  it('Borrar_pide_confirmacion', async () => {
    const envios = await abrir([entradas, crearCategoria()]);
    await tocar('Borrar Fondos');
    expect(
      await screen.findByRole('alertdialog', { name: '¿Borrar la categoría Fondos?' }),
    ).toBeInTheDocument();
    await tocar('No borrar');
    expect(envios).toHaveLength(0);

    await tocar('Borrar Fondos');
    await userEvent.click(await screen.findByRole('button', { name: 'Borrar categoría' }));
    expect(await screen.findByText('Categoría Fondos borrada.')).toBeInTheDocument();
    expect(envios).toEqual([{ metodo: 'DELETE', id: 'cat-fondos', cuerpo: null }]);
    await waitFor(() =>
      expect(screen.queryByRole('button', { name: 'Borrar Fondos' })).not.toBeInTheDocument(),
    );
  });

  it('Borrar_con_productos_muestra_el_motivo', async () => {
    const motivo = "No se puede borrar 'Fondos' porque tiene 4 productos.";
    await abrir([crearCategoria()], () => problema(409, { detail: motivo }));
    await tocar('Borrar Fondos');
    await userEvent.click(await screen.findByRole('button', { name: 'Borrar categoría' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(motivo);
  });

  it('Error_409_nombre_repetido', async () => {
    const motivo = "Ya existe una categoría llamada 'Entradas'.";
    await abrir([entradas], () => problema(409, { detail: motivo }));
    await tocar('Nueva categoría');
    await escribir('Nombre', 'Entradas');
    await tocar('Crear categoría');

    expect(await screen.findByRole('alert')).toHaveTextContent(motivo);
    expect(campo('Nombre')).toHaveValue('Entradas');
    expect(screen.getByRole('button', { name: 'Crear categoría' })).toBeEnabled();
  });

  it('Error_400_marca_el_campo', async () => {
    await abrir([entradas], () =>
      problema(400, { errors: { Nombre: ['El nombre no es válido.'] } }),
    );
    await tocar('Nueva categoría');
    await escribir('Nombre', 'Postres');
    await tocar('Crear categoría');

    expect(await screen.findByText('El nombre no es válido.')).toBeInTheDocument();
    expect(campo('Nombre')).toHaveAttribute('aria-invalid', 'true');
  });

  it('Doble_toque_crea_una_sola', async () => {
    const envios = await abrir([entradas]);
    await tocar('Nueva categoría');
    await escribir('Nombre', 'Postres');
    dobleToque('Crear categoría');

    expect(await screen.findByText('Categoría creada.')).toBeInTheDocument();
    expect(envios).toHaveLength(1);
  });
});
