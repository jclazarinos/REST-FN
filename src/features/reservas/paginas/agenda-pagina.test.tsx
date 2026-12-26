import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { delay, http, HttpResponse } from 'msw';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { MesaDto, ReservaDto } from '@/api/generado/modelos';
import { config } from '@/compartido/config';
import { INTERVALO_RELOJ } from '@/compartido/reloj';
import { iniciarSesion } from '@/features/auth';
import { crearAuth, localPrincipal, permisosDeRol } from '@/test/datos';
import { renderizarApp } from '@/test/renderizar';
import { servidor } from '@/test/servidor';
import { AHORA, mesa, reserva, urlMesas, urlReservas } from '../datos-de-prueba';

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(AHORA);
});
afterEach(() => vi.useRealTimers());

function conSesion({
  permisos = permisosDeRol.cajero as string[],
  reservasHabilitadas = true,
} = {}) {
  iniciarSesion(crearAuth({ permisos, local: { ...localPrincipal, reservasHabilitadas } }));
}

/** GET /api/reservas: sirve lo que haya en `actual` y guarda los parámetros de cada consulta. */
function enElServidor(...iniciales: ReservaDto[]) {
  const s = { actual: iniciales, consultas: [] as Record<string, string>[] };
  servidor.use(
    http.get(urlReservas, ({ request }) => {
      s.consultas.push(Object.fromEntries(new URL(request.url).searchParams));
      return HttpResponse.json(s.actual);
    }),
  );
  return s;
}

function problema(status: number, detail: string) {
  return HttpResponse.json(
    { status, title: 'Title en inglés', detail },
    { status, headers: { 'Content-Type': 'application/problem+json' } },
  );
}

/** Responde a una acción sobre res-1 y anota sus cuerpos. */
function alHacer(accion: string, ...respuestas: (() => Response)[]) {
  const cuerpos: unknown[] = [];
  servidor.use(
    http.post(`${urlReservas}/res-1/${accion}`, async ({ request }) => {
      const texto = await request.text();
      const responder = respuestas[Math.min(cuerpos.length, respuestas.length - 1)]!;
      cuerpos.push(texto ? JSON.parse(texto) : null);
      await delay(20);
      return responder();
    }),
  );
  return cuerpos;
}

/** Los dos toques llegan antes de que React vuelva a dibujar el botón desactivado. */
const dobleToque = (elemento: HTMLElement) =>
  act(() => {
    elemento.click();
    elemento.click();
  });

const tarjeta = (nombre = '20:00, Rosa Quispe') => screen.findByRole('listitem', { name: nombre });
const boton = (donde: HTMLElement, name: string) => within(donde).queryByRole('button', { name });

describe('PA-46 Agenda de reservas', () => {
  it('Lista_las_reservas_del_dia_con_sus_datos', async () => {
    conSesion();
    const s = enElServidor(
      reserva({ nota: 'Cumpleaños' }),
      reserva({
        id: 'res-2',
        cliente: 'Luis Rojas',
        clienteTelefono: null,
        mesaId: null,
        mesaNumero: null,
        personas: 1,
        estado: 'Cancelada',
        motivoCancelacion: 'Avisó por teléfono',
      }),
    );
    renderizarApp('/reservas');

    const rosa = await tarjeta();
    expect(rosa).toHaveTextContent('20:00 – 22:00');
    expect(rosa).toHaveTextContent('4 personas');
    expect(rosa).toHaveTextContent('Mesa 4');
    expect(rosa).toHaveTextContent('Pendiente');
    expect(rosa).toHaveTextContent('Cumpleaños');
    expect(
      within(rosa).getByRole('link', { name: 'Llamar a Rosa Quispe, 987654321' }),
    ).toHaveAttribute('href', 'tel:987654321');
    expect(within(rosa).getByRole('link', { name: 'Editar' })).toHaveAttribute(
      'href',
      '/reservas/res-1',
    );
    const luis = await tarjeta('20:00, Luis Rojas');
    expect(luis).toHaveTextContent('1 persona');
    expect(luis).toHaveTextContent('Sin mesa');
    expect(luis).toHaveTextContent('Motivo: Avisó por teléfono');
    expect(within(luis).queryByRole('button')).not.toBeInTheDocument(); // cerrada: no cambia
    expect(within(luis).queryByRole('link')).not.toBeInTheDocument();
    expect(s.consultas[0]).toEqual({ Fecha: '2026-12-24' });
  });

  it('El_dia_y_el_estado_van_en_la_url', async () => {
    conSesion();
    const s = enElServidor(reserva());
    const router = renderizarApp('/reservas');
    await tarjeta();
    expect(screen.queryByRole('button', { name: 'Hoy' })).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Día siguiente' }));
    expect(router.state.location.search).toBe('?fecha=2026-12-25');
    await userEvent.click(screen.getByRole('button', { name: 'Confirmadas' }));
    await waitFor(() =>
      expect(s.consultas.at(-1)).toEqual({ Fecha: '2026-12-25', Estado: 'Confirmada' }),
    );
    expect(router.state.location.search).toBe('?fecha=2026-12-25&estado=confirmadas');
    expect(screen.getByRole('link', { name: 'Nueva reserva' })).toHaveAttribute(
      'href',
      '/reservas/nueva?fecha=2026-12-25',
    );

    // Escribir el año a mano pasa por "0002": no se consulta hasta que el día existe.
    const campo = screen.getByLabelText('Día');
    fireEvent.change(campo, { target: { value: '0002-01-05' } });
    expect(campo).toHaveValue('0002-01-05');
    expect(router.state.location.search).toContain('fecha=2026-12-25');
    fireEvent.change(campo, { target: { value: '2027-01-05' } });
    expect(router.state.location.search).toContain('fecha=2027-01-05');

    await userEvent.click(screen.getByRole('button', { name: 'Hoy' }));
    expect(router.state.location.search).toBe('?estado=confirmadas');
    await userEvent.click(screen.getByRole('button', { name: 'Día anterior' }));
    expect(router.state.location.search).toContain('fecha=2026-12-23');
    // Para un día pasado no se reserva: el enlace no lo lleva.
    expect(screen.getByRole('link', { name: 'Nueva reserva' })).toHaveAttribute(
      'href',
      '/reservas/nueva',
    );
  });

  it('Accion_principal_segun_el_dia', async () => {
    conSesion();
    const manana = { fecha: '2026-12-25', inicio: '2026-12-26T01:00:00Z' };
    enElServidor(
      reserva(),
      reserva({ id: 'res-2', cliente: 'Futura', ...manana }),
      reserva({ id: 'res-3', cliente: 'Lista', estado: 'Confirmada', ...manana }),
      reserva({ id: 'res-4', cliente: 'Llegada', estado: 'Atendida', pedidoId: 'ped-9' }),
    );
    renderizarApp('/reservas');

    const hoy = await tarjeta();
    expect(boton(hoy, 'Llegó')).toBeInTheDocument();
    expect(boton(hoy, 'Confirmar')).toBeInTheDocument();
    expect(boton(hoy, 'No asistió')).not.toBeInTheDocument(); // aún no es su hora
    const futura = await tarjeta('20:00, Futura');
    expect(boton(futura, 'Llegó')).not.toBeInTheDocument(); // RN-145
    expect(boton(futura, 'Confirmar')).toBeInTheDocument();
    const lista = await tarjeta('20:00, Lista');
    expect(boton(lista, 'Confirmar')).not.toBeInTheDocument();
    expect(boton(lista, 'Cancelar')).toBeInTheDocument();
    const atendida = await tarjeta('20:00, Llegada');
    expect(within(atendida).getByRole('link', { name: 'Ver el pedido' })).toHaveAttribute(
      'href',
      '/salon/pedidos/ped-9',
    );
  });

  it('Atrasada_desde_su_hora_aunque_no_lleguen_datos_nuevos', async () => {
    vi.useRealTimers();
    vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] });
    vi.setSystemTime(new Date('2026-12-25T00:59:50Z')); // 19:59:50 en Lima
    conSesion();
    enElServidor(reserva());
    renderizarApp('/reservas');
    const t = await tarjeta();
    expect(t).not.toHaveTextContent('Atrasada');

    act(() => vi.advanceTimersByTime(INTERVALO_RELOJ));
    expect(t).toHaveTextContent('Atrasada');
    expect(boton(t, 'No asistió')).toBeInTheDocument();
    expect(within(t).queryByRole('link', { name: 'Editar' })).not.toBeInTheDocument();
  });

  it('Confirmar_y_se_actualiza', async () => {
    conSesion();
    const s = enElServidor(reserva());
    const cuerpos = alHacer('confirmar', () => {
      s.actual = [reserva({ estado: 'Confirmada' })];
      return HttpResponse.json(s.actual[0]);
    });
    renderizarApp('/reservas');
    const confirmar = boton(await tarjeta(), 'Confirmar')!;
    dobleToque(confirmar);

    expect(await screen.findByText('Reserva de Rosa Quispe confirmada.')).toBeInTheDocument();
    await waitFor(async () => expect(await tarjeta()).toHaveTextContent('Confirmada'));
    expect(cuerpos).toHaveLength(1);
  });

  it('Confirmar_una_ya_cerrada_avisa_y_recarga', async () => {
    conSesion();
    const s = enElServidor(reserva());
    alHacer('confirmar', () => {
      s.actual = [reserva({ estado: 'Cancelada' })];
      return problema(422, 'Solo se confirma una reserva pendiente (esta está Cancelada).');
    });
    renderizarApp('/reservas');
    await userEvent.click(boton(await tarjeta(), 'Confirmar')!);
    expect(await screen.findByText(/Solo se confirma una reserva pendiente/)).toBeInTheDocument();
    await waitFor(async () => expect(await tarjeta()).toHaveTextContent('Cancelada'));
  });

  it('Cancelar_con_motivo', async () => {
    conSesion();
    const s = enElServidor(reserva());
    const cuerpos = alHacer(
      'cancelar',
      () => problema(422, 'La reserva está Atendida: ya no se puede cancelar.'),
      () => {
        s.actual = [];
        return HttpResponse.json(reserva({ estado: 'Cancelada' }));
      },
    );
    renderizarApp('/reservas');
    await userEvent.click(boton(await tarjeta(), 'Cancelar')!);
    const dialogo = await screen.findByRole('alertdialog', {
      name: '¿Cancelar la reserva de Rosa Quispe?',
    });
    expect(dialogo).toHaveTextContent('24/12/2026 a las 20:00');
    await userEvent.type(within(dialogo).getByLabelText('Motivo (opcional)'), ' Viaje ');
    const cancelar = within(dialogo).getByRole('button', { name: 'Cancelar reserva' });
    dobleToque(cancelar);
    expect(await within(dialogo).findByRole('alert')).toHaveTextContent('ya no se puede cancelar');
    expect(cuerpos).toEqual([{ motivo: 'Viaje' }]);

    await userEvent.click(within(dialogo).getByRole('button', { name: 'Cancelar reserva' }));
    expect(await screen.findByText('Reserva cancelada.')).toBeInTheDocument();
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    expect(await screen.findByText('No hay reservas para ese día.')).toBeInTheDocument();
  });

  it('No_asistio_desde_la_hora', async () => {
    vi.setSystemTime(new Date('2026-12-25T01:20:00Z'));
    conSesion();
    enElServidor(reserva());
    const cuerpos = alHacer('no-asistio', () =>
      HttpResponse.json(reserva({ estado: 'NoAsistio' })),
    );
    renderizarApp('/reservas');
    await userEvent.click(boton(await tarjeta(), 'No asistió')!);
    const dialogo = await screen.findByRole('alertdialog', { name: '¿Rosa Quispe no asistió?' });
    expect(within(dialogo).queryByLabelText('Motivo (opcional)')).not.toBeInTheDocument();
    await userEvent.click(within(dialogo).getByRole('button', { name: 'No asistió' }));
    expect(await screen.findByText('Se anotó que Rosa Quispe no asistió.')).toBeInTheDocument();
    expect(cuerpos).toHaveLength(1);
  });

  it('Local_sin_reservas_avisa_y_no_ofrece_nueva', async () => {
    conSesion({ reservasHabilitadas: false });
    enElServidor(reserva());
    renderizarApp('/reservas');
    expect(boton(await tarjeta(), 'Llegó')).toBeInTheDocument(); // lo ya reservado se atiende
    expect(screen.getByRole('note')).toHaveTextContent('no tiene las reservas habilitadas');
    expect(screen.queryByRole('link', { name: 'Nueva reserva' })).not.toBeInTheDocument();
  });

  it('Sin_clientes_gestionar_no_ofrece_nueva', async () => {
    conSesion({ permisos: ['reservas.gestionar'] });
    enElServidor(reserva());
    renderizarApp('/reservas');
    await tarjeta();
    expect(screen.queryByRole('link', { name: 'Nueva reserva' })).not.toBeInTheDocument();
  });

  it('Vacio_con_y_sin_filtro', async () => {
    conSesion();
    enElServidor();
    renderizarApp('/reservas');
    expect(await screen.findByText('No hay reservas para ese día.')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Atendidas' }));
    expect(
      await screen.findByText('Ninguna reserva de ese día está en ese estado.'),
    ).toBeInTheDocument();
  });

  it('Error_muestra_reintentar', async () => {
    conSesion();
    enElServidor(reserva());
    servidor.use(http.get(urlReservas, () => problema(500, 'Falló.'), { once: true }));
    renderizarApp('/reservas');
    await userEvent.click(await screen.findByRole('button', { name: 'Reintentar' }));
    expect(await tarjeta()).toBeInTheDocument();
  });

  it('Sin_reservas_gestionar_no_entra', async () => {
    conSesion({ permisos: permisosDeRol.mesero });
    renderizarApp('/reservas');
    expect(await screen.findByText(/No tienes permiso/)).toBeInTheDocument();
  });
});

describe('PA-48 Registrar llegada', () => {
  function conMesas(...mesas: MesaDto[]) {
    const s = { actual: mesas };
    servidor.use(http.get(urlMesas, () => HttpResponse.json(s.actual)));
    return s;
  }

  async function abrir() {
    // La comanda del pedido nuevo no es de este módulo: basta con llegar a su ruta.
    servidor.use(
      http.get(`${config.apiUrl}/api/pedidos/:id`, () => problema(404, 'No está.')),
      http.get(`${config.apiUrl}/api/carta`, () => problema(404, 'No está.')),
    );
    const router = renderizarApp('/reservas');
    await userEvent.click(boton(await tarjeta(), 'Llegó')!);
    const dialogo = await screen.findByRole('alertdialog', { name: 'Llegó Rosa Quispe' });
    return { router, dialogo };
  }
  const atendida = () =>
    HttpResponse.json(reserva({ estado: 'Atendida', pedidoId: 'ped-9', version: 8 }));

  it('Llegada_con_su_mesa_abre_la_comanda_una_sola_vez', async () => {
    conSesion();
    enElServidor(reserva());
    conMesas(
      mesa(4, { proximaReserva: { inicio: '2026-12-25T01:00:00Z', personas: 4 } }),
      mesa(5, { proximaReserva: { inicio: '2026-12-25T00:30:00Z', personas: 2 } }),
    );
    const cuerpos = alHacer('llegada', atendida);
    const { router, dialogo } = await abrir();

    // Su mesa ya viene elegida y sin aviso (la reserva es la suya); la otra avisa que está reservada.
    const sentar = await within(dialogo).findByRole('button', { name: 'Sentar en la mesa 4' });
    expect(within(dialogo).getByRole('radio', { name: 'Mesa 4 4 personas' })).toBeChecked();
    expect(within(dialogo).getByRole('radio', { name: /Mesa 5/ })).toHaveTextContent(
      'Reservada 19:30',
    );
    dobleToque(sentar);
    await waitFor(() => expect(router.state.location.pathname).toBe('/salon/pedidos/ped-9'));
    expect(cuerpos).toEqual([{ mesaId: 'mesa-4' }]);
  });

  it('Mesa_ocupada_pide_elegir_otra', async () => {
    conSesion();
    enElServidor(reserva());
    conMesas(mesa(4, { ocupada: true, pedidoActivoId: 'x' }), mesa(5), mesa(6, { activa: false }));
    const cuerpos = alHacer('llegada', atendida);
    const { dialogo } = await abrir();
    expect(await within(dialogo).findByText(/La mesa 4, que tenía reservada/)).toBeInTheDocument();
    expect(within(dialogo).getByRole('button', { name: 'Elige una mesa' })).toBeDisabled();
    expect(within(dialogo).getAllByRole('radio')).toHaveLength(1);
    await userEvent.click(within(dialogo).getByRole('radio', { name: /Mesa 5/ }));
    await userEvent.click(within(dialogo).getByRole('button', { name: 'Sentar en la mesa 5' }));
    await waitFor(() => expect(cuerpos).toEqual([{ mesaId: 'mesa-5' }]));
  });

  it('Sin_mesa_pide_elegir', async () => {
    conSesion();
    enElServidor(reserva({ mesaId: null, mesaNumero: null }));
    conMesas(mesa(5));
    const { dialogo } = await abrir();
    expect(within(dialogo).getByText(/No tiene mesa reservada/)).toBeInTheDocument();
    await userEvent.click(await within(dialogo).findByRole('radio', { name: /Mesa 5/ }));
    expect(within(dialogo).getByRole('button', { name: 'Sentar en la mesa 5' })).toBeEnabled();
  });

  it('Sin_mesas_libres_lo_dice', async () => {
    conSesion();
    enElServidor(reserva());
    conMesas(mesa(4, { ocupada: true, pedidoActivoId: 'x' }));
    const { dialogo } = await abrir();
    expect(await within(dialogo).findByText(/No hay mesas libres/)).toBeInTheDocument();
  });

  it('Error_409_recarga_las_mesas_y_se_puede_elegir_otra', async () => {
    conSesion();
    enElServidor(reserva());
    const mesas = conMesas(mesa(4), mesa(5));
    const cuerpos = alHacer(
      'llegada',
      () => {
        mesas.actual = [mesa(4, { ocupada: true, pedidoActivoId: 'x' }), mesa(5)];
        return problema(409, 'La mesa 4 ya tiene un pedido abierto.');
      },
      atendida,
    );
    const { router, dialogo } = await abrir();
    await userEvent.click(
      await within(dialogo).findByRole('button', { name: 'Sentar en la mesa 4' }),
    );
    expect(await within(dialogo).findByRole('alert')).toHaveTextContent(
      'La mesa 4 ya tiene un pedido abierto.',
    );
    await waitFor(() =>
      expect(within(dialogo).queryByRole('radio', { name: /Mesa 4/ })).not.toBeInTheDocument(),
    );
    await userEvent.click(within(dialogo).getByRole('radio', { name: /Mesa 5/ }));
    await userEvent.click(within(dialogo).getByRole('button', { name: 'Sentar en la mesa 5' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/salon/pedidos/ped-9'));
    expect(cuerpos).toEqual([{ mesaId: 'mesa-4' }, { mesaId: 'mesa-5' }]);
  });

  it('Sin_pedidos_crear_no_se_ofrece', async () => {
    conSesion({ permisos: ['reservas.gestionar'] });
    enElServidor(
      reserva(),
      reserva({ id: 'res-2', cliente: 'Llegada', estado: 'Atendida', pedidoId: 'ped-9' }),
    );
    renderizarApp('/reservas');
    expect(boton(await tarjeta(), 'Llegó')).not.toBeInTheDocument();
    expect(
      within(await tarjeta('20:00, Llegada')).queryByRole('link', { name: 'Ver el pedido' }),
    ).not.toBeInTheDocument();
  });
});

describe('RF-24 Llegada sin caja abierta', () => {
  it('Sin_caja_no_se_sienta_la_reserva', async () => {
    conSesion();
    enElServidor(reserva());
    servidor.use(
      http.get(urlMesas, () => HttpResponse.json([mesa(4)])),
      http.get(`${config.apiUrl}/api/caja/estado`, () => HttpResponse.json({ abierta: false })),
    );
    renderizarApp('/reservas');
    await userEvent.click(boton(await tarjeta(), 'Llegó')!);
    const dialogo = await screen.findByRole('alertdialog', { name: 'Llegó Rosa Quispe' });

    expect(await within(dialogo).findByText(/No hay caja abierta/)).toBeInTheDocument();
    expect(
      await within(dialogo).findByRole('button', { name: 'Sentar en la mesa 4' }),
    ).toBeDisabled();
  });
});
