import { onlineManager } from '@tanstack/react-query';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import { getGetApiCartaQueryKey } from '@/api/generado/endpoints/carta/carta';
import type { CategoriaDto, ProductoDetalleDto } from '@/api/generado/modelos';
import { iniciarSesion } from '@/features/auth';
import { crearAuth, localMiraflores, localPrincipal } from '@/test/datos';
import { crearQueryClientDePrueba, renderizarApp } from '@/test/renderizar';
import { servidor } from '@/test/servidor';
import {
  conCategorias,
  crearDetalle,
  crearProducto,
  duenio,
  entradas,
  problema,
  temporada,
  urlProductos,
} from '../datos-de-prueba';

const RUTA = '/carta/productos';

/** El producto vive en el "servidor", como en el backend: PUT de un local reemplaza la oferta; sin precio, usa el base. */
function enElServidor(inicial: ProductoDetalleDto, rechazo?: () => Response | undefined) {
  const s = {
    producto: inicial,
    cuerpos: [] as Record<string, unknown>[],
    ofertas: [] as { metodo: string; local: string; cuerpo: unknown }[],
  };
  async function guardar(request: Request) {
    const cuerpo = (await request.json()) as Record<string, unknown>;
    s.cuerpos.push(cuerpo);
    const no = rechazo?.();
    if (no) return no;
    s.producto = { ...s.producto, ...cuerpo, version: s.producto.version + 1 };
    return HttpResponse.json(s.producto);
  }
  const url = `${urlProductos}/${inicial.id}`;
  servidor.use(
    http.get(urlProductos, () =>
      HttpResponse.json({ items: [crearProducto()], pagina: 1, tamano: 20, total: 1 }),
    ),
    http.get(url, () => HttpResponse.json(s.producto)),
    http.post(urlProductos, ({ request }) => guardar(request)),
    http.put(url, ({ request }) => guardar(request)),
    http.put(`${url}/locales/:localId`, async ({ params, request }) => {
      const cuerpo = (await request.json()) as { precio?: number | null; visible: boolean };
      const localId = String(params.localId);
      s.ofertas.push({ metodo: 'PUT', local: localId, cuerpo });
      const no = rechazo?.();
      if (no) return no;
      const local = [localPrincipal, localMiraflores].find((l) => l.id === localId)!.nombre;
      const precio = cuerpo.precio ?? s.producto.precioBase;
      s.producto = {
        ...s.producto,
        sedes: [
          ...s.producto.sedes.filter((x) => x.localId !== localId),
          { localId, local, precio, visible: cuerpo.visible },
        ],
      };
      return HttpResponse.json(s.producto);
    }),
    http.delete(`${url}/locales/:localId`, ({ params }) => {
      s.ofertas.push({ metodo: 'DELETE', local: String(params.localId), cuerpo: null });
      if (rechazo) return rechazo();
      return new HttpResponse(null, { status: 204 });
    }),
  );
  return s;
}

const campo = (etiqueta: string) => screen.getByLabelText(etiqueta);
const interruptor = (nombre: string) => screen.getByRole('switch', { name: nombre });
const boton = (nombre: string) => screen.getByRole('button', { name: nombre });
const PRECIO_BASE = 'Precio base (con IGV)';
const PRECIO_LOCAL = 'Precio en este local (con IGV)';

async function escribir(etiqueta: string, texto: string) {
  await userEvent.clear(campo(etiqueta));
  await userEvent.type(campo(etiqueta), texto);
}

async function editar(
  producto = crearDetalle(),
  rechazo?: () => Response | undefined,
  categorias?: CategoriaDto[],
) {
  duenio();
  conCategorias(categorias);
  const s = enElServidor(producto, rechazo);
  const router = renderizarApp(`${RUTA}/${producto.id}`);
  await screen.findByRole('form', { name: 'Datos del producto' });
  return { s, router };
}

async function llenarNuevo() {
  duenio();
  conCategorias();
  const s = enElServidor(crearDetalle({ sedes: [] }));
  const router = renderizarApp(`${RUTA}/nuevo`);
  await userEvent.type(await screen.findByLabelText('Nombre'), ' Ceviche ');
  await userEvent.selectOptions(campo('Categoría'), 'Entradas');
  await userEvent.type(campo(PRECIO_BASE), '28,5');
  return { s, router };
}

/** Dos toques en el acto, antes de que el botón alcance a desactivarse. */
function dobleToque(nombre: string) {
  const elBoton = screen.getByRole('button', { name: nombre });
  fireEvent.click(elBoton);
  fireEvent.click(elBoton);
}

describe('PA-29 Crear producto', () => {
  it('Crear_envia_los_datos_y_abre_el_producto', async () => {
    const { s, router } = await llenarNuevo();
    expect(interruptor('Activo')).toBeChecked();
    await userEvent.click(interruptor('Pasa por cocina'));
    await userEvent.click(boton('Crear producto'));

    expect(
      await screen.findByText('Producto creado. Ahora publícalo en tus locales.'),
    ).toBeInTheDocument();
    expect(s.cuerpos).toEqual([
      {
        nombre: 'Ceviche',
        categoriaId: 'cat-entradas',
        descripcion: null,
        precioBase: 28.5,
        requiereCocina: false,
        activo: true,
      },
    ]);
    await waitFor(() => expect(router.state.location.pathname).toBe(`${RUTA}/prod-lomo`));
    expect(await screen.findByRole('heading', { name: 'Locales y precios' })).toBeInTheDocument();
  });

  it('Doble_toque_crea_un_solo_producto', async () => {
    const { s } = await llenarNuevo();
    dobleToque('Crear producto');

    expect(await screen.findByText(/^Producto creado/)).toBeInTheDocument();
    expect(s.cuerpos).toHaveLength(1);
  });

  it('Un_toque_mientras_se_abre_el_producto_no_crea_otro', async () => {
    const { s } = await llenarNuevo();
    // El segundo toque llega justo al recibir la respuesta: el formulario sigue a la vista mientras se navega.
    const crear = boton('Crear producto');
    const observador = new MutationObserver(() => {
      if (document.body.textContent.includes('Producto creado'))
        fireEvent.submit(crear.closest('form')!);
    });
    observador.observe(document.body, { childList: true, subtree: true });
    await userEvent.click(crear);

    expect(await screen.findByRole('heading', { name: 'Locales y precios' })).toBeInTheDocument();
    observador.disconnect();
    expect(s.cuerpos).toHaveLength(1);
  });

  it('Datos_invalidos_no_se_envian', async () => {
    duenio();
    conCategorias();
    const s = enElServidor(crearDetalle());
    renderizarApp(`${RUTA}/nuevo`);
    await userEvent.type(await screen.findByLabelText(PRECIO_BASE), '0');
    await userEvent.click(boton('Crear producto'));

    expect(await screen.findByText('Escribe el nombre del producto.')).toBeInTheDocument();
    expect(screen.getByText('Elige una categoría.')).toBeInTheDocument();
    expect(screen.getByText('El monto debe ser mayor que cero.')).toBeInTheDocument();
    expect(s.cuerpos).toHaveLength(0);
  });

  it('Solo_ofrece_categorias_activas', async () => {
    duenio();
    conCategorias();
    renderizarApp(`${RUTA}/nuevo`);

    const opciones = within(await screen.findByLabelText('Categoría')).getAllByRole('option');
    expect(opciones.map((o) => o.textContent)).toEqual([
      'Elige una categoría',
      'Entradas',
      'Fondos',
    ]);
  });

  it('Sin_categorias_lo_explica', async () => {
    duenio();
    conCategorias([temporada]);
    renderizarApp(`${RUTA}/nuevo`);

    expect(await screen.findByText(/aún no hay ninguna activa/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Ir a Categorías' })).toHaveAttribute(
      'href',
      '/carta/categorias',
    );
    expect(screen.queryByRole('form')).not.toBeInTheDocument();
  });
});

describe('PA-29 Editar producto', () => {
  it('Editar_carga_datos_frescos_y_guarda', async () => {
    const { s, router } = await editar();
    expect(campo('Nombre')).toHaveValue('Lomo saltado');
    expect(campo('Categoría')).toHaveValue('cat-fondos');
    expect(campo(PRECIO_BASE)).toHaveValue('32.00');
    expect(campo(PRECIO_BASE)).toHaveAccessibleDescription(
      'Cambiarlo no cambia el precio de los locales donde ya está publicado.',
    );
    expect(boton('Guardar')).toBeDisabled();

    await escribir(PRECIO_BASE, '40');
    await userEvent.clear(campo('Descripción (opcional)'));
    await userEvent.click(boton('Guardar'));

    expect(await screen.findByText('Producto guardado.')).toBeInTheDocument();
    expect(s.cuerpos).toEqual([
      {
        nombre: 'Lomo saltado',
        categoriaId: 'cat-fondos',
        descripcion: null,
        precioBase: 40,
        requiereCocina: true,
        activo: true,
        version: 7,
      },
    ]);
    expect(boton('Guardar')).toBeDisabled();

    // Otro dueño cambia el precio: al volver a abrirlo se ve lo último, no la caché.
    s.producto = { ...s.producto, precioBase: 45 };
    await router.navigate('/carta');
    await userEvent.click(await screen.findByRole('link', { name: /Lomo saltado/ }));
    expect(await screen.findByLabelText(PRECIO_BASE)).toHaveValue('45.00');
  });

  it('Ofrece_la_categoria_actual_aunque_este_inactiva', async () => {
    await editar(crearDetalle({ categoriaId: temporada.id, categoria: 'Temporada' }));

    expect(campo('Categoría')).toHaveValue(temporada.id);
    const opciones = within(campo('Categoría')).getAllByRole('option');
    expect(opciones.map((o) => o.textContent)).toEqual([
      'Entradas',
      'Fondos',
      'Temporada (inactiva)',
    ]);
  });

  it('Desactivar_pide_confirmacion', async () => {
    const { s } = await editar();
    await userEvent.click(interruptor('Activo'));
    await userEvent.click(boton('Guardar'));
    const dialogo = await screen.findByRole('alertdialog', { name: '¿Desactivar Lomo saltado?' });
    await userEvent.click(within(dialogo).getByRole('button', { name: 'No desactivar' }));
    expect(s.cuerpos).toHaveLength(0);

    await userEvent.click(boton('Guardar'));
    await userEvent.click(await screen.findByRole('button', { name: 'Desactivar producto' }));
    expect(await screen.findByText('Producto guardado.')).toBeInTheDocument();
    expect(s.cuerpos).toEqual([expect.objectContaining({ activo: false })]);
    // Los locales se enteran: ya no se puede publicar.
    await waitFor(() =>
      expect(screen.queryByRole('button', { name: /^Publicar en/ })).not.toBeInTheDocument(),
    );
  });

  it('Si_cambia_con_la_confirmacion_abierta_no_pisa_el_cambio', async () => {
    const { s } = await editar(crearDetalle(), () => problema(409, { detail: 'Otra persona.' }));
    await userEvent.click(interruptor('Activo'));
    await userEvent.click(boton('Guardar'));
    const desactivar = await screen.findByRole('button', { name: 'Desactivar producto' });
    // Al volver la red se piden otra vez los datos, que otra persona ya cambió.
    s.producto = { ...s.producto, precioBase: 45, version: 8 };
    act(() => {
      onlineManager.setOnline(false);
      onlineManager.setOnline(true);
    });
    await screen.findByText(/Otra persona cambió/);
    await userEvent.click(desactivar);

    await waitFor(() => expect(s.cuerpos).toMatchObject([{ version: 7 }])); // la que vio, no la nueva
    expect(await screen.findByRole('button', { name: 'Cargar el producto actual' })).toBeEnabled();
    expect(boton('Guardar')).toBeDisabled();
  });

  it('Guarda_con_la_version_con_que_se_abrio', async () => {
    const { s } = await editar();
    let visto = false;
    const vigia = new MutationObserver(() => {
      visto ||= !!screen.queryByText(/Otra persona cambió/);
    });
    vigia.observe(document.body, { childList: true, subtree: true });
    for (const [n, precio] of [
      [1, '40'],
      [2, '41'],
    ] as const) {
      await escribir(PRECIO_BASE, precio);
      await userEvent.click(boton('Guardar'));
      await waitFor(() => expect(s.cuerpos).toHaveLength(n));
      await waitFor(() => expect(boton('Guardar')).toBeDisabled());
    }

    vigia.disconnect();
    expect(s.cuerpos).toMatchObject([{ version: 7 }, { version: 8 }]);
    expect(visto).toBe(false); // un guardado propio no es un cambio ajeno
  });

  it('Cambio_ajeno_avisa_y_no_guarda_hasta_cargarlo', async () => {
    const respuestas = [problema(409, { detail: 'Otra persona modificó este producto.' })];
    const { s } = await editar(crearDetalle(), () => respuestas.shift());
    await escribir('Nombre', 'Lomo fino');
    s.producto = { ...s.producto, precioBase: 45, activo: false, version: 8 };
    await userEvent.click(boton('Guardar'));

    const cargar = await screen.findByRole('button', { name: 'Cargar el producto actual' });
    expect(screen.getByRole('alert')).toHaveTextContent('Otra persona cambió este producto');
    expect(boton('Guardar')).toBeDisabled();
    expect(campo('Nombre')).toHaveValue('Lomo fino');
    await userEvent.click(cargar);
    expect(campo('Nombre')).toHaveValue('Lomo saltado');
    expect(campo(PRECIO_BASE)).toHaveValue('45.00');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();

    // Ya estaba desactivado: no se vuelve a preguntar.
    await escribir('Nombre', 'Lomo fino');
    await userEvent.click(boton('Guardar'));
    expect(await screen.findByText('Producto guardado.')).toBeInTheDocument();
    expect(s.cuerpos).toMatchObject([
      { version: 7, precioBase: 32 },
      { version: 8, precioBase: 45, activo: false, nombre: 'Lomo fino' },
    ]);
  });

  it('Error_400_marca_el_campo', async () => {
    await editar(crearDetalle(), () =>
      problema(400, { errors: { PrecioBase: ['El precio no es válido.'] } }),
    );
    await escribir(PRECIO_BASE, '41');
    await userEvent.click(boton('Guardar'));

    expect(await screen.findByText('El precio no es válido.')).toBeInTheDocument();
    expect(campo(PRECIO_BASE)).toHaveAttribute('aria-invalid', 'true');
  });

  it.each([
    ['Error_409_nombre_repetido', 409, "Ya existe un producto llamado 'Ceviche'."],
    ['Error_422_muestra_el_motivo', 422, "La categoría 'Entradas' está inactiva."],
  ])('%s', async (_, status, detail) => {
    await editar(crearDetalle(), () => problema(status, { detail }));
    await escribir('Nombre', 'Ceviche');
    await userEvent.click(boton('Guardar'));

    expect(await screen.findByRole('alert')).toHaveTextContent(detail);
    expect(campo('Nombre')).toHaveValue('Ceviche');
    expect(boton('Guardar')).toBeEnabled();
  });

  it('Error_404', async () => {
    duenio();
    servidor.use(http.get(`${urlProductos}/:id`, () => problema(404)));
    renderizarApp(`${RUTA}/no-esta`);

    expect(await screen.findByRole('alert')).toHaveTextContent('Este producto no existe.');
    expect(screen.getByRole('link', { name: 'Ver la carta' })).toHaveAttribute('href', '/carta');
  });

  it('Error_al_cargar_muestra_reintentar', async () => {
    duenio();
    conCategorias([entradas, { ...entradas, id: 'cat-fondos', nombre: 'Fondos' }]);
    servidor.use(http.get(`${urlProductos}/:id`, () => HttpResponse.error()));
    renderizarApp(`${RUTA}/prod-lomo`);

    const aviso = await screen.findByRole('alert');
    enElServidor(crearDetalle());
    await userEvent.click(within(aviso).getByRole('button', { name: 'Reintentar' }));
    expect(await screen.findByLabelText('Nombre')).toHaveValue('Lomo saltado');
  });
});

describe('PA-30 Producto en los locales (CU-12)', () => {
  const seccion = () => screen.getByRole('region', { name: 'Locales y precios' });
  const filas = () =>
    within(seccion())
      .getAllByRole('listitem')
      .map((f) => f.textContent.replace(/\s+/g, ' '));

  it('Muestra_los_locales_publicados_y_los_que_faltan', async () => {
    await editar(
      crearDetalle({
        sedes: [
          { localId: localPrincipal.id, local: 'Local principal', precio: 35, visible: false },
          // Un local que la sesión no alcanza también se ve: allí está publicado.
          { localId: 'surco', local: 'Surco', precio: 30, visible: true },
        ],
      }),
    );

    expect(filas()).toEqual([
      expect.stringMatching(/^Local principal S\/ 35\.00 Oculto/),
      expect.stringMatching(/^Miraflores Sin publicar/),
      expect.stringMatching(/^Surco S\/ 30\.00/),
    ]);
    expect(filas()[2]).not.toContain('Oculto');
    expect(boton('Publicar en Miraflores')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Retirar de Miraflores' })).not.toBeInTheDocument();
  });

  it('Publicar_propone_el_precio_base', async () => {
    const { s } = await editar();
    await userEvent.click(boton('Publicar en Miraflores'));
    expect(await screen.findByLabelText(PRECIO_LOCAL)).toHaveValue('32.00');
    expect(interruptor('Se muestra en la carta')).toBeChecked();
    dobleToque('Publicar');

    expect(await screen.findByText('Publicado en Miraflores.')).toBeInTheDocument();
    expect(s.ofertas).toEqual([
      {
        metodo: 'PUT',
        local: localMiraflores.id,
        cuerpo: { precio: 32, visible: true, anterior: null },
      },
    ]);
    await waitFor(() => expect(filas()[1]).toMatch(/^Miraflores S\/ 32\.00/));
  });

  it('Cambiar_precio_conserva_la_visibilidad', async () => {
    const { s } = await editar(
      crearDetalle({
        sedes: [
          { localId: localPrincipal.id, local: 'Local principal', precio: 35, visible: false },
        ],
      }),
    );
    await userEvent.click(boton('Cambiar en Local principal'));
    expect(await screen.findByLabelText(PRECIO_LOCAL)).toHaveValue('35.00');
    await escribir(PRECIO_LOCAL, '36.90');
    await userEvent.click(within(screen.getByRole('alertdialog')).getByText('Guardar'));

    expect(await screen.findByText('Guardado en Local principal.')).toBeInTheDocument();
    expect(s.ofertas[0]?.cuerpo).toEqual({
      precio: 36.9,
      visible: false,
      anterior: { precio: 35, visible: false }, // lo que mostraba (RN-151)
    });
  });

  it('Ocultar_reenvia_el_precio_del_local', async () => {
    const { s } = await editar();
    await userEvent.click(boton('Cambiar en Local principal'));
    await userEvent.click(await screen.findByRole('switch', { name: 'Se muestra en la carta' }));
    await userEvent.click(within(screen.getByRole('alertdialog')).getByText('Guardar'));

    await waitFor(() => expect(filas()[0]).toMatch(/^Local principal S\/ 35\.00 Oculto/));
    expect(s.ofertas[0]?.cuerpo).toEqual({
      precio: 35,
      visible: false,
      anterior: { precio: 35, visible: true },
    });
  });

  const enPrincipal = (precio: number, visible = true) => [
    { localId: localPrincipal.id, local: 'Local principal', precio, visible },
  ];
  const cuadro = () => within(screen.getByRole('alertdialog'));

  it('Cambio_ajeno_del_precio_avisa_y_no_guarda_hasta_cargarlo', async () => {
    const respuestas = [problema(409, { detail: 'Otra persona cambió este producto.' })];
    const { s } = await editar(crearDetalle(), () => respuestas.shift());
    await userEvent.click(boton('Cambiar en Local principal'));
    await screen.findByLabelText(PRECIO_LOCAL);
    await escribir(PRECIO_LOCAL, '36');
    s.producto = { ...s.producto, sedes: enPrincipal(39, false) };
    await userEvent.click(cuadro().getByRole('button', { name: 'Guardar' }));

    const cargar = await screen.findByRole('button', { name: 'Cargar los datos actuales' });
    expect(cuadro().getByRole('alert')).toHaveTextContent(
      'Otra persona cambió este producto en Local principal',
    );
    expect(cuadro().getByRole('button', { name: 'Guardar' })).toBeDisabled();
    expect(campo(PRECIO_LOCAL)).toHaveValue('36');
    await userEvent.click(cargar);
    expect(campo(PRECIO_LOCAL)).toHaveValue('39.00');
    expect(interruptor('Se muestra en la carta')).not.toBeChecked();

    await escribir(PRECIO_LOCAL, '40');
    await userEvent.click(cuadro().getByRole('button', { name: 'Guardar' }));
    expect(await screen.findByText('Guardado en Local principal.')).toBeInTheDocument();
    expect(s.ofertas.map((o) => o.cuerpo)).toEqual([
      { precio: 36, visible: true, anterior: { precio: 35, visible: true } },
      { precio: 40, visible: false, anterior: { precio: 39, visible: false } },
    ]);
  });

  it.each([
    ['cambia el precio', 'Cambiar en Local principal', enPrincipal(39), '39.00', 'Guardar'],
    ['lo oculta', 'Cambiar en Local principal', enPrincipal(35, false), '35.00', 'Guardar'],
    ['lo retira', 'Cambiar en Local principal', [], '32.00', 'Publicar'],
    [
      'lo publica',
      'Publicar en Miraflores',
      [
        ...enPrincipal(35),
        { localId: localMiraflores.id, local: 'Miraflores', precio: 28, visible: true },
      ],
      '28.00',
      'Guardar',
    ],
  ])('Avisa_si_mientras_tanto_otro_%s', async (_, abrirlo, sedes, precio, accion) => {
    const { s } = await editar();
    await userEvent.click(boton(abrirlo));
    await screen.findByLabelText(PRECIO_LOCAL);
    s.producto = { ...s.producto, sedes };
    act(() => {
      onlineManager.setOnline(false);
      onlineManager.setOnline(true);
    });

    await userEvent.click(await screen.findByRole('button', { name: 'Cargar los datos actuales' }));
    expect(campo(PRECIO_LOCAL)).toHaveValue(precio);
    expect(cuadro().getByRole('button', { name: accion })).toBeEnabled();
    expect(s.ofertas).toHaveLength(0);
  });

  it('Cambiar_un_precio_refresca_la_carta_del_salon', async () => {
    duenio();
    conCategorias();
    enElServidor(crearDetalle());
    const queryClient = crearQueryClientDePrueba();
    queryClient.setQueryData(getGetApiCartaQueryKey(), {
      localId: 'x',
      fecha: '2026-12-24',
      categorias: [],
    });
    renderizarApp(`${RUTA}/prod-lomo`, { queryClient });
    await userEvent.click(await screen.findByRole('button', { name: 'Publicar en Miraflores' }));
    await userEvent.click(await screen.findByRole('button', { name: 'Publicar' }));

    expect(await screen.findByText('Publicado en Miraflores.')).toBeInTheDocument();
    expect(queryClient.getQueryState(getGetApiCartaQueryKey())?.isInvalidated).toBe(true);
  });

  it('Precio_invalido_no_se_envia', async () => {
    const { s } = await editar();
    await userEvent.click(boton('Publicar en Miraflores'));
    await screen.findByLabelText(PRECIO_LOCAL);
    await userEvent.clear(campo(PRECIO_LOCAL));
    await userEvent.click(boton('Publicar'));

    expect(await screen.findByText('Escribe el monto.')).toBeInTheDocument();
    expect(s.ofertas).toHaveLength(0);
  });

  it('Retirar_pide_confirmacion', async () => {
    const { s } = await editar();
    await userEvent.click(boton('Retirar de Local principal'));
    await screen.findByRole('alertdialog', { name: '¿Retirar Lomo saltado de Local principal?' });
    await userEvent.click(boton('No retirar'));
    expect(s.ofertas).toHaveLength(0);

    await userEvent.click(boton('Retirar de Local principal'));
    await userEvent.click(await screen.findByRole('button', { name: 'Retirar del local' }));
    expect(await screen.findByText('Retirado de Local principal.')).toBeInTheDocument();
    expect(s.ofertas).toEqual([{ metodo: 'DELETE', local: localPrincipal.id, cuerpo: null }]);
    await waitFor(() => expect(filas()[0]).toMatch(/^Local principal Sin publicar/));
  });

  it('Producto_inactivo_solo_se_retira', async () => {
    await editar(crearDetalle({ activo: false }));

    expect(seccion()).toHaveTextContent('El producto está inactivo');
    expect(screen.queryByRole('button', { name: /^(Publicar|Cambiar) en/ })).toBeNull();
    expect(boton('Retirar de Local principal')).toBeEnabled();
  });

  it('Error_422_muestra_el_motivo', async () => {
    const motivo = "El local 'Miraflores' está inactivo.";
    await editar(crearDetalle(), () => problema(422, { detail: motivo }));
    await userEvent.click(boton('Publicar en Miraflores'));
    await userEvent.click(await screen.findByRole('button', { name: 'Publicar' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(motivo);
    expect(boton('Publicar')).toBeEnabled();
  });

  it('Retirar_con_error_muestra_el_motivo', async () => {
    await editar(crearDetalle(), () => problema(404, { detail: 'No está publicado allí.' }));
    await userEvent.click(boton('Retirar de Local principal'));
    await userEvent.click(await screen.findByRole('button', { name: 'Retirar del local' }));

    expect(await screen.findByRole('alert')).toBeInTheDocument();
    expect(boton('Retirar del local')).toBeEnabled();
  });
});

describe('PA-56 Entrada a la receta', () => {
  it.each([
    [['carta.gestionar', 'insumos.gestionar'], true],
    [['carta.gestionar'], false],
  ])('Enlace_a_la_receta_segun_permiso %s', async (permisos, seVe) => {
    iniciarSesion(crearAuth({ permisos }));
    conCategorias([entradas]);
    const { producto } = enElServidor(crearDetalle());
    renderizarApp(`${RUTA}/${producto.id}`);
    await screen.findByRole('heading', { name: producto.nombre });
    const enlace = screen.queryByRole('link', { name: 'Ver la receta' });
    if (seVe) expect(enlace).toHaveAttribute('href', `${RUTA}/${producto.id}/receta`);
    else expect(enlace).not.toBeInTheDocument();
  });
});
