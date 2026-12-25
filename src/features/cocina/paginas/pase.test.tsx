import { onlineManager } from '@tanstack/react-query';
import { screen, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getGetApiMesasQueryKey } from '@/api/generado/endpoints/mesas/mesas';
import {
  getGetApiPedidosQueryKey,
  getObtenerPedidoQueryKey,
} from '@/api/generado/endpoints/pedidos/pedidos';
import type { PlatoCocinaDto } from '@/api/generado/modelos';
import { config } from '@/compartido/config';
import { iniciarSesion } from '@/features/auth';
import { crearAuth, permisosDeRol } from '@/test/datos';
import { crearQueryClientDePrueba, renderizarApp } from '@/test/renderizar';
import { servidor } from '@/test/servidor';
import { plato } from '../datos-de-prueba';

const api = config.apiUrl;
const OTRO_MESERO = { meseroId: 'usuario-luis', mesero: 'Luis Rojas' };

function conSesion(permisos: string[] = permisosDeRol.mesero) {
  iniciarSesion(crearAuth({ permisos }));
}

const listo = (id: string, cambios: Partial<PlatoCocinaDto> = {}) =>
  plato(id, { estado: 'Listo', listoEn: '2026-12-22T18:10:00Z', ...cambios });

/** El pase con estado: GET ?Estado=Listo y POST entregar, que responde el pedido. `alEntregar` reemplaza esa respuesta. */
function paseEnElServidor(
  iniciales: PlatoCocinaDto[],
  alEntregar?: (id: string) => Response | undefined | Promise<Response | undefined>,
) {
  let platos = iniciales;
  const lecturas: (string | null)[] = [];
  const entregas: string[] = [];
  servidor.use(
    http.get(`${api}/api/cocina/platos`, ({ request }) => {
      const estado = new URL(request.url).searchParams.get('Estado');
      lecturas.push(estado);
      return HttpResponse.json(platos.filter((p) => p.estado === estado));
    }),
    http.post(`${api}/api/pedidos/:id/detalles/:detalleId/entregar`, async ({ params }) => {
      const detalleId = String(params.detalleId);
      entregas.push(`${String(params.id)}/${detalleId}`);
      const propia = await alEntregar?.(detalleId);
      if (propia) return propia;
      platos = platos.filter((p) => p.id !== detalleId);
      return HttpResponse.json({ id: params.id, numero: 12 });
    }),
  );
  return {
    lecturas,
    entregas,
    cambiar: (nuevos: PlatoCocinaDto[]) => {
      platos = nuevos;
    },
  };
}

const problema = (status: number, detail?: string) =>
  HttpResponse.json({ title: 'Error', status, detail }, { status });

const abrirPase = (queryClient = crearQueryClientDePrueba()) =>
  renderizarApp('/cocina?vista=pase', { queryClient });
const enElPase = (name: string) => screen.findByRole('listitem', { name });
const boton = (name: RegExp) => screen.findByRole('button', { name });
const pausa = () => new Promise((ok) => setTimeout(ok, 80));

/** Los platos de ejemplo son del 22/12: sin fijar el día, sus tarjetas llevarían fecha (RF-19). Los temporizadores siguen reales. */
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-22T18:12:00Z') });
});
afterEach(() => {
  vi.useRealTimers();
  onlineManager.setOnline(true);
});

describe('PA-19 Pase', () => {
  it('El_pase_muestra_mesa_mesero_nota_y_hace_cuanto_esta_listo', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true, now: new Date('2026-12-22T18:13:30Z') });
    conSesion();
    const { lecturas } = paseEnElServidor([
      listo('a', { cantidad: 2, nota: 'sin cebolla' }),
      listo('b', { producto: 'Ceviche', listoEn: '2026-12-22T18:05:00Z' }),
    ]);
    abrirPase();

    const tarjeta = await enElPase('Pedido 12, Salón · Mesa 4');
    expect(within(tarjeta).getByText('Ana Torres')).toBeInTheDocument();
    const lomo = within(tarjeta).getByRole('listitem', { name: '2 × Lomo saltado' });
    expect(within(lomo).getByText('Nota: sin cebolla')).toBeInTheDocument();
    expect(within(lomo).getByText('Listo hace 3 min')).toBeInTheDocument();
    const ceviche = within(tarjeta).getByRole('listitem', { name: '1 × Ceviche' });
    expect(within(ceviche).getByText('Listo hace 8 min')).toBeInTheDocument();
    expect(new Set(lecturas)).toEqual(new Set(['Listo'])); // la cola no se consulta
  });

  it('Un_pedido_de_un_dia_anterior_muestra_su_fecha_y_la_espera_en_dias', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true, now: new Date('2026-12-23T19:28:00Z') });
    conSesion();
    paseEnElServidor([
      listo('a', { pedidoNumero: 1 }), // de ayer
      listo('b', {
        pedidoId: 'pedido-hoy',
        pedidoNumero: 1,
        creadoEn: '2026-12-23T15:00:00Z',
        listoEn: '2026-12-23T16:20:00Z',
      }),
    ]);
    abrirPase();

    const deAyer = await enElPase('Pedido 1 del 22/12, Salón · Mesa 4');
    expect(within(deAyer).getByRole('heading')).toHaveTextContent(/^#1 · 22\/12$/);
    expect(within(deAyer).getByText('Listo hace 1 día')).toBeInTheDocument();
    const deHoy = await enElPase('Pedido 1, Salón · Mesa 4');
    expect(within(deHoy).getByRole('heading')).toHaveTextContent(/^#1$/);
    expect(within(deHoy).getByText('Listo hace 3 h')).toBeInTheDocument();
  });

  it('Entregar_saca_el_plato_del_pase_e_invalida_mesas_y_pedidos', async () => {
    conSesion();
    const { entregas } = paseEnElServidor([listo('a'), listo('b', { producto: 'Ceviche' })]);
    const queryClient = crearQueryClientDePrueba();
    const mesas = [...getGetApiMesasQueryKey()]; // copia: sin el tipo de los datos, basta un valor cualquiera
    const pedidos = [...getGetApiPedidosQueryKey()];
    const detalle = [...getObtenerPedidoQueryKey('pedido-12')];
    queryClient.setQueryData(mesas, []);
    queryClient.setQueryData(pedidos, {});
    queryClient.setQueryData(detalle, { id: 'pedido-12', viejo: true });
    abrirPase(queryClient);
    (await boton(/^Entregar: 1 × Lomo saltado/)).click();

    expect(await screen.findByText('Plato entregado.')).toBeInTheDocument();
    await vi.waitFor(() => expect(screen.queryByText(/Lomo saltado/)).not.toBeInTheDocument());
    expect(await enElPase('1 × Ceviche')).toBeInTheDocument();
    expect(entregas).toEqual(['pedido-12/a']);
    expect(queryClient.getQueryState(mesas)?.isInvalidated).toBe(true);
    expect(queryClient.getQueryState(pedidos)?.isInvalidated).toBe(true);
    // la comanda abre con el pedido ya entregado, no con el que había en la caché
    expect(queryClient.getQueryData(detalle)).toEqual({ id: 'pedido-12', numero: 12 });
  });

  it('Plato_de_otro_mesero_no_ofrece_entregar_y_dice_de_quien_es', async () => {
    conSesion();
    paseEnElServidor([listo('a', OTRO_MESERO)]);
    abrirPase();

    const tarjeta = await enElPase('Pedido 12, Salón · Mesa 4');
    expect(within(tarjeta).getByText('Luis Rojas')).toBeInTheDocument();
    expect(within(tarjeta).queryByRole('button')).not.toBeInTheDocument();
  });

  it('Con_ver_todos_si_ofrece_entregar_lo_de_otro_mesero', async () => {
    conSesion(['cocina.ver', 'pedidos.crear', 'pedidos.ver_todos']);
    paseEnElServidor([listo('a', OTRO_MESERO)]);
    abrirPase();
    expect(await boton(/^Entregar/)).toBeEnabled();
  });

  it('Sin_pedidos_crear_no_ofrece_entregar', async () => {
    conSesion(['cocina.ver', 'pedidos.ver_todos']);
    paseEnElServidor([listo('a')]);
    abrirPase();
    const tarjeta = await enElPase('Pedido 12, Salón · Mesa 4');
    expect(within(tarjeta).queryByRole('button')).not.toBeInTheDocument();
  });

  it('Delivery_no_ofrece_entregar_y_dice_sale_al_despachar', async () => {
    conSesion(permisosDeRol.administradorLocal);
    paseEnElServidor([listo('a', { tipo: 'Delivery', mesaNumero: null })]);
    abrirPase();
    const tarjeta = await enElPase('Pedido 12, Delivery');
    expect(within(tarjeta).getByText('Sale al despachar')).toBeInTheDocument();
    expect(within(tarjeta).queryByRole('button')).not.toBeInTheDocument();
  });

  it('Sin_platos_listos_muestra_el_vacio', async () => {
    conSesion();
    paseEnElServidor([]);
    abrirPase();
    expect(await screen.findByText('No hay platos listos por llevar.')).toBeInTheDocument();
  });

  it('Error_muestra_reintentar', async () => {
    conSesion();
    servidor.use(http.get(`${api}/api/cocina/platos`, () => problema(500)));
    abrirPase();
    const reintentar = await boton(/^Reintentar/);
    paseEnElServidor([listo('a')]);
    reintentar.click();
    expect(await enElPase('1 × Lomo saltado')).toBeInTheDocument();
  });

  it('Doble_toque_entrega_una_sola_vez', async () => {
    conSesion();
    const { entregas } = paseEnElServidor([listo('a')]);
    abrirPase();
    const entregar = await boton(/^Entregar/);
    entregar.click();
    entregar.click();
    expect(await screen.findByText('No hay platos listos por llevar.')).toBeInTheDocument();
    expect(entregas).toHaveLength(1);
  });

  it('Una_consulta_anterior_no_devuelve_el_plato_al_pase', async () => {
    conSesion();
    paseEnElServidor([listo('a')]);
    const queryClient = crearQueryClientDePrueba();
    abrirPase(queryClient);
    const entregar = await boton(/^Entregar/);

    // Una consulta periódica sale antes de entregar y responde después, con el plato todavía Listo.
    let responder = () => {};
    let pedida = false;
    servidor.use(
      http.get(
        `${api}/api/cocina/platos`,
        async () => {
          pedida = true;
          await new Promise<void>((ok) => (responder = ok));
          return HttpResponse.json([listo('a')]);
        },
        { once: true },
      ),
    );
    void queryClient.refetchQueries({ queryKey: ['/api/cocina/platos'] });
    await vi.waitFor(() => expect(pedida).toBe(true));
    entregar.click();
    expect(await screen.findByText('No hay platos listos por llevar.')).toBeInTheDocument();
    responder();
    await pausa();
    expect(screen.queryByText(/Lomo saltado/)).not.toBeInTheDocument();
  });
});

describe('RF-18 Entregas en fila', () => {
  it('Dos_entregas_del_mismo_pedido_van_una_tras_otra', async () => {
    conSesion();
    const sueltas: (() => void)[] = [];
    const { entregas } = paseEnElServidor(
      [listo('a'), listo('b', { producto: 'Ceviche' })],
      async () => {
        await new Promise<void>((ok) => sueltas.push(ok));
        return undefined;
      },
    );
    abrirPase();
    (await boton(/^Entregar: 1 × Lomo/)).click();
    (await boton(/^Entregar: 1 × Ceviche/)).click();

    await vi.waitFor(() => expect(entregas).toHaveLength(1));
    await pausa();
    expect(entregas).toEqual(['pedido-12/a']);
    expect(await boton(/^Entregando…: 1 × Ceviche/)).toBeDisabled();
    sueltas[0]!();
    await vi.waitFor(() => expect(entregas).toHaveLength(2));
    sueltas[1]!();
    expect(await screen.findByText('No hay platos listos por llevar.')).toBeInTheDocument();
  });

  it.each([
    [409, 'La versión cambió.', 'Otra persona modificó este pedido. Se recargaron los datos.'],
    [
      422,
      'Solo se entrega un plato Listo (este está Entregado).',
      'Solo se entrega un plato Listo (este está Entregado).',
    ],
    [404, 'Pedido no encontrado.', 'Este plato ya no está disponible.'],
  ])('Error_%i_al_entregar_muestra_el_motivo_y_recarga', async (status, detail, mensaje) => {
    conSesion();
    const pase = paseEnElServidor([listo('a')], () => {
      pase.cambiar([]);
      return problema(status, detail);
    });
    abrirPase();
    (await boton(/^Entregar/)).click();

    expect(await screen.findByText(mensaje)).toBeInTheDocument();
    expect(await screen.findByText('No hay platos listos por llevar.')).toBeInTheDocument();
    expect(screen.queryByText('Plato entregado.')).not.toBeInTheDocument();
    expect(pase.entregas).toHaveLength(1);
  });

  it('Una_entrega_sin_red_avisa_y_no_se_envia_sola_al_volver', async () => {
    conSesion();
    let hayRed = false;
    const { entregas } = paseEnElServidor([listo('a')], () =>
      hayRed ? undefined : HttpResponse.error(),
    );
    abrirPase();
    const entregar = await boton(/^Entregar/);
    onlineManager.setOnline(false);
    entregar.click();
    expect(await screen.findByText(/No hay conexión con el servidor/)).toBeInTheDocument();
    const intentos = entregas.length;

    hayRed = true;
    onlineManager.setOnline(true);
    await pausa();
    expect(entregas).toHaveLength(intentos);
    expect(await boton(/^Entregar/)).toBeEnabled();
  });
});
