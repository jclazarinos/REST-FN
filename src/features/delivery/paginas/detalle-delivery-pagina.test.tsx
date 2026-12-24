import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import type { PedidoDto } from '@/api/generado/modelos';
import { config } from '@/compartido/config';
import { iniciarSesion } from '@/features/auth';
import { crearAuth, permisosDeRol } from '@/test/datos';
import { crearQueryClientDePrueba, renderizarApp } from '@/test/renderizar';
import { servidor } from '@/test/servidor';
import { delivery } from '../datos-de-prueba';

const url = (ruta: string) => `${config.apiUrl}${ruta}`;
const ID_ANA = '0193c0de-0000-7000-8000-0000000000aa'; // la usuaria de crearAuth()

function problema(status: number, cuerpo: object = {}) {
  return HttpResponse.json(
    { status, title: 'Title en inglés', ...cuerpo },
    { status, headers: { 'Content-Type': 'application/problem+json' } },
  );
}

async function abrir(
  pedidos: PedidoDto[] = [delivery()],
  permisos: string[] = permisosDeRol.administradorLocal,
) {
  iniciarSesion(crearAuth({ permisos }));
  const lecturas = { total: 0 };
  servidor.use(
    http.get(url('/api/delivery/pedido-9'), () =>
      HttpResponse.json(pedidos[Math.min(lecturas.total++, pedidos.length - 1)]!),
    ),
  );
  const queryClient = crearQueryClientDePrueba();
  renderizarApp('/delivery/pedido-9', { queryClient });
  await screen.findByRole('heading', { name: 'Delivery n.º 9' });
  return { lecturas, queryClient };
}

function alEnviar(metodo: 'post' | 'put', ruta: string, respuesta: () => Response) {
  const cuerpos: unknown[] = [];
  servidor.use(
    http[metodo](url(ruta), async ({ request }) => {
      cuerpos.push(await request.json().catch(() => undefined));
      return respuesta();
    }),
  );
  return cuerpos;
}

const zona = (nombre: string) => within(screen.getByRole('region', { name: nombre }));
const boton = (nombre: string) => screen.queryByRole('button', { name: nombre });

describe('PA-22 Detalle del delivery', () => {
  it('Muestra_platos_entrega_y_cobro_por_separado', async () => {
    await abrir([
      delivery({ estado: 'Pagado' }, { estado: 'EnCamino', despachadoEn: '2026-12-24T18:40:00Z' }),
    ]);

    expect(zona('Entrega').getByText('En camino')).toBeInTheDocument();
    expect(zona('Cobro').getByText('Pagado')).toBeInTheDocument();
    expect(zona('Entrega').getByText('24/12/2026 13:40 con InDrive')).toBeInTheDocument();
    expect(zona('Entrega').getByText('Puerta verde')).toBeInTheDocument();
    expect(
      zona('Entrega').getByRole('link', { name: 'Llamar a Carla Vega, 987 654 321' }),
    ).toHaveAttribute('href', 'tel:987654321');
    const plato = within(screen.getByRole('listitem', { name: '2 × Lomo saltado' }));
    expect(plato.getByText('Listo')).toBeInTheDocument();
    expect(plato.queryByRole('button')).not.toBeInTheDocument(); // salen todos al despachar (RN-76)
  });

  it('Un_plato_que_salio_dice_despachado_y_no_entregado', async () => {
    const [plato] = delivery().detalles;
    await abrir([
      delivery({ detalles: [{ ...plato!, estadoCocina: 'Entregado' }] }, { estado: 'Fallido' }),
    ]);

    const fila = within(screen.getByRole('listitem', { name: '2 × Lomo saltado' }));
    expect(fila.getByText('Despachado')).toBeInTheDocument();
    expect(screen.queryByText('Entregado')).not.toBeInTheDocument();
  });

  it('Corregir_datos_guarda_y_los_muestra', async () => {
    const corregido = delivery({}, { direccion: 'Av. Benavides 10', referencia: null });
    const cuerpos = alEnviar('put', '/api/delivery/pedido-9/entrega', () =>
      HttpResponse.json(corregido),
    );
    await abrir([delivery(), corregido]);

    await userEvent.click(boton('Corregir datos')!);
    const d = within(await screen.findByRole('alertdialog'));
    expect(d.getByLabelText('Nombre')).toHaveValue('Carla Vega');
    await userEvent.clear(d.getByLabelText('Dirección'));
    await userEvent.type(d.getByLabelText('Dirección'), 'Av. Benavides 10');
    await userEvent.clear(d.getByLabelText('Referencia (opcional)'));
    await userEvent.click(d.getByRole('button', { name: 'Guardar datos' }));

    expect(await screen.findByText('Datos de la entrega corregidos.')).toBeInTheDocument();
    expect(cuerpos).toEqual([
      {
        direccion: 'Av. Benavides 10',
        referencia: null,
        nombreContacto: 'Carla Vega',
        telefonoContacto: '987 654 321',
      },
    ]);
    expect(zona('Entrega').getByText('Av. Benavides 10')).toBeInTheDocument();
  });

  it('Corregir_marca_el_400_en_su_campo_sin_cerrar', async () => {
    alEnviar('put', '/api/delivery/pedido-9/entrega', () =>
      problema(400, { errors: { Direccion: ['Dirección no válida.'] } }),
    );
    await abrir();
    await userEvent.click(boton('Corregir datos')!);
    const d = within(await screen.findByRole('alertdialog'));

    await userEvent.click(d.getByRole('button', { name: 'Guardar datos' }));

    expect(await d.findByText('Dirección no válida.')).toBeInTheDocument();
  });

  it.each(['EnCamino', 'Entregado', 'Fallido', 'Cancelada'] as const)(
    'Corregir_datos_solo_con_la_entrega_pendiente (%s)',
    async (estado) => {
      await abrir([delivery({}, { estado })]);

      expect(boton('Corregir datos')).not.toBeInTheDocument();
    },
  );

  it('Pasar_a_cobro_pide_la_cuenta', async () => {
    const porCobrar = delivery({ estado: 'PorCobrar' });
    const cuerpos = alEnviar('post', '/api/pedidos/pedido-9/pedir-cuenta', () =>
      HttpResponse.json(porCobrar),
    );
    await abrir([delivery(), porCobrar], permisosDeRol.cajero);

    await userEvent.click(boton('Pasar a cobro')!);
    const d = within(await screen.findByRole('alertdialog'));
    await userEvent.click(d.getByRole('button', { name: 'Pasar a cobro' }));

    expect(await screen.findByText('El pedido ya está en Por cobrar.')).toBeInTheDocument();
    expect(cuerpos).toHaveLength(1);
    expect(zona('Cobro').getByRole('link', { name: 'Ver cobro' })).toHaveAttribute(
      'href',
      '/caja/pedidos/pedido-9',
    );
    expect(boton('Pasar a cobro')).not.toBeInTheDocument();
    expect(zona('Entrega').getByText('Por despachar')).toBeInTheDocument(); // la entrega no cambia
  });

  it('Sin_pedidos_crear_no_ofrece_pasar_a_cobro', async () => {
    await abrir([delivery()], ['delivery.gestionar', 'pedidos.ver_todos']);

    expect(boton('Pasar a cobro')).not.toBeInTheDocument();
  });

  it.each([
    ['ajeno', 'otro-cajero', false],
    ['propio', ID_ANA, true],
  ])('Sin_ver_todos_un_delivery_%s_se_cobra_y_cancela: %s %s', async (_, meseroId, ofrece) => {
    // /api/pedidos solo alcanza lo propio sin pedidos.ver_todos (RN-32): con uno ajeno respondería 404.
    await abrir(
      [delivery({ meseroId })],
      ['delivery.gestionar', 'pedidos.crear', 'pedidos.cancelar'],
    );

    expect(!!boton('Pasar a cobro')).toBe(ofrece);
    expect(!!boton('Cancelar pedido')).toBe(ofrece);
    expect(boton('Corregir datos')).toBeInTheDocument(); // esto va por /api/delivery: de todo el local (RN-80)
  });

  it('Cancelar_con_motivo', async () => {
    const cancelado = delivery({ estado: 'Cancelado' }, { estado: 'Cancelada' });
    const cuerpos = alEnviar('post', '/api/pedidos/pedido-9/cancelar', () =>
      HttpResponse.json(cancelado),
    );
    await abrir([delivery(), cancelado]);

    await userEvent.click(boton('Cancelar pedido')!);
    const d = within(await screen.findByRole('alertdialog'));
    expect(d.getByRole('button', { name: 'Cancelar pedido' })).toBeDisabled();
    await userEvent.type(d.getByLabelText('Motivo'), 'Cliente se arrepintió');
    await userEvent.click(d.getByRole('button', { name: 'Cancelar pedido' }));

    expect(await screen.findByText('Delivery n.º 9 cancelado.')).toBeInTheDocument();
    expect(cuerpos).toEqual([{ motivo: 'Cliente se arrepintió' }]);
    expect(boton('Cancelar pedido')).not.toBeInTheDocument();
  });

  it.each([
    ['Pendiente', 'Abierto', true],
    ['Fallido', 'PorCobrar', true],
    ['EnCamino', 'Abierto', false],
    ['Entregado', 'PorCobrar', false],
    ['Fallido', 'Pagado', false],
  ] as const)('Cancelar_con_entrega_%s_y_pedido_%s: %s', async (estado, pedido, ofrece) => {
    await abrir([delivery({ estado: pedido }, { estado })]);

    expect(!!boton('Cancelar pedido')).toBe(ofrece);
  });

  it('Sin_pedidos_cancelar_no_aparece', async () => {
    await abrir([delivery()], permisosDeRol.cajero);

    expect(boton('Cancelar pedido')).not.toBeInTheDocument();
  });

  it('Error_404_vuelve_al_panel', async () => {
    iniciarSesion(crearAuth({ permisos: permisosDeRol.cajero }));
    servidor.use(http.get(url('/api/delivery/pedido-9'), () => problema(404)));
    renderizarApp('/delivery/pedido-9');

    const aviso = await screen.findByRole('alert');
    expect(aviso).toHaveTextContent('Este delivery no existe en este local.');
    expect(within(aviso).getByRole('link', { name: 'Ir al panel' })).toHaveAttribute(
      'href',
      '/delivery',
    );
  });
});

describe('PA-23 Despachar', () => {
  const RUTA = '/api/delivery/pedido-9/despachar';
  const enCamino = () => delivery({}, { estado: 'EnCamino', costoEnvio: 8.5 });

  async function abrirDespacho() {
    await userEvent.click(boton('Despachar')!);
    return within(await screen.findByRole('alertdialog', { name: 'Despachar el delivery n.º 9' }));
  }

  it('Despachar_envia_proveedor_y_costo', async () => {
    const cuerpos = alEnviar('post', RUTA, () => HttpResponse.json(enCamino()));
    await abrir([delivery(), enCamino()], permisosDeRol.cajero);

    const d = await abrirDespacho();
    expect(d.getByLabelText('Lo lleva')).toHaveValue('InDrive');
    await userEvent.clear(d.getByLabelText('Lo lleva'));
    await userEvent.type(d.getByLabelText('Lo lleva'), 'Moto propia');
    await userEvent.type(d.getByLabelText('Costo de envío (opcional)'), '8,5');
    await userEvent.click(d.getByRole('button', { name: 'Despachar' }));

    expect(await screen.findByText('Delivery n.º 9 en camino.')).toBeInTheDocument();
    expect(cuerpos).toEqual([{ proveedor: 'Moto propia', costoEnvio: 8.5 }]);
    expect(zona('Entrega').getByText('En camino')).toBeInTheDocument();
    expect(boton('Despachar')).not.toBeInTheDocument();
  });

  it('El_costo_es_opcional', async () => {
    const cuerpos = alEnviar('post', RUTA, () => HttpResponse.json(enCamino()));
    await abrir([delivery(), enCamino()]);

    const d = await abrirDespacho();
    await userEvent.click(d.getByRole('button', { name: 'Despachar' }));

    await waitFor(() => expect(cuerpos).toEqual([{ proveedor: 'InDrive', costoEnvio: null }]));
  });

  it('Un_costo_mal_escrito_o_sin_proveedor_no_se_envia', async () => {
    const cuerpos = alEnviar('post', RUTA, () => HttpResponse.json(enCamino()));
    await abrir();

    const d = await abrirDespacho();
    await userEvent.clear(d.getByLabelText('Lo lleva'));
    await userEvent.type(d.getByLabelText('Costo de envío (opcional)'), 'ocho');
    await userEvent.click(d.getByRole('button', { name: 'Despachar' }));

    expect(await d.findByText(/^Escribe un monto válido/)).toBeInTheDocument();
    expect(d.getByText('Escribe quién lo lleva.')).toBeInTheDocument();
    expect(cuerpos).toHaveLength(0);
  });

  it('Con_platos_en_cocina_no_se_despacha_y_dice_cuantos_faltan', async () => {
    const [plato] = delivery().detalles;
    await abrir([
      delivery({
        detalles: [
          { ...plato!, id: 'a', estadoCocina: 'Pendiente' },
          { ...plato!, id: 'b', estadoCocina: 'EnPreparacion' },
          { ...plato!, id: 'c', estadoCocina: 'Listo' },
        ],
      }),
    ]);

    expect(boton('Despachar')).toBeDisabled();
    expect(zona('Entrega').getByText('Faltan 2 platos por salir de cocina.')).toBeInTheDocument();
  });

  it('Sin_platos_no_hay_nada_que_despachar', async () => {
    const [plato] = delivery().detalles;
    await abrir([delivery({ detalles: [{ ...plato!, estadoCocina: 'Cancelado' }] })]);

    expect(boton('Despachar')).toBeDisabled();
    expect(screen.getByText('Sin platos no hay nada que despachar.')).toBeInTheDocument();
  });

  it('Error_422_muestra_el_motivo_y_recarga', async () => {
    const motivo = 'Falta 1 plato por salir de cocina.';
    alEnviar('post', RUTA, () => problema(422, { detail: motivo }));
    const { lecturas } = await abrir();

    const d = await abrirDespacho();
    await userEvent.click(d.getByRole('button', { name: 'Despachar' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(motivo);
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    await waitFor(() => expect(lecturas.total).toBeGreaterThan(1));
  });

  it('Sin_red_conserva_lo_escrito_para_repetir', async () => {
    alEnviar('post', RUTA, () => HttpResponse.error());
    await abrir();

    const d = await abrirDespacho();
    await userEvent.type(d.getByLabelText('Costo de envío (opcional)'), '8');
    await userEvent.click(d.getByRole('button', { name: 'Despachar' }));

    expect(await d.findByRole('alert')).toHaveTextContent('No hay conexión');
    expect(d.getByLabelText('Costo de envío (opcional)')).toHaveValue('8');
  });
});

describe('PA-24 Entregado o fallido', () => {
  const enCamino = () => delivery({}, { estado: 'EnCamino' });

  it('Entregado_confirma_y_cierra_la_entrega', async () => {
    const entregado = delivery({}, { estado: 'Entregado', entregadoEn: '2026-12-24T19:10:00Z' });
    const cuerpos = alEnviar('post', '/api/delivery/pedido-9/entregado', () =>
      HttpResponse.json(entregado),
    );
    await abrir([enCamino(), entregado], permisosDeRol.cajero);

    await userEvent.click(boton('Entregado')!);
    const d = within(
      await screen.findByRole('alertdialog', { name: '¿El delivery n.º 9 llegó a Carla Vega?' }),
    );
    expect(cuerpos).toHaveLength(0); // es definitivo: nada sale sin confirmar
    await userEvent.click(d.getByRole('button', { name: 'Sí, entregado' }));

    expect(await screen.findByText('Delivery n.º 9 entregado.')).toBeInTheDocument();
    expect(cuerpos).toHaveLength(1);
    expect(zona('Entrega').getByText('24/12/2026 14:10')).toBeInTheDocument();
    expect(zona('Cobro').getByText('Sin cobrar')).toBeInTheDocument(); // el cobro no cambia
    expect(boton('No se pudo entregar')).not.toBeInTheDocument();
  });

  it('Fallido_exige_motivo_y_despues_se_puede_cancelar', async () => {
    const fallido = delivery({}, { estado: 'Fallido', motivoFallo: 'Nadie abrió' });
    const cuerpos = alEnviar('post', '/api/delivery/pedido-9/fallido', () =>
      HttpResponse.json(fallido),
    );
    await abrir([enCamino(), fallido]);
    expect(boton('Cancelar pedido')).not.toBeInTheDocument();

    await userEvent.click(boton('No se pudo entregar')!);
    const d = within(await screen.findByRole('alertdialog'));
    const marcar = d.getByRole('button', { name: 'Marcar como no entregado' });
    expect(marcar).toBeDisabled();
    await userEvent.type(d.getByLabelText('Motivo'), 'Nadie abrió');
    await userEvent.click(marcar);

    expect(await screen.findByText('Delivery n.º 9: no se entregó.')).toBeInTheDocument();
    expect(cuerpos).toEqual([{ motivo: 'Nadie abrió' }]);
    expect(zona('Entrega').getByText('Nadie abrió')).toBeInTheDocument();
    expect(boton('Cancelar pedido')).toBeInTheDocument();
  });

  it.each(['Pendiente', 'Entregado', 'Fallido', 'Cancelada'] as const)(
    'Solo_en_camino_se_cierra_la_entrega (%s)',
    async (estado) => {
      await abrir([delivery({}, { estado })]);

      expect(boton('Entregado')).not.toBeInTheDocument();
      expect(boton('No se pudo entregar')).not.toBeInTheDocument();
    },
  );

  it('Error_422_muestra_que_otro_ya_la_cerro', async () => {
    const motivo = 'No se puede confirmar una entrega Fallido: debe estar EnCamino.';
    alEnviar('post', '/api/delivery/pedido-9/entregado', () => problema(422, { detail: motivo }));
    await abrir([enCamino(), delivery({}, { estado: 'Fallido' })]);

    await userEvent.click(boton('Entregado')!);
    const d = within(await screen.findByRole('alertdialog'));
    await userEvent.click(d.getByRole('button', { name: 'Sí, entregado' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(motivo);
    expect(await zona('Entrega').findByText('No se entregó')).toBeInTheDocument();
  });
});

describe('RF-22 El envío no se suma', () => {
  it('El_envio_se_muestra_aparte_y_no_cambia_el_total', async () => {
    await abrir([delivery({}, { costoEnvio: 8 })]);

    expect(screen.getByText('Envío S/ 8.00, lo cobra el repartidor.')).toBeInTheDocument();
    expect(screen.getByText('Total').nextSibling).toHaveTextContent('S/ 64.00');
  });

  it('Sin_costo_no_se_menciona', async () => {
    await abrir();

    expect(screen.queryByText(/^Envío/)).not.toBeInTheDocument();
  });
});

describe('RF-21 Conflictos del delivery', () => {
  it.each([
    [409, 'Otra persona modificó este pedido. Se recargaron los datos.'],
    [422, 'No se puede corregir una entrega EnCamino: debe estar Pendiente.'],
  ])('Error_%s_recarga_y_avisa', async (status, texto) => {
    alEnviar('put', '/api/delivery/pedido-9/entrega', () =>
      problema(status, { detail: status === 422 ? texto : 'Detalle del backend.' }),
    );
    const { lecturas } = await abrir([delivery(), delivery({}, { estado: 'EnCamino' })]);
    await userEvent.click(boton('Corregir datos')!);
    const d = within(await screen.findByRole('alertdialog'));

    await userEvent.click(d.getByRole('button', { name: 'Guardar datos' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(texto);
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    await waitFor(() => expect(lecturas.total).toBeGreaterThan(1));
    expect(await zona('Entrega').findByText('En camino')).toBeInTheDocument();
  });

  it('Una_recarga_fallida_no_borra_el_detalle', async () => {
    const { queryClient } = await abrir();
    servidor.use(
      http.get(url('/api/delivery/pedido-9'), () => new HttpResponse(null, { status: 500 })),
    );

    await queryClient.invalidateQueries();

    await waitFor(() => expect(document.querySelector('[data-sonner-toast]')).not.toBeNull());
    expect(screen.getByRole('heading', { name: 'Delivery n.º 9' })).toBeInTheDocument();
  });
});
