import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { getGetApiMesasQueryKey } from '@/api/generado/endpoints/mesas/mesas';
import { getGetApiPedidosQueryKey } from '@/api/generado/endpoints/pedidos/pedidos';
import type { CartaDto, PedidoDto } from '@/api/generado/modelos';
import { config } from '@/compartido/config';
import { iniciarSesion } from '@/features/auth';
import { crearAuth, permisosDeRol } from '@/test/datos';
import { crearQueryClientDePrueba, renderizarApp } from '@/test/renderizar';
import { servidor } from '@/test/servidor';
import { carta, ceviche, chicha, detalle, lomo, mesa, pedido } from '../datos-de-prueba';

const url = (ruta: string) => `${config.apiUrl}${ruta}`;
// Cada llamada directa de userEvent arma su propia sesión de teclado y puntero: nada pasa de un test a otro.
const usuario = { click: userEvent.click, type: userEvent.type };

function conSesion(permisos: string[] = permisosDeRol.mesero) {
  iniciarSesion(crearAuth({ permisos }));
}

function problema(status: number, detail?: string) {
  return HttpResponse.json(
    { status, title: 'Title en inglés', ...(detail && { detail }) },
    { status, headers: { 'Content-Type': 'application/problem+json' } },
  );
}

/** GET /api/carta responde, en orden, las cartas dadas (la última se repite); cuenta las llamadas. */
function cartaEnElServidor(...cartas: CartaDto[]) {
  const llamadas = { total: 0 };
  const lista = cartas.length ? cartas : [carta()];
  servidor.use(
    http.get(url('/api/carta'), () =>
      HttpResponse.json(lista[Math.min(llamadas.total++, lista.length - 1)]),
    ),
  );
  return llamadas;
}

/** GET /api/pedidos/:id responde, en orden, los pedidos dados; cuenta las llamadas. */
function pedidoEnElServidor(...pedidos: (PedidoDto | Response)[]) {
  const llamadas = { total: 0 };
  servidor.use(
    http.get(url('/api/pedidos/:id'), () => {
      const p = pedidos[Math.min(llamadas.total++, pedidos.length - 1)]!;
      return p instanceof Response ? p : HttpResponse.json(p);
    }),
  );
  return llamadas;
}

/** POST a la ruta dada: guarda los cuerpos y responde, en orden, lo dado. */
function alEnviar(ruta: string, ...respuestas: (PedidoDto | Response)[]) {
  const cuerpos: unknown[] = [];
  servidor.use(
    http.post(url(ruta), async ({ request }) => {
      cuerpos.push(await request.json().catch(() => undefined));
      const r = respuestas[Math.min(cuerpos.length - 1, respuestas.length - 1)]!;
      return r instanceof Response ? r : HttpResponse.json(r, { status: 201 });
    }),
  );
  return cuerpos;
}

/** Comanda nueva en la mesa 4 (libre), con la carta de prueba. */
async function abrirMesaLibre() {
  servidor.use(http.get(url('/api/mesas/mesa-4'), () => HttpResponse.json(mesa(4))));
  const router = renderizarApp('/salon/mesas/mesa-4/nuevo');
  await screen.findByRole('heading', { name: 'Mesa 4' });
  return router;
}

async function abrirPedido(p: PedidoDto = pedido()) {
  const router = renderizarApp(`/salon/pedidos/${p.id}`);
  await screen.findByRole('heading', { name: `Pedido n.º ${p.numero}` });
  return router;
}

const elegir = async (nombre: string) =>
  usuario.click(await screen.findByRole('button', { name: new RegExp(`^${nombre}`) }));
const botonEnviar = () => screen.getByRole('button', { name: /^Enviar a cocina/ });
const porEnviar = (nombre: string) =>
  screen.queryByRole('listitem', { name: `Por enviar: ${nombre}` });
const enviado = (texto: string) => screen.getByRole('listitem', { name: texto });

describe('PA-06 Tomar pedido', () => {
  it('Enviar_sin_pedido_crea_el_pedido_con_sus_platos', async () => {
    conSesion();
    cartaEnElServidor();
    const creado = pedido({
      detalles: [
        detalle({ cantidad: 2, importe: 64, nota: 'sin cebolla' }),
        detalle({
          id: 'det-2',
          productoId: chicha.productoId,
          producto: chicha.nombre,
          precioUnitario: 6,
          importe: 6,
        }),
      ],
    });
    const cuerpos = alEnviar('/api/pedidos', creado);
    pedidoEnElServidor(creado);
    const router = await abrirMesaLibre();

    await elegir('Lomo saltado');
    await elegir('Lomo saltado');
    await usuario.type(
      screen.getByRole('textbox', { name: 'Nota para Lomo saltado' }),
      'sin cebolla',
    );
    await usuario.click(screen.getByRole('tab', { name: 'Bebidas' }));
    await elegir('Chicha morada');
    expect(screen.getByText('Por enviar (estimado)').nextSibling).toHaveTextContent('S/ 70.00');
    await usuario.click(botonEnviar());

    expect(await screen.findByRole('heading', { name: 'Pedido n.º 12' })).toBeInTheDocument();
    expect(cuerpos).toEqual([
      {
        tipo: 'Salon',
        mesaId: 'mesa-4',
        detalles: [
          { productoId: lomo.productoId, cantidad: 2, nota: 'sin cebolla' },
          { productoId: chicha.productoId, cantidad: 1, nota: null },
        ],
      },
    ]);
    expect(router.state.location.pathname).toBe('/salon/pedidos/pedido-12');
    expect(enviado('2 × Lomo saltado')).toBeInTheDocument();
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument(); // el aviso de salida no saltó
  });

  it('Para_llevar_crea_el_pedido_sin_mesa', async () => {
    conSesion();
    cartaEnElServidor();
    const creado = pedido({ tipo: 'ParaLlevar', mesaId: null, mesaNumero: null });
    const cuerpos = alEnviar('/api/pedidos', creado);
    pedidoEnElServidor(creado);
    renderizarApp('/salon/para-llevar/nuevo');
    await screen.findByRole('heading', { name: 'Para llevar' });

    await elegir('Ceviche');
    await usuario.click(botonEnviar());

    await screen.findByRole('heading', { name: 'Pedido n.º 12' });
    expect(cuerpos).toEqual([
      {
        tipo: 'ParaLlevar',
        detalles: [{ productoId: ceviche.productoId, cantidad: 1, nota: null }],
      },
    ]);
  });

  it('Enviar_con_pedido_agrega_los_platos', async () => {
    conSesion();
    cartaEnElServidor();
    pedidoEnElServidor(pedido());
    const cuerpos = alEnviar(
      '/api/pedidos/pedido-12/detalles',
      pedido({
        detalles: [
          detalle(),
          detalle({
            id: 'det-2',
            productoId: ceviche.productoId,
            producto: 'Ceviche',
            importe: 28,
          }),
        ],
      }),
    );
    await abrirPedido();

    await elegir('Ceviche');
    await usuario.click(botonEnviar());

    expect(await screen.findByRole('listitem', { name: '1 × Ceviche' })).toBeInTheDocument();
    expect(cuerpos).toEqual([
      { detalles: [{ productoId: ceviche.productoId, cantidad: 1, nota: null }] },
    ]);
    expect(porEnviar('Ceviche')).not.toBeInTheDocument();
    expect(botonEnviar()).toHaveAccessibleName('Enviar a cocina (0)');
  });

  it('Producto_agotado_no_se_puede_elegir', async () => {
    conSesion();
    cartaEnElServidor();
    await abrirMesaLibre();

    const causa = await screen.findByRole('button', { name: /^Causa limeña/ });
    expect(causa).toBeDisabled();
    expect(within(causa).getByText('Agotado')).toBeInTheDocument();
  });

  it('Entregar_un_plato_listo', async () => {
    conSesion();
    cartaEnElServidor();
    pedidoEnElServidor(pedido({ detalles: [detalle({ estadoCocina: 'Listo' })] }));
    alEnviar(
      '/api/pedidos/pedido-12/detalles/det-1/entregar',
      pedido({ detalles: [detalle({ estadoCocina: 'Entregado' })] }),
    );
    await abrirPedido();

    await usuario.click(
      within(enviado('1 × Lomo saltado')).getByRole('button', { name: 'Entregar' }),
    );

    expect(await within(enviado('1 × Lomo saltado')).findByText('Entregado')).toBeInTheDocument();
  });

  it('Anular_pide_motivo_y_si_se_preparo', async () => {
    conSesion(permisosDeRol.cajero);
    cartaEnElServidor();
    pedidoEnElServidor(pedido({ detalles: [detalle({ estadoCocina: 'Listo' })] }));
    const cuerpos = alEnviar(
      '/api/pedidos/pedido-12/detalles/det-1/cancelar',
      pedido({
        detalles: [detalle({ estadoCocina: 'Cancelado', motivoCancelacion: 'Se fue el cliente' })],
      }),
    );
    await abrirPedido();

    await usuario.click(
      within(enviado('1 × Lomo saltado')).getByRole('button', { name: 'Anular' }),
    );
    const dialogo = await screen.findByRole('alertdialog', { name: '¿Anular 1 × Lomo saltado?' });
    const confirmar = within(dialogo).getByRole('button', { name: 'Anular plato' });
    await usuario.type(
      within(dialogo).getByRole('textbox', { name: 'Motivo' }),
      '  Se fue el cliente ',
    );
    expect(confirmar).toBeDisabled(); // falta decir si se preparó: no hay respuesta por defecto
    await usuario.click(within(dialogo).getByRole('button', { name: 'Sí, va a merma' }));
    await usuario.click(confirmar);

    expect(await screen.findByText('Motivo: Se fue el cliente')).toBeInTheDocument();
    expect(cuerpos).toEqual([{ motivo: 'Se fue el cliente', preparado: true }]);
  });

  it('Anular_un_plato_sin_preparar_lo_dice_y_exige_motivo', async () => {
    conSesion(permisosDeRol.administradorLocal);
    cartaEnElServidor();
    pedidoEnElServidor(pedido());
    const cuerpos = alEnviar(
      '/api/pedidos/pedido-12/detalles/det-1/cancelar',
      pedido({ detalles: [detalle({ estadoCocina: 'Cancelado' })] }),
    );
    await abrirPedido();

    await usuario.click(
      within(enviado('1 × Lomo saltado')).getByRole('button', { name: 'Anular' }),
    );
    const dialogo = await screen.findByRole('alertdialog');
    await usuario.click(within(dialogo).getByRole('button', { name: 'No, vuelve al stock' }));
    const confirmar = within(dialogo).getByRole('button', { name: 'Anular plato' });
    await usuario.type(within(dialogo).getByRole('textbox', { name: 'Motivo' }), '   ');
    expect(confirmar).toBeDisabled();
    await usuario.type(within(dialogo).getByRole('textbox', { name: 'Motivo' }), 'Error de mesa');
    await usuario.click(confirmar);

    expect(await within(enviado('1 × Lomo saltado')).findByText('Cancelado')).toBeInTheDocument();
    expect(cuerpos).toEqual([{ motivo: 'Error de mesa', preparado: false }]);
  });

  it('El_mozo_no_puede_anular_un_plato_enviado', async () => {
    conSesion(permisosDeRol.mesero); // sin pedidos.anular_plato
    cartaEnElServidor();
    pedidoEnElServidor(pedido());
    await abrirPedido();
    expect(
      within(enviado('1 × Lomo saltado')).queryByRole('button', { name: /Anular|Quitar/ }),
    ).not.toBeInTheDocument();
  });

  it('Un_plato_entregado_o_cancelado_ya_no_se_anula', async () => {
    conSesion(permisosDeRol.administradorLocal);
    cartaEnElServidor();
    pedidoEnElServidor(
      pedido({
        detalles: [
          detalle({ estadoCocina: 'Entregado' }),
          detalle({ id: 'det-2', producto: 'Ceviche', estadoCocina: 'Cancelado' }),
        ],
      }),
    );
    await abrirPedido();
    expect(enviado('1 × Ceviche')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Anular' })).not.toBeInTheDocument();
  });

  it('Pedir_la_cuenta_oculta_la_carta', async () => {
    conSesion();
    cartaEnElServidor();
    pedidoEnElServidor(pedido());
    alEnviar('/api/pedidos/pedido-12/pedir-cuenta', pedido({ estado: 'PorCobrar' }));
    await abrirPedido();
    expect(
      await screen.findByRole('tablist', { name: 'Categorías de la carta' }),
    ).toBeInTheDocument();

    await usuario.click(screen.getByRole('button', { name: 'Pedir la cuenta' }));
    const dialogo = await screen.findByRole('alertdialog', {
      name: '¿Pedir la cuenta del pedido n.º 12?',
    });
    await usuario.click(within(dialogo).getByRole('button', { name: 'Pedir la cuenta' }));

    expect(
      await screen.findByText('Cuenta pedida: el pedido espera el cobro en caja.'),
    ).toBeInTheDocument();
    expect(screen.getByText('Por cobrar')).toBeInTheDocument();
    expect(
      screen.queryByRole('tablist', { name: 'Categorías de la carta' }),
    ).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Enviar a cocina/ })).not.toBeInTheDocument();
  });

  it('Sin_platos_no_se_pide_la_cuenta', async () => {
    conSesion();
    cartaEnElServidor();
    pedidoEnElServidor(pedido({ detalles: [detalle({ estadoCocina: 'Cancelado' })] }));
    await abrirPedido();

    expect(screen.getByRole('button', { name: 'Pedir la cuenta' })).toBeDisabled();
    expect(screen.getByText('Sin platos no se puede pedir la cuenta.')).toBeInTheDocument();
  });

  it('Con_la_cuenta_pedida_se_puede_entregar_un_plato_listo', async () => {
    conSesion();
    cartaEnElServidor();
    pedidoEnElServidor(
      pedido({ estado: 'PorCobrar', detalles: [detalle({ estadoCocina: 'Listo' })] }),
    );
    alEnviar(
      '/api/pedidos/pedido-12/detalles/det-1/entregar',
      pedido({ estado: 'PorCobrar', detalles: [detalle({ estadoCocina: 'Entregado' })] }),
    );
    await abrirPedido();

    const entregar = within(enviado('1 × Lomo saltado')).getByRole('button', { name: 'Entregar' });
    expect(entregar).toBeEnabled();
    await usuario.click(entregar);

    expect(await within(enviado('1 × Lomo saltado')).findByText('Entregado')).toBeInTheDocument();
  });

  it('Cancelar_pedido_exige_motivo', async () => {
    conSesion(permisosDeRol.administradorLocal);
    cartaEnElServidor();
    pedidoEnElServidor(pedido());
    const cuerpos = alEnviar(
      '/api/pedidos/pedido-12/cancelar',
      pedido({ estado: 'Cancelado', detalles: [detalle({ estadoCocina: 'Cancelado' })] }),
    );
    await abrirPedido();

    await usuario.click(screen.getByRole('button', { name: 'Cancelar pedido' }));
    const dialogo = await screen.findByRole('alertdialog', { name: '¿Cancelar el pedido n.º 12?' });
    const confirmar = within(dialogo).getByRole('button', { name: 'Cancelar pedido' });
    expect(confirmar).toBeDisabled();
    await usuario.type(within(dialogo).getByRole('textbox', { name: 'Motivo' }), '   ');
    expect(confirmar).toBeDisabled(); // solo espacios no es un motivo (RN-30)
    await usuario.type(within(dialogo).getByRole('textbox', { name: 'Motivo' }), 'Mesa equivocada');
    await usuario.click(confirmar);

    const titulo = screen.getByRole('heading', { name: 'Pedido n.º 12' });
    await waitFor(() => expect(titulo.parentElement).toHaveTextContent('Cancelado'));
    expect(cuerpos).toEqual([{ motivo: 'Mesa equivocada' }]);
    expect(screen.queryByRole('button', { name: 'Cancelar pedido' })).not.toBeInTheDocument();
  });

  it('Sin_pedidos_cancelar_no_hay_cancelar_pedido', async () => {
    conSesion(permisosDeRol.mesero);
    cartaEnElServidor();
    pedidoEnElServidor(pedido());
    await abrirPedido();

    expect(screen.queryByRole('button', { name: 'Cancelar pedido' })).not.toBeInTheDocument();
  });

  it('Error_409_al_abrir_la_mesa_vuelve_al_plano', async () => {
    conSesion();
    cartaEnElServidor();
    alEnviar('/api/pedidos', problema(409, 'La mesa 4 ya tiene un pedido abierto.'));
    servidor.use(http.get(url('/api/mesas'), () => HttpResponse.json([])));
    const router = await abrirMesaLibre();

    await elegir('Lomo saltado');
    await usuario.click(botonEnviar());

    const aviso = await screen.findByRole('alert');
    expect(aviso).toHaveTextContent('La mesa 4 ya tiene un pedido abierto.');
    expect(porEnviar('Lomo saltado')).toBeInTheDocument(); // RF-07: el error no borra el borrador

    await usuario.click(within(aviso).getByRole('link', { name: 'Volver al salón' }));
    const salir = await screen.findByRole('alertdialog', { name: 'Tienes 1 plato sin enviar' });
    await usuario.click(within(salir).getByRole('button', { name: 'Salir sin enviar' }));

    await waitFor(() => expect(router.state.location.pathname).toBe('/salon'));
  });

  it('Error_422_agotado_muestra_el_motivo_y_recarga_la_carta', async () => {
    conSesion();
    const sinCeviche = carta();
    sinCeviche.categorias[1]!.productos[1] = { ...ceviche, agotado: true };
    const cartas = cartaEnElServidor(carta(), sinCeviche);
    pedidoEnElServidor(pedido());
    alEnviar('/api/pedidos/pedido-12/detalles', problema(422, 'Se agotó: Ceviche.'));
    await abrirPedido();

    await elegir('Ceviche');
    await usuario.click(botonEnviar());

    expect(await screen.findByRole('alert')).toHaveTextContent('Se agotó: Ceviche.');
    await waitFor(() => expect(cartas.total).toBe(2));
    expect(await within(porEnviar('Ceviche')!).findByText('Agotado')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Ceviche/ })).toBeDisabled();
  });

  it('Error_404_vuelve_al_salon', async () => {
    conSesion();
    cartaEnElServidor();
    pedidoEnElServidor(problema(404, 'Pedido no encontrado.'));
    renderizarApp('/salon/pedidos/pedido-99');

    const aviso = await screen.findByRole('alert');
    expect(aviso).toHaveTextContent('Este pedido no existe o lo atiende otro mesero.');
    expect(within(aviso).getByRole('link', { name: 'Volver al salón' })).toHaveAttribute(
      'href',
      '/salon',
    );
  });

  it('Sin_conexion_conserva_el_borrador', async () => {
    conSesion();
    cartaEnElServidor();
    const creado = pedido();
    const cuerpos = alEnviar('/api/pedidos', HttpResponse.error(), creado);
    pedidoEnElServidor(creado);
    await abrirMesaLibre();

    await elegir('Lomo saltado');
    await usuario.click(botonEnviar());

    const aviso = await screen.findByRole('alert');
    expect(aviso).toHaveTextContent('No hay conexión con el servidor');
    expect(porEnviar('Lomo saltado')).toBeInTheDocument();

    await usuario.click(within(aviso).getByRole('button', { name: 'Reintentar' }));
    await screen.findByRole('heading', { name: 'Pedido n.º 12' });
    expect(cuerpos).toHaveLength(2);
    expect(cuerpos[1]).toEqual(cuerpos[0]);
  });

  it('Sin_pedidos_crear_no_se_abre_una_comanda_nueva', async () => {
    conSesion(['pedidos.ver_todos']);
    renderizarApp('/salon/para-llevar/nuevo');

    expect(
      await screen.findByRole('heading', { name: 'No tienes permiso para ver esta sección' }),
    ).toBeInTheDocument();
  });
});

describe('RF-07 Borrador de la comanda', () => {
  it('El_borrador_no_se_guarda_en_el_navegador', async () => {
    conSesion();
    cartaEnElServidor();
    await abrirMesaLibre();
    const antes = { ...localStorage };

    await elegir('Lomo saltado');
    await usuario.type(screen.getByRole('textbox', { name: 'Nota para Lomo saltado' }), 'sin ají');

    expect({ ...localStorage }).toEqual(antes);
    expect(Object.keys(localStorage)).toEqual(['restsistem.refreshToken']); // RF-01: lo único persistido
    expect(sessionStorage).toHaveLength(0);
  });

  it('Salir_con_platos_sin_enviar_pide_confirmacion', async () => {
    conSesion();
    cartaEnElServidor();
    servidor.use(http.get(url('/api/mesas'), () => HttpResponse.json([])));
    const router = await abrirMesaLibre();

    await elegir('Lomo saltado');
    await elegir('Lomo saltado');
    await usuario.click(screen.getByRole('link', { name: 'Volver al salón' }));

    const dialogo = await screen.findByRole('alertdialog', { name: 'Tienes 2 platos sin enviar' });
    await usuario.click(within(dialogo).getByRole('button', { name: 'Seguir aquí' }));
    expect(router.state.location.pathname).toBe('/salon/mesas/mesa-4/nuevo');
    expect(porEnviar('Lomo saltado')).toBeInTheDocument();

    await usuario.click(screen.getByRole('link', { name: 'Volver al salón' }));
    await usuario.click(
      within(await screen.findByRole('alertdialog')).getByRole('button', {
        name: 'Salir sin enviar',
      }),
    );
    await waitFor(() => expect(router.state.location.pathname).toBe('/salon'));
  });

  it('Sin_platos_por_enviar_sale_sin_preguntar', async () => {
    conSesion();
    cartaEnElServidor();
    servidor.use(http.get(url('/api/mesas'), () => HttpResponse.json([])));
    const router = await abrirMesaLibre();

    await usuario.click(screen.getByRole('link', { name: 'Volver al salón' }));

    await waitFor(() => expect(router.state.location.pathname).toBe('/salon'));
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
  });

  it('Un_error_al_enviar_no_borra_el_borrador', async () => {
    conSesion();
    cartaEnElServidor();
    alEnviar('/api/pedidos', problema(500, 'Ocurrió un error inesperado.'));
    await abrirMesaLibre();

    await elegir('Lomo saltado');
    await usuario.type(screen.getByRole('textbox', { name: 'Nota para Lomo saltado' }), 'sin ají');
    await usuario.click(botonEnviar());

    expect(await screen.findByRole('alert')).toHaveTextContent('Ocurrió un error inesperado.');
    expect(screen.getByRole('textbox', { name: 'Nota para Lomo saltado' })).toHaveValue('sin ají');
    expect(botonEnviar()).toHaveAccessibleName('Enviar a cocina (1)');
  });
});

describe('RF-09 Conflictos del pedido', () => {
  it('Error_409_RN73_recarga_y_conserva_el_borrador', async () => {
    conSesion();
    cartaEnElServidor();
    const lecturas = pedidoEnElServidor(pedido());
    alEnviar(
      '/api/pedidos/pedido-12/detalles',
      problema(
        409,
        'Otra persona modificó este pedido al mismo tiempo. Vuelve a cargarlo e intenta de nuevo.',
      ),
    );
    await abrirPedido();

    await elegir('Ceviche');
    await usuario.click(botonEnviar());

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Otra persona modificó este pedido. Se recargaron los datos.',
    );
    await waitFor(() => expect(lecturas.total).toBe(2));
    expect(porEnviar('Ceviche')).toBeInTheDocument();
  });

  it('Error_422_RN29_recarga_y_muestra_el_motivo', async () => {
    conSesion();
    cartaEnElServidor();
    const lecturas = pedidoEnElServidor(pedido(), pedido({ estado: 'PorCobrar' }));
    alEnviar(
      '/api/pedidos/pedido-12/detalles',
      problema(422, 'El pedido ya pidió la cuenta: no se pueden agregar platos.'),
    );
    await abrirPedido();

    await elegir('Ceviche');
    await usuario.click(botonEnviar());

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'El pedido ya pidió la cuenta: no se pueden agregar platos.',
    );
    await waitFor(() => expect(lecturas.total).toBe(2));
    expect(
      await screen.findByText('Cuenta pedida: el pedido espera el cobro en caja.'),
    ).toBeInTheDocument();
  });
});

describe('PA-14 Reabrir pedido', () => {
  const RUTA = '/api/pedidos/pedido-12/reabrir';
  const porCobrar = () => pedido({ estado: 'PorCobrar' });
  const botonReabrir = () => screen.queryByRole('button', { name: 'Reabrir pedido' });

  it('Reabrir_vuelve_a_abierto_y_muestra_la_carta', async () => {
    conSesion();
    cartaEnElServidor();
    pedidoEnElServidor(porCobrar(), pedido());
    const cuerpos = alEnviar(RUTA, pedido());
    const queryClient = crearQueryClientDePrueba();
    const clavePorCobrar = getGetApiPedidosQueryKey({ Estado: 'PorCobrar' });
    queryClient.setQueryData(getGetApiMesasQueryKey(), []);
    queryClient.setQueryData(clavePorCobrar, { items: [], pagina: 1, tamano: 20, total: 0 });
    renderizarApp('/salon/pedidos/pedido-12', { queryClient });
    await screen.findByText('Cuenta pedida: el pedido espera el cobro en caja.');
    expect(screen.queryByRole('tablist', { name: 'Categorías de la carta' })).toBeNull();

    await usuario.click(botonReabrir()!);

    expect(
      await screen.findByText('Pedido reabierto: ya puedes agregar platos.'),
    ).toBeInTheDocument();
    expect(cuerpos).toHaveLength(1);
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument(); // sin confirmación: es reversible
    expect(
      await screen.findByRole('tablist', { name: 'Categorías de la carta' }),
    ).toBeInTheDocument();
    expect(screen.queryByText(/^Cuenta pedida/)).not.toBeInTheDocument();
    expect(botonEnviar()).toBeInTheDocument();
    // El plano deja de decir "Cuenta pedida" y el pedido sale de Por cobrar.
    expect(queryClient.getQueryState(getGetApiMesasQueryKey())?.isInvalidated).toBe(true);
    expect(queryClient.getQueryState(clavePorCobrar)?.isInvalidated).toBe(true);
  });

  it('Reabrir_pasa_a_la_vista_carta_en_tablet_vertical', async () => {
    conSesion();
    cartaEnElServidor();
    pedidoEnElServidor(pedido());
    alEnviar('/api/pedidos/pedido-12/pedir-cuenta', porCobrar());
    alEnviar(RUTA, pedido());
    await abrirPedido();
    await usuario.click(screen.getByRole('button', { name: /^Comanda \(/ }));
    await usuario.click(screen.getByRole('button', { name: 'Pedir la cuenta' }));
    const dialogo = await screen.findByRole('alertdialog');
    await usuario.click(within(dialogo).getByRole('button', { name: 'Pedir la cuenta' }));

    await usuario.click(await screen.findByRole('button', { name: 'Reabrir pedido' }));

    expect(await screen.findByRole('button', { name: 'Carta' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
  });

  it('Reabrir_recupera_los_platos_por_enviar', async () => {
    conSesion();
    cartaEnElServidor();
    // Otro equipo pidió la cuenta mientras había un plato sin enviar (RF-07: el borrador no se pierde).
    pedidoEnElServidor(pedido(), porCobrar());
    alEnviar('/api/pedidos/pedido-12/detalles', problema(422, 'El pedido ya pidió la cuenta.'));
    alEnviar(RUTA, pedido());
    await abrirPedido();
    await elegir('Ceviche');
    await usuario.click(botonEnviar());

    await usuario.click(await screen.findByRole('button', { name: 'Reabrir pedido' }));

    await screen.findByText('Pedido reabierto: ya puedes agregar platos.');
    expect(porEnviar('Ceviche')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument(); // el aviso del 422 ya no aplica
  });

  it('Sin_pedidos_crear_no_ofrece_reabrir', async () => {
    conSesion(['pedidos.ver_todos']);
    cartaEnElServidor();
    pedidoEnElServidor(porCobrar());
    await abrirPedido();

    expect(screen.getByText(/^Cuenta pedida/)).toBeInTheDocument();
    expect(botonReabrir()).not.toBeInTheDocument();
  });

  it.each(['Abierto', 'Pagado', 'Cancelado'] as const)('%s_no_ofrece_reabrir', async (estado) => {
    conSesion();
    cartaEnElServidor();
    pedidoEnElServidor(pedido({ estado }));
    await abrirPedido();

    expect(botonReabrir()).not.toBeInTheDocument();
  });

  it('Error_422_RN123_muestra_deshaz_la_division_y_recarga', async () => {
    conSesion();
    cartaEnElServidor();
    const lecturas = pedidoEnElServidor(porCobrar());
    const motivo = 'La cuenta ya está dividida: deshaz la división para reabrir el pedido.';
    alEnviar(RUTA, problema(422, motivo));
    await abrirPedido();

    await usuario.click(botonReabrir()!);

    expect(await screen.findByRole('alert')).toHaveTextContent(motivo);
    await waitFor(() => expect(lecturas.total).toBe(2));
    expect(botonReabrir()).toBeEnabled();
  });

  it('Error_409_aplica_RF09', async () => {
    conSesion();
    cartaEnElServidor();
    const lecturas = pedidoEnElServidor(porCobrar());
    alEnviar(RUTA, problema(409, 'Otra persona modificó este pedido al mismo tiempo.'));
    await abrirPedido();

    await usuario.click(botonReabrir()!);

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Otra persona modificó este pedido. Se recargaron los datos.',
    );
    await waitFor(() => expect(lecturas.total).toBe(2));
  });

  it('Error_404_ofrece_volver_al_salon', async () => {
    conSesion();
    cartaEnElServidor();
    pedidoEnElServidor(porCobrar());
    alEnviar(RUTA, problema(404, 'Pedido no encontrado.'));
    await abrirPedido();

    await usuario.click(botonReabrir()!);

    const aviso = await screen.findByRole('alert');
    expect(aviso).toHaveTextContent('Este pedido no existe o lo atiende otro mesero.');
    expect(within(aviso).getByRole('link', { name: 'Volver al salón' })).toBeInTheDocument();
  });
});

describe('RF-08 Salón al día (comanda)', () => {
  afterEach(() => vi.useRealTimers());

  it('Tras_enviar_se_invalidan_mesas_y_pedidos', async () => {
    conSesion();
    cartaEnElServidor();
    pedidoEnElServidor(pedido());
    alEnviar('/api/pedidos/pedido-12/detalles', pedido());
    const queryClient = crearQueryClientDePrueba();
    queryClient.setQueryData(getGetApiMesasQueryKey(), []);
    queryClient.setQueryData(getGetApiPedidosQueryKey({ Fecha: '2026-12-19' }), {
      items: [],
      pagina: 1,
      tamano: 20,
      total: 0,
    });
    renderizarApp('/salon/pedidos/pedido-12', { queryClient });
    await screen.findByRole('heading', { name: 'Pedido n.º 12' });

    await elegir('Ceviche');
    await usuario.click(botonEnviar());

    await waitFor(() => {
      expect(queryClient.getQueryState(getGetApiMesasQueryKey())?.isInvalidated).toBe(true);
      expect(
        queryClient.getQueryState(getGetApiPedidosQueryKey({ Fecha: '2026-12-19' }))?.isInvalidated,
      ).toBe(true);
    });
  });

  it('El_pedido_se_vuelve_a_pedir_cada_10_s', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    conSesion();
    cartaEnElServidor();
    const lecturas = pedidoEnElServidor(pedido());
    await abrirPedido();
    expect(lecturas.total).toBe(1);

    await vi.advanceTimersByTimeAsync(10_000);
    expect(lecturas.total).toBe(2);
  });
});

describe('RF-24 Comanda sin caja abierta', () => {
  const MOTIVO =
    'No hay ninguna caja abierta en este local. Pide que abran caja para tomar pedidos.';

  afterEach(() => vi.useRealTimers());

  function estadoCaja(abierta: boolean) {
    const s = { abierta, consultas: 0 };
    servidor.use(
      http.get(url('/api/caja/estado'), () => {
        s.consultas++;
        return HttpResponse.json({ abierta: s.abierta });
      }),
    );
    return s;
  }

  it('Sin_caja_la_comanda_conserva_los_platos_y_se_reactiva', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    conSesion();
    cartaEnElServidor();
    const caja = estadoCaja(true);
    await abrirMesaLibre();
    await elegir('Lomo saltado');
    expect(botonEnviar()).toBeEnabled();

    caja.abierta = false;
    await vi.advanceTimersByTimeAsync(15_000);
    expect(await screen.findByText(/No hay caja abierta/)).toBeInTheDocument();
    expect(botonEnviar()).toBeDisabled();
    expect(porEnviar('Lomo saltado')).toBeInTheDocument();

    caja.abierta = true;
    await vi.advanceTimersByTimeAsync(15_000);
    await waitFor(() => expect(botonEnviar()).toBeEnabled());
    expect(porEnviar('Lomo saltado')).toBeInTheDocument();
  });

  it('Si_cierran_la_caja_al_enviar_el_422_actualiza_el_aviso', async () => {
    conSesion();
    cartaEnElServidor();
    const caja = estadoCaja(true);
    const cuerpos = alEnviar('/api/pedidos', problema(422, MOTIVO));
    await abrirMesaLibre();
    await elegir('Lomo saltado');
    await waitFor(() => expect(caja.consultas).toBe(1));

    caja.abierta = false;
    await usuario.click(botonEnviar());

    expect(await screen.findByText(/No hay caja abierta/)).toBeInTheDocument(); // sin esperar los 15 s
    expect(cuerpos).toHaveLength(1);
    expect(botonEnviar()).toBeDisabled();
    expect(porEnviar('Lomo saltado')).toBeInTheDocument();
  });

  it('Un_pedido_ya_abierto_sigue_sin_consultar_la_caja', async () => {
    conSesion();
    cartaEnElServidor();
    const caja = estadoCaja(false);
    pedidoEnElServidor(pedido());
    await abrirPedido();
    await elegir('Lomo saltado');

    expect(botonEnviar()).toBeEnabled();
    expect(caja.consultas).toBe(0);
    expect(screen.queryByText(/No hay caja abierta/)).not.toBeInTheDocument();
  });
});
