import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import type { InsumoDto } from '@/api/generado/modelos';
import { renderizarApp } from '@/test/renderizar';
import { servidor } from '@/test/servidor';
import {
  conPermisos,
  encargado,
  gaseosa,
  insumo,
  pagina,
  papa,
  problema,
  urlInsumos,
  urlInventario,
} from '../datos-de-prueba';

const duenio = () => conPermisos('insumos.gestionar', 'inventario.operar');

/** Los insumos viven en el "servidor"; anota las consultas del listado (sin la que solo cuenta) y las escrituras. */
function enElServidor(inicial: InsumoDto[], rechazo?: () => Response) {
  const s = { items: inicial, consultas: [] as string[], envios: [] as unknown[] };
  const escribir = async (request: Request, aplicar: (cuerpo: object) => Response) => {
    const cuerpo = (await request.json()) as object;
    s.envios.push([request.method, new URL(request.url).pathname, cuerpo]);
    return rechazo?.() ?? aplicar(cuerpo);
  };
  const cambiar = (id: unknown) => (cuerpo: object) => {
    s.items = s.items.map((i) => (i.id === id ? { ...i, ...cuerpo } : i));
    return HttpResponse.json(s.items.find((i) => i.id === id));
  };
  servidor.use(
    http.get(urlInsumos, ({ request }) => {
      const q = new URL(request.url).searchParams;
      const soloCuenta = q.get('Tamano') === '1';
      if (!soloCuenta) s.consultas.push(q.toString());
      return pagina(s.items.filter((i) => !q.has('SoloBajoMinimo') || i.bajoMinimo));
    }),
    http.post(urlInsumos, ({ request }) =>
      escribir(request, (c) => {
        s.items = [...s.items, insumo({ id: 'nuevo', ...c })];
        return HttpResponse.json(s.items.at(-1), { status: 201 });
      }),
    ),
    http.put(`${urlInsumos}/:id`, ({ request, params }) => escribir(request, cambiar(params.id))),
    http.put(`${urlInsumos}/:id/local`, ({ request, params }) =>
      escribir(request, cambiar(params.id)),
    ),
    http.post(`${urlInventario}/mermas`, ({ request }) =>
      escribir(request, () => {
        s.items = s.items.map((i) => ({ ...i, stock: i.stock - 100 }));
        return HttpResponse.json([]);
      }),
    ),
  );
  return s;
}

const tocar = (nombre: string) => userEvent.click(screen.getByRole('button', { name: nombre }));
async function elegir(deQuien: string, accion: string) {
  await userEvent.click(await screen.findByRole('button', { name: `Acciones de ${deQuien}` }));
  await userEvent.click(await screen.findByRole('menuitem', { name: accion }));
}
async function escribir(etiqueta: string, texto: string) {
  await userEvent.clear(screen.getByLabelText(etiqueta));
  await userEvent.type(screen.getByLabelText(etiqueta), texto);
}
const filas = async () =>
  within(await screen.findByRole('list', { name: 'Insumos' })).getAllByRole('listitem');

describe('PA-55 Inventario', () => {
  it('Lista_el_stock_y_marca_lo_que_falta', async () => {
    encargado();
    enElServidor([insumo(), papa, gaseosa]);
    renderizarApp('/inventario');

    const [carne, laPapa, laGaseosa] = await filas();
    expect(carne).toHaveTextContent(/Carne.*Mínimo 1,000 g · S\/\s32\.00 por kg.*5,000 g/);
    expect(carne).not.toHaveTextContent('Bajo el mínimo');
    expect(laPapa).toHaveTextContent(/Sin costo.*800 g.*Bajo el mínimo/);
    expect(laGaseosa).toHaveTextContent(/Sin mínimo.*-2 unid\..*Falta registrar una compra/);
    expect(await screen.findByRole('button', { name: 'Bajo el mínimo (2)' })).toBeInTheDocument();
  });

  it('Filtra_en_la_URL', async () => {
    encargado();
    const s = enElServidor([insumo(), papa]);
    const router = renderizarApp('/inventario');
    await filas();
    await userEvent.click(await screen.findByRole('button', { name: 'Bajo el mínimo (1)' }));
    await waitFor(async () => expect(await filas()).toHaveLength(1));
    await userEvent.click(screen.getByRole('switch', { name: 'Incluir inactivos' }));
    await userEvent.type(screen.getByLabelText('Buscar por nombre'), 'papa');

    await waitFor(() =>
      expect(router.state.location.search).toBe('?ver=faltan&inactivos=si&buscar=papa'),
    );
    await waitFor(() =>
      expect(s.consultas.at(-1)).toBe('Pagina=1&Tamano=20&Buscar=papa&SoloBajoMinimo=true'),
    );
    expect(s.consultas[0]).toContain('SoloActivos=true');
  });

  it('Vacio_error_y_sin_permiso', async () => {
    encargado();
    servidor.use(http.get(urlInsumos, () => problema(500)));
    renderizarApp('/inventario');
    await screen.findByRole('alert');
    enElServidor([]);
    await tocar('Reintentar');
    expect(await screen.findByText(/Los crea quien gestiona los insumos/)).toBeInTheDocument();
  });

  it('Sin_permiso_no_entra', async () => {
    conPermisos('pedidos.crear');
    renderizarApp('/inventario');
    expect(
      await screen.findByRole('heading', { name: 'No tienes permiso para ver esta sección' }),
    ).toBeInTheDocument();
  });

  it('Cada_quien_ve_lo_que_puede_hacer', async () => {
    encargado();
    enElServidor([insumo()]);
    renderizarApp('/inventario');
    expect(await screen.findByRole('link', { name: 'Registrar compra' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Nuevo insumo' })).not.toBeInTheDocument();
    await userEvent.click(await screen.findByRole('button', { name: 'Acciones de Carne' }));
    expect(screen.getAllByRole('menuitem').map((m) => m.textContent)).toEqual([
      'Registrar merma',
      'Mínimo y costo',
      'Ver movimientos',
    ]);
  });

  it('Quien_solo_gestiona_no_mueve_el_stock', async () => {
    conPermisos('insumos.gestionar');
    enElServidor([insumo()]);
    renderizarApp('/inventario');
    await filas();
    expect(screen.queryByRole('link', { name: 'Registrar compra' })).not.toBeInTheDocument();
    await tocar('Acciones de Carne');
    expect(screen.getAllByRole('menuitem').map((m) => m.textContent)).toEqual(['Editar insumo']);
  });

  it('Crear_y_editar_insumo', async () => {
    duenio();
    const s = enElServidor([]);
    renderizarApp('/inventario');
    await userEvent.click(await screen.findByRole('button', { name: 'Nuevo insumo' }));
    await tocar('Crear insumo');
    expect(await screen.findByText('Escribe el nombre del insumo.')).toBeInTheDocument();
    await escribir('Nombre', ' Leche ');
    await userEvent.selectOptions(screen.getByLabelText('Se mide en'), 'Mililitros (ml)');
    fireEvent.click(screen.getByRole('button', { name: 'Crear insumo' }));
    fireEvent.click(screen.getByRole('button', { name: 'Crear insumo' }));
    expect(await screen.findByText('Insumo creado.')).toBeInTheDocument();

    await elegir('Leche', 'Editar insumo');
    await userEvent.click(screen.getByRole('switch', { name: 'Activo' }));
    await tocar('Guardar');
    expect(await screen.findByText('Insumo guardado.')).toBeInTheDocument();
    expect(s.envios).toEqual([
      ['POST', '/api/inventario/insumos', { nombre: 'Leche', unidad: 'Mililitro' }],
      [
        'PUT',
        '/api/inventario/insumos/nuevo',
        { nombre: 'Leche', unidad: 'Mililitro', activo: false, version: 3 },
      ],
    ]);
  });

  it('Nombre_repetido_409_se_muestra_en_el_dialogo', async () => {
    duenio();
    enElServidor([], () => problema(409, { detail: 'Ya existe un insumo con ese nombre.' }));
    renderizarApp('/inventario');
    await userEvent.click(await screen.findByRole('button', { name: 'Nuevo insumo' }));
    await escribir('Nombre', 'Papa');
    await tocar('Crear insumo');
    expect(await screen.findByText('Ya existe un insumo con ese nombre.')).toBeInTheDocument();
    expect(screen.getByLabelText('Nombre')).toHaveValue('Papa');
  });

  it('Editado_por_otra_persona_obliga_a_cargar_lo_actual', async () => {
    duenio();
    let rechazar = true;
    const s = enElServidor([insumo()], () => {
      if (!rechazar) return undefined as unknown as Response;
      s.items = [insumo({ nombre: 'Carne de res', version: 4 })];
      return problema(409, { detail: 'Otra persona modificó este insumo.' });
    });
    renderizarApp('/inventario');
    await elegir('Carne', 'Editar insumo');
    await escribir('Nombre', 'Lomo');
    await tocar('Guardar');

    const cargar = await screen.findByRole('button', { name: 'Cargar el insumo actual' });
    expect(screen.getByRole('button', { name: 'Guardar' })).toBeDisabled(); // no se pisa el cambio ajeno
    await userEvent.click(cargar);
    expect(screen.getByLabelText('Nombre')).toHaveValue('Carne de res');
    rechazar = false;
    await tocar('Guardar');
    await waitFor(() => expect(s.envios).toHaveLength(2));
    expect(s.envios[1]).toContainEqual(expect.objectContaining({ version: 4 }));
  });

  it('Cambiar_solo_el_minimo_no_envia_el_costo', async () => {
    encargado();
    const s = enElServidor([insumo({ costo: 0.035333 })]);
    renderizarApp('/inventario');
    await elegir('Carne', 'Mínimo y costo');
    expect(screen.getByLabelText('Costo por kg')).toHaveValue('35.33');
    await escribir('Stock mínimo (g)', '1500,5');
    await tocar('Guardar');
    expect(await screen.findByText('Carne: mínimo y costo guardados.')).toBeInTheDocument();

    await elegir('Carne', 'Mínimo y costo');
    await escribir('Costo por kg', '35.50');
    await tocar('Guardar');
    await waitFor(() => expect(s.envios).toHaveLength(2));
    const ruta = '/api/inventario/insumos/ins-carne/local';
    expect(s.envios).toEqual([
      ['PUT', ruta, { stockMinimo: 1500.5 }],
      ['PUT', ruta, { stockMinimo: 1500.5, costo: 0.0355 }],
    ]);
  });
});

describe('PA-58 Merma', () => {
  it('Registra_merma_con_motivo', async () => {
    encargado();
    const s = enElServidor([insumo()]);
    renderizarApp('/inventario');
    await elegir('Carne', 'Registrar merma');
    await tocar('Registrar merma');
    expect(await screen.findByText('Escribe qué pasó.')).toBeInTheDocument();
    expect(screen.getByText('Escribe la cantidad.')).toBeInTheDocument();
    await escribir('Cantidad perdida (g)', '0');
    expect(await screen.findByText('La cantidad debe ser mayor que cero.')).toBeInTheDocument();
    expect(s.envios).toHaveLength(0);

    await escribir('Cantidad perdida (g)', '100');
    await escribir('Motivo', 'Se malogró');
    await tocar('Registrar merma');
    expect(await screen.findByText('Merma registrada: 100 g de Carne.')).toBeInTheDocument();
    expect(await screen.findByText('4,900 g')).toBeInTheDocument();
    expect(s.envios).toEqual([
      [
        'POST',
        '/api/inventario/mermas',
        { insumoId: 'ins-carne', cantidad: 100, motivo: 'Se malogró' },
      ],
    ]);
  });

  it('Mas_que_el_stock_muestra_el_422', async () => {
    encargado();
    enElServidor([insumo()], () =>
      problema(422, { detail: 'La merma es mayor que el stock registrado.' }),
    );
    renderizarApp('/inventario');
    await elegir('Carne', 'Registrar merma');
    await escribir('Cantidad perdida (g)', '9000');
    await escribir('Motivo', 'Se malogró');
    await tocar('Registrar merma');
    expect(
      await screen.findByText('La merma es mayor que el stock registrado.'),
    ).toBeInTheDocument();
    expect(screen.getByLabelText('Motivo')).toHaveValue('Se malogró');
  });
});
