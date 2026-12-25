import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { delay, http, HttpResponse } from 'msw';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ClienteDto, MesaDto, ReservaDto } from '@/api/generado/modelos';
import { config } from '@/compartido/config';
import { iniciarSesion } from '@/features/auth';
import { crearAuth, localPrincipal, permisosDeRol } from '@/test/datos';
import { renderizarApp } from '@/test/renderizar';
import { servidor } from '@/test/servidor';
import { AHORA, mesa, reserva, urlMesas, urlReservas } from '../datos-de-prueba';

const urlClientes = `${config.apiUrl}/api/clientes`;
const url = `${urlReservas}/res-1`;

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

const rosa = {
  id: 'cli-1',
  tipo: 'Cliente',
  tipoDoc: 'DNI',
  numDoc: '12345678',
  nombres: 'Rosa Quispe',
  telefono: '987654321',
} as ClienteDto;

/** Lo que consulta el formulario: las mesas, las reservas del día y los clientes que coinciden. */
function enElServidor({
  mesas = [mesa(4), mesa(5, { capacidad: 2, zona: 'Terraza' })],
  delDia = [] as ReservaDto[],
  clientes = [rosa],
}: { mesas?: MesaDto[]; delDia?: ReservaDto[]; clientes?: ClienteDto[] } = {}) {
  const fechas: (string | null)[] = [];
  servidor.use(
    http.get(urlMesas, () => HttpResponse.json(mesas)),
    http.get(urlReservas, ({ request }) => {
      fechas.push(new URL(request.url).searchParams.get('Fecha'));
      return HttpResponse.json(delDia);
    }),
    http.get(urlClientes, () =>
      HttpResponse.json({ items: clientes, pagina: 1, tamano: 5, total: clientes.length }),
    ),
  );
  return fechas;
}

function problema(status: number, cuerpo: Record<string, unknown> = {}) {
  return HttpResponse.json(
    { status, title: 'Title en inglés', ...cuerpo },
    { status, headers: { 'Content-Type': 'application/problem+json' } },
  );
}
const ok = (r: ReservaDto) => () => HttpResponse.json(r);

/** Responde, en orden, a cada escritura y anota sus cuerpos. */
function alEnviar(metodo: 'post' | 'put', ruta: string, ...respuestas: (() => Response)[]) {
  const cuerpos: unknown[] = [];
  servidor.use(
    http[metodo](ruta, async ({ request }) => {
      const responder = respuestas[Math.min(cuerpos.length, respuestas.length - 1)]!;
      cuerpos.push(await request.json());
      await delay(20);
      return responder();
    }),
  );
  return cuerpos;
}

async function abrirNueva(ruta = '/reservas/nueva') {
  const router = renderizarApp(ruta);
  await screen.findByRole('heading', { name: 'Nueva reserva' });
  await screen.findByRole('option', { name: /^Mesa 4/ });
  return router;
}

async function abrir(inicial: ReservaDto) {
  const servida = { actual: inicial };
  servidor.use(http.get(url, () => HttpResponse.json(servida.actual)));
  const router = renderizarApp('/reservas/res-1');
  await screen.findByRole('heading', { name: `Reserva de ${inicial.cliente}` });
  return { servida, router };
}

const poner = (etiqueta: string, value: string) =>
  fireEvent.change(screen.getByLabelText(etiqueta), { target: { value } });
const campoMesa = () => screen.getByLabelText('Mesa');
const elegirMesa = (id: string) => userEvent.selectOptions(campoMesa(), id);
const boton = (name: string) => screen.getByRole('button', { name });

async function elegirARosa() {
  await userEvent.type(screen.getByLabelText(/^Buscar por nombre/), 'rosa');
  await userEvent.click(await screen.findByRole('button', { name: 'Elegir a Rosa Quispe' }));
}

async function llenar() {
  await elegirARosa();
  poner('Hora', '20:00');
  poner('Personas', '4');
}

describe('PA-47 Nueva reserva', () => {
  it('Crear_envia_la_reserva', async () => {
    conSesion();
    const fechas = enElServidor();
    const cuerpos = alEnviar('post', urlReservas, () =>
      HttpResponse.json(reserva({ fecha: '2026-12-26' }), { status: 201 }),
    );
    const router = await abrirNueva('/reservas/nueva?fecha=2026-12-26');
    expect(screen.getByLabelText('Día')).toHaveValue('2026-12-26');
    await llenar();
    await elegirMesa('mesa-4');
    await userEvent.type(screen.getByLabelText('Nota (opcional)'), ' Ventana ');
    await userEvent.click(boton('Reservar'));

    expect(await screen.findByText('Reserva de Rosa Quispe registrada.')).toBeInTheDocument();
    expect(cuerpos).toEqual([
      {
        clienteId: 'cli-1',
        fecha: '2026-12-26',
        hora: '20:00',
        personas: 4,
        mesaId: 'mesa-4',
        duracionMinutos: null, // la habitual la pone el backend
        nota: 'Ventana',
      },
    ]);
    expect(router.state.location.pathname + router.state.location.search).toBe(
      '/reservas?fecha=2026-12-26',
    );
    expect(fechas).toContain('2026-12-26');
  });

  it('Sin_mesa_y_con_duracion_propia_hoy', async () => {
    conSesion();
    enElServidor();
    const cuerpos = alEnviar('post', urlReservas, () =>
      HttpResponse.json(reserva(), { status: 201 }),
    );
    // Un día pasado en la URL empieza en hoy.
    const router = await abrirNueva('/reservas/nueva?fecha=2026-12-01');
    expect(screen.getByLabelText('Día')).toHaveValue('2026-12-24');
    await llenar();
    await userEvent.selectOptions(screen.getByLabelText('Duración'), '1 h 30 min');
    await userEvent.click(boton('Reservar'));
    await waitFor(() => expect(cuerpos).toHaveLength(1));
    expect(cuerpos[0]).toMatchObject({ mesaId: null, duracionMinutos: 90, nota: null });
    await waitFor(() => expect(router.state.location.pathname).toBe('/reservas'));
    expect(router.state.location.search).toBe('');
  });

  it('Crear_cliente_ahi_mismo', async () => {
    conSesion();
    enElServidor({ clientes: [] });
    const nuevos = alEnviar(
      'post',
      urlClientes,
      () => problema(422, { detail: 'No se pudo registrar.' }),
      () => HttpResponse.json({ ...rosa, telefono: null }, { status: 201 }),
    );
    const reservas = alEnviar('post', urlReservas, ok(reserva()));
    await abrirNueva();
    await userEvent.type(screen.getByLabelText(/^Buscar por nombre/), 'rosa{Enter}');
    expect(await screen.findByText(/Ningún cliente coincide/)).toBeInTheDocument();
    await userEvent.click(boton('Cliente nuevo'));
    await userEvent.click(boton('Registrar y elegir'));
    expect(await screen.findByText('Escribe el nombre del cliente.')).toBeInTheDocument();
    // Enter en este bloque no envía la reserva.
    await userEvent.type(screen.getByLabelText('Nombre del cliente'), ' Rosa Quispe {Enter}');
    expect(screen.queryByText('Elige para quién es la reserva.')).not.toBeInTheDocument();
    fireEvent.click(boton('Registrar y elegir'));
    expect(await screen.findByText('No se pudo registrar.')).toBeInTheDocument();
    fireEvent.click(boton('Registrar y elegir'));

    expect(await screen.findByText('Sin teléfono')).toBeInTheDocument();
    expect(nuevos).toEqual(
      Array(2).fill({ tipo: 'Cliente', nombres: 'Rosa Quispe', telefono: null }),
    );
    expect(reservas).toHaveLength(0);
    await userEvent.click(boton('Cambiar cliente'));
    expect(screen.getByLabelText(/^Buscar por nombre/)).toBeInTheDocument();
  });

  it('Un_doble_toque_no_registra_al_cliente_dos_veces', async () => {
    conSesion();
    enElServidor();
    const nuevos = alEnviar('post', urlClientes, () => HttpResponse.json(rosa, { status: 201 }));
    await abrirNueva();
    await userEvent.click(boton('Cliente nuevo'));
    await userEvent.type(screen.getByLabelText('Nombre del cliente'), 'Rosa');
    const registrar = boton('Registrar y elegir');
    fireEvent.click(registrar);
    fireEvent.click(registrar);
    expect(await screen.findByRole('button', { name: 'Cambiar cliente' })).toBeInTheDocument();
    expect(nuevos).toHaveLength(1);
  });

  it('Mesas_ocupadas_o_pequenas_deshabilitadas_con_motivo', async () => {
    conSesion();
    enElServidor({
      mesas: [mesa(4), mesa(5, { capacidad: 2, zona: 'Terraza' }), mesa(6, { activa: false })],
      delDia: [
        reserva({ id: 'res-2' }), // mesa 4, de 20:00 a 22:00
        reserva({ id: 'res-3', mesaId: 'mesa-5', estado: 'Cancelada' }),
      ],
    });
    await abrirNueva();
    const mesa4 = () => screen.getByRole('option', { name: /^Mesa 4/ });
    const mesa5 = () => screen.getByRole('option', { name: /^Mesa 5/ });
    expect(screen.queryByRole('option', { name: /^Mesa 6/ })).not.toBeInTheDocument();
    expect(mesa4()).toBeEnabled(); // sin hora todavía no hay cruce que decir

    poner('Hora', '21:00');
    await waitFor(() => expect(mesa4()).toBeDisabled());
    expect(mesa4()).toHaveTextContent('Mesa 4 · 4 personas · reservada de 20:00 a 22:00');
    expect(mesa5()).toHaveTextContent('Mesa 5 · Terraza · 2 personas'); // la cancelada no ocupa
    expect(mesa5()).toBeEnabled();
    poner('Personas', '3');
    expect(mesa5()).toBeDisabled();
    expect(mesa5()).toHaveTextContent('solo para 2 personas');

    poner('Hora', '22:00'); // justo al terminar la otra: se puede
    expect(mesa4()).toBeEnabled();

    // Con la duración habitual no se sabe si alcanza: se avisa. Con una elegida, se sabe.
    poner('Hora', '19:00');
    expect(mesa4()).toBeEnabled();
    await elegirMesa('mesa-4');
    expect(screen.getByRole('status')).toHaveTextContent('reservada desde las 20:00');
    await userEvent.selectOptions(screen.getByLabelText('Duración'), '2 h');
    expect(mesa4()).toBeDisabled();
    expect(screen.getByText(/La mesa 4 no sirve: reservada de 20:00/)).toBeInTheDocument();
    await userEvent.selectOptions(screen.getByLabelText('Duración'), '1 h');
    expect(mesa4()).toBeEnabled();
  });

  it('Con_una_mesa_que_ya_no_sirve_no_se_envia', async () => {
    conSesion();
    enElServidor();
    const cuerpos = alEnviar('post', urlReservas, ok(reserva()));
    await abrirNueva();
    await llenar();
    await elegirMesa('mesa-4');
    poner('Personas', '6');
    await userEvent.click(boton('Reservar'));
    expect(screen.getByText('La mesa 4 no sirve: solo para 4 personas.')).toBeInTheDocument();
    await delay(50);
    expect(cuerpos).toHaveLength(0);
    await elegirMesa('');
    await userEvent.click(boton('Reservar'));
    await waitFor(() => expect(cuerpos).toHaveLength(1));
  });

  it('Valida_antes_de_enviar', async () => {
    conSesion();
    enElServidor();
    await abrirNueva();
    poner('Día', '');
    await userEvent.click(boton('Reservar'));
    expect(await screen.findByText('Elige para quién es la reserva.')).toBeInTheDocument();
    expect(screen.getByText('Elige el día.')).toBeInTheDocument();
    expect(screen.getByText('Elige la hora.')).toBeInTheDocument();
    expect(screen.getByText(/de 1 a 50/)).toBeInTheDocument();

    poner('Día', '2026-12-24');
    poner('Hora', '17:59'); // son las 18:00 en Lima
    expect(await screen.findByText('Esa hora ya pasó.')).toBeInTheDocument();
    poner('Día', '2026-12-23');
    expect(await screen.findByText('Ese día ya pasó.')).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByText('Esa hora ya pasó.')).not.toBeInTheDocument());
    poner('Personas', '51');
    expect(await screen.findByText(/de 1 a 50/)).toBeInTheDocument();
  });

  it('Doble_toque_guarda_una_vez', async () => {
    conSesion();
    enElServidor();
    const cuerpos = alEnviar('post', urlReservas, ok(reserva()));
    await abrirNueva();
    await llenar();
    const form = screen.getByRole('form', { name: 'Datos de la reserva' });
    fireEvent.submit(form);
    fireEvent.submit(form);
    expect(await screen.findByText('Reserva de Rosa Quispe registrada.')).toBeInTheDocument();
    expect(cuerpos).toHaveLength(1);
  });

  it('Error_409_de_mesa_en_su_campo_y_se_puede_reintentar', async () => {
    conSesion();
    enElServidor();
    const cuerpos = alEnviar(
      'post',
      urlReservas,
      () => problema(409, { detail: 'La mesa 4 ya está reservada en ese horario.' }),
      ok(reserva()),
    );
    await abrirNueva();
    await llenar();
    await elegirMesa('mesa-4');
    await userEvent.click(boton('Reservar'));
    await waitFor(() =>
      expect(campoMesa()).toHaveAccessibleDescription(
        /La mesa 4 ya está reservada en ese horario\./,
      ),
    );
    await elegirMesa('');
    await userEvent.click(boton('Reservar'));
    await waitFor(() => expect(cuerpos).toHaveLength(2));
  });

  it('Error_400_en_su_campo_y_422_general', async () => {
    conSesion();
    enElServidor();
    alEnviar(
      'post',
      urlReservas,
      () => problema(400, { errors: { Personas: ['Personas inválidas.'] } }),
      () => problema(422, { detail: 'Esta sede no tiene reservas habilitadas.' }),
    );
    await abrirNueva();
    await llenar();
    await userEvent.click(boton('Reservar'));
    await waitFor(() =>
      expect(screen.getByLabelText('Personas')).toHaveAccessibleDescription('Personas inválidas.'),
    );
    await userEvent.click(boton('Reservar'));
    expect(await screen.findByRole('alert')).toHaveTextContent('no tiene reservas habilitadas');
  });

  it('Si_fallan_las_mesas_se_puede_reintentar', async () => {
    conSesion();
    enElServidor();
    servidor.use(http.get(urlMesas, () => problema(500), { once: true }));
    renderizarApp('/reservas/nueva');
    expect(await screen.findByText(/No se pudieron cargar las mesas/)).toBeInTheDocument();
    await userEvent.click(boton('Reintentar'));
    expect(await screen.findByRole('option', { name: /^Mesa 4/ })).toBeInTheDocument();
  });

  it('Local_sin_reservas_o_sin_permiso_de_clientes_lo_explica', async () => {
    conSesion({ reservasHabilitadas: false });
    renderizarApp('/reservas/nueva');
    expect(await screen.findByText(/no tiene las reservas habilitadas/)).toBeInTheDocument();
    expect(screen.queryByRole('form')).not.toBeInTheDocument();
  });

  it('Sin_clientes_gestionar_no_reserva', async () => {
    conSesion({ permisos: ['reservas.gestionar'] });
    renderizarApp('/reservas/nueva');
    expect(await screen.findByText(/permiso de gestionar clientes/)).toBeInTheDocument();
  });
});

describe('PA-47 Editar reserva', () => {
  it('Editar_envia_la_version_y_conserva_la_duracion', async () => {
    conSesion();
    enElServidor({ delDia: [reserva()] }); // la suya no choca consigo misma
    const cuerpos = alEnviar('put', url, ok(reserva({ personas: 3, version: 8 })));
    // 100 minutos: no es una de las opciones de media hora.
    const { router } = await abrir(reserva({ fin: '2026-12-25T02:40:00Z', nota: 'Ventana' }));
    expect(screen.getByLabelText('Duración')).toHaveDisplayValue('1 h 40 min');
    expect(screen.queryByRole('option', { name: 'La habitual' })).not.toBeInTheDocument();
    await waitFor(() => expect(screen.getByRole('option', { name: /^Mesa 4 ·/ })).toBeEnabled());
    expect(campoMesa()).toHaveValue('mesa-4');
    expect(boton('Guardar')).toBeDisabled();
    poner('Personas', '3');
    await userEvent.click(boton('Guardar'));

    expect(await screen.findByText('Reserva guardada.')).toBeInTheDocument();
    expect(cuerpos).toEqual([
      {
        clienteId: 'cli-1',
        fecha: '2026-12-24',
        hora: '20:00',
        personas: 3,
        mesaId: 'mesa-4',
        duracionMinutos: 100,
        nota: 'Ventana',
        version: 7,
      },
    ]);
    expect(router.state.location.pathname).toBe('/reservas');
  });

  it('Conserva_su_mesa_aunque_las_mesas_no_carguen', async () => {
    conSesion();
    enElServidor();
    servidor.use(http.get(urlMesas, () => problema(500)));
    const cuerpos = alEnviar('put', url, ok(reserva()));
    await abrir(reserva());
    expect(await screen.findByText(/No se pudieron cargar las mesas/)).toBeInTheDocument();
    expect(campoMesa()).toHaveDisplayValue('Mesa 4');
    poner('Personas', '2');
    await userEvent.click(boton('Guardar'));
    await waitFor(() => expect(cuerpos).toHaveLength(1));
    expect(cuerpos[0]).toMatchObject({ mesaId: 'mesa-4' });
  });

  it('Sin_clientes_gestionar_no_elige_cliente_pero_edita', async () => {
    conSesion({ permisos: ['reservas.gestionar'] });
    enElServidor();
    const cuerpos = alEnviar('put', url, ok(reserva()));
    await abrir(reserva());
    expect(screen.queryByRole('button', { name: 'Cambiar cliente' })).not.toBeInTheDocument();
    poner('Personas', '2');
    await userEvent.click(boton('Guardar'));
    await waitFor(() => expect(cuerpos).toHaveLength(1));
    expect(cuerpos[0]).toMatchObject({ clienteId: 'cli-1' });
  });

  it('Error_409_de_version_bloquea_hasta_cargar_la_actual', async () => {
    conSesion();
    enElServidor();
    const cuerpos = alEnviar(
      'put',
      url,
      () => {
        servida.actual = reserva({ nota: 'Alergia al maní', version: 9 });
        return problema(409, { detail: 'Otra persona modificó esta reserva después…' });
      },
      ok(reserva()),
    );
    const { servida } = await abrir(reserva());
    poner('Personas', '2');
    await userEvent.click(boton('Guardar'));
    const cargar = await screen.findByRole('button', { name: 'Cargar la reserva actual' });
    expect(boton('Guardar')).toBeDisabled();
    await userEvent.click(cargar);
    expect(screen.getByLabelText('Nota (opcional)')).toHaveValue('Alergia al maní');
    expect(screen.getByLabelText('Personas')).toHaveValue('4');
    poner('Personas', '2');
    await userEvent.click(boton('Guardar'));
    await waitFor(() => expect(cuerpos).toHaveLength(2));
    expect(cuerpos[1]).toMatchObject({ version: 9, nota: 'Alergia al maní', personas: 2 });
  });

  it('Cerrada_en_solo_lectura', async () => {
    conSesion();
    await abrir(reserva({ estado: 'Cancelada', motivoCancelacion: 'Viaje', fecha: '2026-12-30' }));
    expect(screen.getByText(/está cerrada y ya no se puede cambiar/)).toBeInTheDocument();
    expect(within(screen.getByRole('main')).getByText('Viaje')).toBeInTheDocument();
    expect(screen.queryByRole('form')).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Volver a la agenda' })).toHaveAttribute(
      'href',
      '/reservas?fecha=2026-12-30',
    );
  });

  it('Pasada_la_hora_en_solo_lectura', async () => {
    vi.setSystemTime(new Date('2026-12-25T01:00:00Z'));
    conSesion();
    await abrir(reserva());
    expect(screen.getByText(/Su hora ya pasó/)).toBeInTheDocument();
    expect(screen.queryByRole('form')).not.toBeInTheDocument();
  });

  it('Error_404_y_reintentar', async () => {
    conSesion();
    servidor.use(http.get(url, () => problema(404, { detail: 'No existe.' })));
    renderizarApp('/reservas/res-1');
    expect(await screen.findByText('Esta reserva no existe en este local.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Ver la agenda' })).toHaveAttribute(
      'href',
      '/reservas',
    );
  });
});
