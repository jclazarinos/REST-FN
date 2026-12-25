import { onlineManager } from '@tanstack/react-query';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { EstadoCocina, PlatoCocinaDto } from '@/api/generado/modelos';
import { config } from '@/compartido/config';
import { iniciarSesion } from '@/features/auth';
import { crearAuth, permisosDeRol } from '@/test/datos';
import { renderizarApp } from '@/test/renderizar';
import { servidor } from '@/test/servidor';
import { PAUSA_TRAS_EMPEZAR } from '../componentes/boton-avanzar';
import { plato } from '../datos-de-prueba';

const urlPlatos = `${config.apiUrl}/api/cocina/platos`;

function conSesion(permisos: string[] = permisosDeRol.cocinero) {
  iniciarSesion(crearAuth({ permisos }));
}

/**
 * Una cocina de mentira con estado: GET lista según ?Estado= (null = la cola) y PUT avanza el plato, como el backend.
 * `alAvanzar` reemplaza la respuesta del PUT (para un error o una demora).
 */
function cocinaEnElServidor(
  iniciales: PlatoCocinaDto[],
  alAvanzar?: (id: string) => Response | undefined | Promise<Response | undefined>,
) {
  let platos = iniciales;
  const lecturas: (string | null)[] = [];
  const avances: [string, EstadoCocina][] = [];
  servidor.use(
    http.get(urlPlatos, ({ request }) => {
      const estado = new URL(request.url).searchParams.get('Estado');
      lecturas.push(estado);
      return HttpResponse.json(
        platos.filter((p) =>
          estado ? p.estado === estado : p.estado === 'Pendiente' || p.estado === 'EnPreparacion',
        ),
      );
    }),
    http.put(`${urlPlatos}/:id/estado`, async ({ params, request }) => {
      const id = String(params.id);
      const { estado } = (await request.json()) as { estado: EstadoCocina };
      avances.push([id, estado]);
      const propia = await alAvanzar?.(id);
      if (propia) return propia;
      platos = platos.map((p) => (p.id === id ? { ...p, estado } : p));
      return HttpResponse.json(platos.find((p) => p.id === id));
    }),
  );
  return {
    lecturas,
    avances,
    cambiar: (nuevos: PlatoCocinaDto[]) => {
      platos = nuevos;
    },
  };
}

const problema = (status: number, detail?: string) =>
  HttpResponse.json({ title: 'Error', status, detail }, { status });

const tarjetas = () => screen.findAllByRole('listitem', { name: /^Pedido / });
const boton = (name: RegExp) => screen.findByRole('button', { name });

/** Los platos de ejemplo son del 22/12: sin fijar el día, sus tarjetas llevarían fecha (RF-19). Los temporizadores siguen reales. */
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-22T18:12:00Z') });
});
afterEach(() => {
  vi.useRealTimers();
  onlineManager.setOnline(true);
});

describe('PA-17 Cola de cocina', () => {
  it('La_cola_muestra_los_envios_del_mas_antiguo_al_mas_nuevo', async () => {
    conSesion();
    cocinaEnElServidor([
      plato('a', { cantidad: 2, nota: 'sin cebolla' }),
      plato('b', { producto: 'Ceviche', estado: 'EnPreparacion' }),
      plato('c', {
        pedidoId: 'pedido-13',
        pedidoNumero: 13,
        tipo: 'ParaLlevar',
        mesaNumero: null,
        creadoEn: '2026-12-22T18:04:00Z',
      }),
    ]);
    renderizarApp('/cocina');

    const [primera, segunda, ...otras] = await tarjetas();
    expect(otras).toEqual([]);
    expect(primera).toHaveAccessibleName('Pedido 12, Salón · Mesa 4');
    expect(segunda).toHaveAccessibleName('Pedido 13, Para llevar');

    const lomo = within(primera!).getByRole('listitem', { name: '2 × Lomo saltado' });
    expect(within(lomo).getByText('Nota: sin cebolla')).toBeInTheDocument();
    expect(within(lomo).getByText('Pendiente')).toBeInTheDocument();
    const ceviche = within(primera!).getByRole('listitem', { name: '1 × Ceviche' });
    expect(within(ceviche).getByText('En preparación')).toBeInTheDocument();
  });

  it('Sin_vista_el_cocinero_entra_a_la_cola', async () => {
    conSesion();
    const { lecturas } = cocinaEnElServidor([]);
    renderizarApp('/cocina');
    expect(await screen.findByRole('tab', { name: 'Cola' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    await screen.findByText('No hay platos por preparar.');
    expect(new Set(lecturas)).toEqual(new Set([null]));
  });

  it('Sin_vista_el_mesero_entra_al_pase', async () => {
    conSesion(permisosDeRol.mesero);
    cocinaEnElServidor([]);
    renderizarApp('/cocina?vista=otra'); // un valor desconocido cuenta como "sin vista"
    expect(await screen.findByRole('tab', { name: 'Pase' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
  });

  it('La_vista_va_en_la_URL', async () => {
    conSesion();
    cocinaEnElServidor([]);
    const router = renderizarApp('/cocina');
    await userEvent.setup().click(await screen.findByRole('tab', { name: 'Pase' }));

    expect(router.state.location.search).toBe('?vista=pase');
    expect(screen.getByRole('tab', { name: 'Pase' })).toHaveAttribute('aria-selected', 'true');
  });

  it.each([
    ['cola', null],
    ['pase', 'Listo'],
  ])('Solo_se_pide_la_vista_abierta (%s)', async (vista, estado) => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    conSesion();
    const { lecturas } = cocinaEnElServidor([]);
    renderizarApp(`/cocina?vista=${vista}`);
    await screen.findByText(/^No hay platos/);

    await vi.advanceTimersByTimeAsync(11_000);
    expect(lecturas.length).toBeGreaterThan(1); // se repitió…
    expect(new Set(lecturas)).toEqual(new Set([estado])); // …y nunca preguntó por la otra vista
  });

  it('Sin_cocina_actualizar_la_cola_es_de_solo_lectura', async () => {
    conSesion(permisosDeRol.mesero);
    cocinaEnElServidor([plato('a')]);
    renderizarApp('/cocina?vista=cola');

    await tarjetas();
    expect(screen.getByText('Pendiente')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Empezar|Listo/ })).not.toBeInTheDocument();
  });

  it('Error_muestra_reintentar', async () => {
    conSesion();
    let falla = true;
    servidor.use(
      http.get(urlPlatos, () => (falla ? problema(500) : HttpResponse.json([plato('a')]))),
    );
    renderizarApp('/cocina');

    const reintentar = await boton(/Reintentar/);
    falla = false;
    await userEvent.setup().click(reintentar);
    expect(await tarjetas()).toHaveLength(1);
  });

  it('Error_403_sin_reintentar', async () => {
    conSesion();
    servidor.use(http.get(urlPlatos, () => problema(403)));
    renderizarApp('/cocina');

    expect(await screen.findByText('No tienes permiso para ver esta sección.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Reintentar' })).not.toBeInTheDocument();
  });

  it('Si_falla_una_recarga_los_platos_siguen_a_la_vista', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    conSesion();
    let lecturas = 0;
    servidor.use(
      http.get(urlPlatos, () =>
        ++lecturas === 1 ? HttpResponse.json([plato('a')]) : HttpResponse.error(),
      ),
    );
    renderizarApp('/cocina');
    await tarjetas();

    await vi.advanceTimersByTimeAsync(5_500);
    expect(lecturas).toBe(2);
    expect(await screen.findByText(/No hay conexión con el servidor/)).toBeInTheDocument();
    expect(await tarjetas()).toHaveLength(1);
  });
});

describe('RF-17 Tiempo de espera en la cola', () => {
  const ENVIADO = '2026-12-22T18:00:00Z';

  it('Demorado_aparece_a_los_15_min_y_no_a_los_14', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true, now: new Date('2026-12-22T18:15:10Z') });
    conSesion();
    cocinaEnElServidor([
      plato('a', { creadoEn: ENVIADO }),
      plato('b', { pedidoId: 'p-13', pedidoNumero: 13, creadoEn: '2026-12-22T18:00:40Z' }),
    ]);
    renderizarApp('/cocina');

    const [quince, catorce] = await tarjetas();
    expect(within(quince!).getByText('15 min')).toBeInTheDocument();
    expect(within(quince!).getByText('Demorado')).toBeInTheDocument();
    expect(within(catorce!).getByText('14 min')).toBeInTheDocument();
    expect(within(catorce!).queryByText('Demorado')).not.toBeInTheDocument();
  });

  it('Los_minutos_avanzan_sin_datos_nuevos', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true, now: new Date('2026-12-22T18:07:40Z') });
    conSesion();
    cocinaEnElServidor([plato('a', { creadoEn: ENVIADO })]);
    renderizarApp('/cocina');
    await screen.findByText('7 min');

    await vi.advanceTimersByTimeAsync(30_000);
    expect(screen.getByText('8 min')).toBeInTheDocument();
  });

  it('Un_reloj_atrasado_muestra_0_min', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true, now: new Date('2026-12-22T17:55:00Z') });
    conSesion();
    cocinaEnElServidor([plato('a', { creadoEn: ENVIADO })]);
    renderizarApp('/cocina');
    expect(await screen.findByText('0 min')).toBeInTheDocument();
  });
});

describe('RF-19 Fecha en pedidos de días anteriores', () => {
  it('Un_pedido_de_hoy_no_muestra_fecha', async () => {
    conSesion();
    cocinaEnElServidor([plato('a')]);
    renderizarApp('/cocina');
    const [tarjeta] = await tarjetas();
    expect(tarjeta).toHaveAccessibleName('Pedido 12, Salón · Mesa 4');
    expect(within(tarjeta!).getByRole('heading')).toHaveTextContent(/^#12$/);
  });

  it('El_cambio_de_dia_sigue_la_hora_de_Lima', async () => {
    // 04:59:40 UTC del 23 = 23:59:40 del 22 en Lima: en UTC ya cambió el día, en Lima todavía no.
    vi.useFakeTimers({ shouldAdvanceTime: true, now: new Date('2026-12-23T04:59:40Z') });
    conSesion();
    cocinaEnElServidor([plato('a', { creadoEn: '2026-12-22T18:00:00Z' })]);
    renderizarApp('/cocina');
    const [tarjeta] = await tarjetas();
    expect(within(tarjeta!).getByRole('heading')).toHaveTextContent(/^#12$/);

    await vi.advanceTimersByTimeAsync(30_000); // pasa la medianoche sin recargar
    expect(within(tarjeta!).getByRole('heading')).toHaveTextContent(/^#12 · 22\/12$/);
    expect(tarjeta).toHaveAccessibleName('Pedido 12 del 22/12, Salón · Mesa 4');
  });
});

describe('RF-20 Espera larga en la cola', () => {
  it.each([
    ['2026-12-22T21:10:00Z', 'hace 3 h'],
    ['2026-12-23T18:00:00Z', 'hace 1 día'],
    ['2026-12-24T18:00:00Z', 'hace 2 días'],
  ])('La_cola_a_las_%s_dice_%s_y_sigue_demorado', async (ahora, texto) => {
    vi.useFakeTimers({ shouldAdvanceTime: true, now: new Date(ahora) });
    conSesion();
    cocinaEnElServidor([plato('a')]);
    renderizarApp('/cocina');
    const [tarjeta] = await tarjetas();
    expect(within(tarjeta!).getByText(texto)).toBeInTheDocument();
    expect(within(tarjeta!).getByText('Demorado')).toBeInTheDocument();
  });
});

describe('PA-18 Avanzar un plato', () => {
  it('Empezar_pasa_el_plato_a_en_preparacion_y_ofrece_listo', async () => {
    conSesion();
    const { avances } = cocinaEnElServidor([plato('a')]);
    renderizarApp('/cocina');
    await userEvent.setup().click(await boton(/^Empezar/));

    expect(await screen.findByText('En preparación')).toBeInTheDocument();
    expect(await boton(/^Listo/)).toBeInTheDocument();
    expect(avances).toEqual([['a', 'EnPreparacion']]);
  });

  it('Un_plato_pendiente_no_ofrece_listo', async () => {
    conSesion();
    cocinaEnElServidor([plato('a')]);
    renderizarApp('/cocina');
    await boton(/^Empezar/);
    expect(screen.queryByRole('button', { name: /^Listo/ })).not.toBeInTheDocument();
  });

  it('Listo_saca_el_plato_de_la_cola', async () => {
    conSesion();
    const { avances } = cocinaEnElServidor([
      plato('a', { estado: 'EnPreparacion' }),
      plato('b', { producto: 'Ceviche' }),
    ]);
    renderizarApp('/cocina');
    await userEvent.setup().click(await boton(/^Listo: 1 × Lomo saltado/));

    await vi.waitFor(() => expect(screen.queryByText(/Lomo saltado/)).not.toBeInTheDocument());
    expect(await tarjetas()).toHaveLength(1); // queda el ceviche
    expect(avances).toEqual([['a', 'Listo']]);
  });

  it('La_tarjeta_sin_platos_desaparece', async () => {
    conSesion();
    cocinaEnElServidor([plato('a', { estado: 'EnPreparacion' })]);
    renderizarApp('/cocina');
    await userEvent.setup().click(await boton(/^Listo/));
    expect(await screen.findByText('No hay platos por preparar.')).toBeInTheDocument();
  });

  it('Doble_toque_envia_un_solo_cambio', async () => {
    conSesion();
    const { avances } = cocinaEnElServidor([plato('a')]);
    renderizarApp('/cocina');
    const empezar = await boton(/^Empezar/);
    empezar.click();
    empezar.click(); // antes de que React desactive el botón

    await screen.findByText('En preparación');
    expect(avances).toEqual([['a', 'EnPreparacion']]);
  });

  it('Un_segundo_toque_no_pulsa_el_listo_recien_aparecido', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    conSesion();
    const { avances } = cocinaEnElServidor([plato('a')]);
    renderizarApp('/cocina');
    (await boton(/^Empezar/)).click();

    const listo = await boton(/^Listo/);
    listo.click(); // el dedo sigue ahí: el botón cambió de "Empezar" a "Listo" en el mismo sitio
    await vi.advanceTimersByTimeAsync(PAUSA_TRAS_EMPEZAR - 500);
    expect(listo).toBeDisabled();
    expect(avances).toHaveLength(1);

    await vi.advanceTimersByTimeAsync(600);
    await vi.waitFor(() => expect(listo).toBeEnabled());
    listo.click();
    await vi.waitFor(() => expect(avances).toHaveLength(2));
  });

  it('Una_consulta_anterior_no_devuelve_el_plato_a_su_estado_viejo', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    conSesion();
    let lecturas = 0;
    let soltar = () => {};
    servidor.use(
      http.get(urlPlatos, async () => {
        // La segunda lectura (la periódica) leyó la BD antes del cambio y responde tarde.
        if (++lecturas === 2) await new Promise<void>((ok) => (soltar = ok));
        return HttpResponse.json([plato('a')]);
      }),
      http.put(`${urlPlatos}/a/estado`, () =>
        HttpResponse.json(plato('a', { estado: 'EnPreparacion' })),
      ),
    );
    renderizarApp('/cocina');
    const empezar = await boton(/^Empezar/);
    await vi.advanceTimersByTimeAsync(5_000);
    await vi.waitFor(() => expect(lecturas).toBe(2));

    empezar.click();
    await screen.findByText('En preparación');
    soltar();
    await vi.advanceTimersByTimeAsync(500);
    expect(screen.getByText('En preparación')).toBeInTheDocument();
  });
});

describe('RF-18 Avances en fila', () => {
  /** Cada PUT queda esperando hasta soltarlo: así se ve cuántos viajan a la vez. */
  function avancesRetenidos(platos: PlatoCocinaDto[]) {
    const sueltas: (() => void)[] = [];
    const cocina = cocinaEnElServidor(platos, async () => {
      await new Promise<void>((ok) => sueltas.push(ok));
      return undefined;
    });
    return { ...cocina, soltar: (i: number) => sueltas[i]!() };
  }
  const pausa = () => new Promise((ok) => setTimeout(ok, 80));

  it('Dos_platos_del_mismo_pedido_se_envian_uno_tras_otro', async () => {
    conSesion();
    const { avances, soltar } = avancesRetenidos([
      plato('a'),
      plato('b', { producto: 'Ceviche', creadoEn: '2026-12-22T18:05:00Z' }), // otro envío, mismo pedido
    ]);
    renderizarApp('/cocina');
    (await boton(/^Empezar: 1 × Lomo/)).click();
    (await boton(/^Empezar: 1 × Ceviche/)).click();

    await vi.waitFor(() => expect(avances).toHaveLength(1));
    await pausa();
    expect(avances).toEqual([['a', 'EnPreparacion']]); // el segundo espera su turno…
    expect(await boton(/^Empezando…: 1 × Ceviche/)).toBeDisabled(); // …y se nota
    soltar(0);
    await vi.waitFor(() => expect(avances).toHaveLength(2));
    soltar(1);
    await vi.waitFor(() => expect(screen.getAllByText('En preparación')).toHaveLength(2));
  });

  it('Platos_de_pedidos_distintos_van_en_paralelo', async () => {
    conSesion();
    const { avances, soltar } = avancesRetenidos([
      plato('a'),
      plato('b', { producto: 'Ceviche', pedidoId: 'pedido-13', pedidoNumero: 13 }),
    ]);
    renderizarApp('/cocina');
    (await boton(/^Empezar: 1 × Lomo/)).click();
    (await boton(/^Empezar: 1 × Ceviche/)).click();

    await vi.waitFor(() => expect(avances).toHaveLength(2)); // ninguno espera al otro
    soltar(0);
    soltar(1);
    await vi.waitFor(() => expect(screen.getAllByText('En preparación')).toHaveLength(2));
  });

  it.each([
    [409, 'La versión cambió.', 'Otra persona modificó este pedido. Se recargaron los datos.'],
    [
      422,
      'El plato está cancelado: ya no se prepara.',
      'El plato está cancelado: ya no se prepara.',
    ],
    [404, 'Plato no encontrado.', 'Este plato ya no está disponible.'],
  ])('Error_%i_muestra_el_motivo_y_recarga', async (status, detail, mensaje) => {
    conSesion();
    const cocina = cocinaEnElServidor([plato('a')], () => {
      cocina.cambiar([]); // lo que otra persona hizo mientras tanto
      return problema(status, detail);
    });
    renderizarApp('/cocina');
    (await boton(/^Empezar/)).click();

    expect(await screen.findByText(mensaje)).toBeInTheDocument();
    expect(await screen.findByText('No hay platos por preparar.')).toBeInTheDocument();
    expect(cocina.avances).toHaveLength(1); // nunca se reintenta solo
  });

  it('Sin_conexion_avisa_y_reactiva_el_boton_sin_reintentar', async () => {
    conSesion();
    const { avances } = cocinaEnElServidor([plato('a')], () => HttpResponse.error());
    renderizarApp('/cocina');
    (await boton(/^Empezar/)).click();

    expect(await screen.findByText(/No hay conexión con el servidor/)).toBeInTheDocument();
    expect(await boton(/^Empezar/)).toBeEnabled();
    await pausa();
    expect(avances).toHaveLength(1);
  });

  it('Un_toque_sin_red_no_se_envia_solo_al_volver_la_conexion', async () => {
    conSesion();
    let hayRed = false;
    const { avances } = cocinaEnElServidor([plato('a')], () =>
      hayRed ? undefined : HttpResponse.error(),
    );
    renderizarApp('/cocina');
    const empezar = await boton(/^Empezar/);
    onlineManager.setOnline(false); // el navegador sabe que no hay red
    empezar.click();
    expect(await screen.findByText(/No hay conexión con el servidor/)).toBeInTheDocument();
    const intentos = avances.length;

    hayRed = true;
    onlineManager.setOnline(true);
    await pausa();
    expect(avances).toHaveLength(intentos);
    expect(screen.getByText('Pendiente')).toBeInTheDocument();
  });
});
