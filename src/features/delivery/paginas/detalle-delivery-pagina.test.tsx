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
