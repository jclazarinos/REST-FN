import { onlineManager } from '@tanstack/react-query';
import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import type { LocalDto } from '@/api/generado/modelos';
import { config } from '@/compartido/config';
import { sesionActual } from '@/features/auth';
import { crearAuth, localPrincipal } from '@/test/datos';
import { renderizarApp } from '@/test/renderizar';
import { servidor } from '@/test/servidor';
import { crearLocal, duenio, elDeLaSesion, problema, urlLocales } from '../datos-de-prueba';

const RUTA = '/administracion/locales';

/** El local vive en el "servidor": GET lo lee, POST y PUT lo guardan (o responden `rechazo`). Cuenta los refresh. */
function enElServidor(inicial: LocalDto, rechazo?: () => Response | undefined) {
  const s = { local: inicial, lecturas: 0, cuerpos: [] as Record<string, unknown>[], refresh: 0 };
  async function guardar(request: Request) {
    const cuerpo = (await request.json()) as Record<string, unknown>;
    s.cuerpos.push(cuerpo);
    const no = rechazo?.();
    if (no) return no;
    s.local = { ...s.local, ...cuerpo, version: s.local.version + 1 };
    return HttpResponse.json(s.local);
  }
  servidor.use(
    http.get(urlLocales, () =>
      HttpResponse.json({ items: [s.local], pagina: 1, tamano: 20, total: 1 }),
    ),
    http.get(`${urlLocales}/${inicial.id}`, () => {
      s.lecturas++;
      return HttpResponse.json(s.local);
    }),
    http.get(`${urlLocales}/${inicial.id}/series`, () => HttpResponse.json([])), // PA-27, aparte
    http.post(urlLocales, ({ request }) => guardar(request)),
    http.put(`${urlLocales}/${inicial.id}`, ({ request }) => guardar(request)),
    http.post(`${config.apiUrl}/api/auth/refresh`, () => {
      s.refresh++;
      const local = { ...localPrincipal, deliveryHabilitado: s.local.deliveryHabilitado };
      return HttpResponse.json(
        crearAuth({ accessToken: 'renovado', permisos: ['locales.gestionar'], local }),
      );
    }),
  );
  return s;
}

const campo = (etiqueta: string) => screen.getByLabelText(etiqueta);
const interruptor = (nombre: string) => screen.getByRole('switch', { name: nombre });
const boton = (nombre: string) => screen.getByRole('button', { name: nombre });

async function editar(local: LocalDto, rechazo?: () => Response | undefined) {
  duenio();
  const s = enElServidor(local, rechazo);
  const router = renderizarApp(`${RUTA}/${local.id}`);
  await screen.findByRole('form', { name: 'Datos del local' });
  return { s, router };
}

async function llenarNuevo() {
  duenio();
  const s = enElServidor(crearLocal());
  const router = renderizarApp(`${RUTA}/nuevo`);
  await userEvent.type(await screen.findByLabelText('Nombre'), ' Barranco ');
  await userEvent.type(campo('Dirección'), 'Av. Grau 200');
  return { s, router };
}

describe('PA-26 Crear local', () => {
  it('Crear_envia_los_datos_y_abre_el_local', async () => {
    const { s, router } = await llenarNuevo();
    expect(interruptor('Local activo')).toBeChecked();
    await userEvent.click(interruptor('Delivery'));
    await userEvent.click(boton('Crear local'));

    expect(await screen.findByText('Local creado.')).toBeInTheDocument();
    expect(s.cuerpos).toEqual([
      {
        nombre: 'Barranco',
        direccion: 'Av. Grau 200',
        telefono: null,
        codigoSunat: null,
        deliveryHabilitado: true,
        reservasHabilitadas: false,
        pantallaCocina: false, // apagada por defecto (RN-162)
        activo: true,
      },
    ]);
    await waitFor(() => expect(router.state.location.pathname).toBe(`${RUTA}/${crearLocal().id}`));
  });

  it('Tras_crear_atras_vuelve_a_la_lista_y_no_al_formulario', async () => {
    duenio();
    enElServidor(crearLocal());
    const router = renderizarApp(RUTA);
    await userEvent.click(await screen.findByRole('link', { name: 'Nuevo local' }));
    await userEvent.type(await screen.findByLabelText('Nombre'), 'Barranco');
    await userEvent.type(campo('Dirección'), 'Av. Grau 200');
    await userEvent.click(boton('Crear local'));
    await screen.findByRole('heading', { name: 'Barranco' });

    await router.navigate(-1);

    await waitFor(() => expect(router.state.location.pathname).toBe(RUTA));
  });

  it('Datos_invalidos_no_se_envian', async () => {
    duenio();
    const s = enElServidor(crearLocal());
    renderizarApp(`${RUTA}/nuevo`);

    await userEvent.type(await screen.findByLabelText('Código SUNAT (opcional)'), '12a');
    await userEvent.click(boton('Crear local'));

    expect(await screen.findByText('Escribe el nombre del local.')).toBeInTheDocument();
    expect(screen.getByText('Escribe la dirección completa.')).toBeInTheDocument();
    expect(screen.getByText('Son 4 dígitos, por ejemplo 0001.')).toBeInTheDocument();
    expect(s.cuerpos).toHaveLength(0);
  });

  it('Doble_toque_crea_un_solo_local', async () => {
    const { s } = await llenarNuevo();

    await userEvent.dblClick(boton('Crear local'));

    expect(await screen.findByText('Local creado.')).toBeInTheDocument();
    expect(s.cuerpos).toHaveLength(1);
  });
});

describe('PA-26 Editar local', () => {
  it('Editar_carga_datos_frescos_y_guarda', async () => {
    const { s, router } = await editar(crearLocal());
    expect(campo('Nombre')).toHaveValue('Barranco');
    expect(campo('Código SUNAT (opcional)')).toHaveValue('0003');
    expect(interruptor('Reservas')).toBeChecked();
    expect(interruptor('Delivery')).not.toBeChecked();
    expect(boton('Guardar')).toBeDisabled(); // sin cambios no hay nada que guardar

    await userEvent.clear(campo('Teléfono (opcional)'));
    await userEvent.click(interruptor('Delivery'));
    await userEvent.click(boton('Guardar'));

    expect(await screen.findByText('Local guardado.')).toBeInTheDocument();
    expect(s.cuerpos).toEqual([
      {
        nombre: 'Barranco',
        direccion: 'Av. Grau 200, Barranco',
        telefono: null,
        codigoSunat: '0003',
        deliveryHabilitado: true,
        reservasHabilitadas: true,
        pantallaCocina: false,
        activo: true,
        version: 7,
      },
    ]);
    expect(boton('Guardar')).toBeDisabled();

    // Otro dueño cambia la dirección: al volver a abrir (antes de los 30 s de caché) se ve lo último.
    s.local = { ...s.local, direccion: 'Av. Nueva 1' };
    await router.navigate(RUTA);
    await userEvent.click(await screen.findByRole('link', { name: /Barranco/ }));
    expect(await screen.findByLabelText('Dirección')).toHaveValue('Av. Nueva 1');
  });

  it('Pantalla_de_cocina_se_apaga_y_se_guarda', async () => {
    const { s } = await editar(crearLocal({ pantallaCocina: true }));
    expect(interruptor('Pantalla de cocina')).toBeChecked();
    await userEvent.click(interruptor('Pantalla de cocina'));
    await userEvent.click(boton('Guardar'));

    expect(await screen.findByText('Local guardado.')).toBeInTheDocument();
    expect(s.cuerpos).toMatchObject([{ pantallaCocina: false }]);
  });

  it('Guarda_con_la_version_con_que_se_abrio', async () => {
    const { s } = await editar(crearLocal());
    let visto = false;
    const vigia = new MutationObserver(() => {
      visto ||= !!screen.queryByText(/Otra persona cambió/);
    });
    vigia.observe(document.body, { childList: true, subtree: true });
    for (const n of [1, 2]) {
      await userEvent.click(interruptor('Delivery'));
      await userEvent.click(boton('Guardar'));
      await waitFor(() => expect(s.cuerpos).toHaveLength(n));
      await waitFor(() => expect(boton('Guardar')).toHaveTextContent('Guardar'));
      await waitFor(() => expect(boton('Guardar')).toBeDisabled());
    }

    vigia.disconnect();
    expect(s.cuerpos).toMatchObject([{ version: 7 }, { version: 8 }]);
    expect(visto).toBe(false); // un guardado propio no es un cambio ajeno
  });

  it('Cambio_ajeno_avisa_y_no_guarda_hasta_cargarlo', async () => {
    const respuestas = [problema(409, { detail: 'Otra persona modificó este local.' })];
    const { s } = await editar(crearLocal(), () => respuestas.shift());
    await userEvent.click(interruptor('Delivery'));
    s.local = { ...s.local, direccion: 'Av. Nueva 1', activo: false, version: 8 };
    await userEvent.click(boton('Guardar'));

    const cargar = await screen.findByRole('button', { name: 'Cargar el local actual' });
    expect(screen.getByRole('alert')).toHaveTextContent('Otra persona cambió este local');
    expect(boton('Guardar')).toBeDisabled();
    expect(interruptor('Delivery')).toBeChecked();
    await userEvent.click(cargar);
    expect(campo('Dirección')).toHaveValue('Av. Nueva 1');
    expect(interruptor('Delivery')).not.toBeChecked();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();

    // Ya estaba desactivado: no se vuelve a preguntar.
    await userEvent.click(interruptor('Delivery'));
    await userEvent.click(boton('Guardar'));
    expect(await screen.findByText('Local guardado.')).toBeInTheDocument();
    expect(s.cuerpos).toMatchObject([
      { version: 7, direccion: 'Av. Grau 200, Barranco' },
      { version: 8, direccion: 'Av. Nueva 1', activo: false, deliveryHabilitado: true },
    ]);
  });

  it('Error_400_marca_el_campo', async () => {
    await editar(crearLocal(), () =>
      problema(400, { errors: { Direccion: ['La dirección no es válida.'] } }),
    );
    await userEvent.type(campo('Dirección'), ' 2');
    await userEvent.click(boton('Guardar'));

    expect(await screen.findByText('La dirección no es válida.')).toBeInTheDocument();
    expect(campo('Dirección')).toHaveAttribute('aria-invalid', 'true');
  });

  it('Error_409_nombre_repetido', async () => {
    await editar(crearLocal(), () =>
      problema(409, { detail: "Ya existe un local llamado 'Surco'." }),
    );
    await userEvent.clear(campo('Nombre'));
    await userEvent.type(campo('Nombre'), 'Surco');
    await userEvent.click(boton('Guardar'));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      "Ya existe un local llamado 'Surco'.",
    );
    expect(campo('Nombre')).toHaveValue('Surco');
  });

  it('Error_404', async () => {
    duenio();
    servidor.use(http.get(`${urlLocales}/:id`, () => problema(404, { detail: 'Local con id' })));
    renderizarApp(`${RUTA}/no-esta`);

    expect(await screen.findByRole('alert')).toHaveTextContent('Este local no existe.');
    expect(screen.getByRole('link', { name: 'Ver los locales' })).toHaveAttribute('href', RUTA);
  });

  it('Error_al_cargar_muestra_reintentar', async () => {
    duenio();
    servidor.use(http.get(`${urlLocales}/:id`, () => HttpResponse.error()));
    renderizarApp(`${RUTA}/${crearLocal().id}`);

    const aviso = await screen.findByRole('alert');
    enElServidor(crearLocal());
    await userEvent.click(within(aviso).getByRole('button', { name: 'Reintentar' }));

    expect(await screen.findByLabelText('Nombre')).toHaveValue('Barranco');
  });
});

describe('PA-26 Desactivar (RN-136)', () => {
  it('Desactivar_pide_confirmacion', async () => {
    const { s } = await editar(crearLocal());
    await userEvent.click(interruptor('Local activo'));
    await userEvent.click(boton('Guardar'));

    const dialogo = await screen.findByRole('alertdialog', { name: '¿Desactivar Barranco?' });
    expect(dialogo).not.toHaveTextContent('Es el local en el que estás');
    await userEvent.click(within(dialogo).getByRole('button', { name: 'No desactivar' }));
    expect(s.cuerpos).toHaveLength(0);

    await userEvent.click(boton('Guardar'));
    await userEvent.click(await screen.findByRole('button', { name: 'Desactivar local' }));

    expect(await screen.findByText('Local guardado.')).toBeInTheDocument();
    expect(s.cuerpos).toEqual([expect.objectContaining({ activo: false })]);
  });

  it('Si_cambia_con_la_confirmacion_abierta_no_pisa_el_cambio', async () => {
    const { s } = await editar(crearLocal(), () => problema(409, { detail: 'Otra persona.' }));
    await userEvent.click(interruptor('Local activo'));
    await userEvent.click(boton('Guardar'));
    const desactivar = await screen.findByRole('button', { name: 'Desactivar local' });
    // Al volver la red se piden otra vez los datos, que otra persona ya cambió.
    s.local = { ...s.local, direccion: 'Av. Nueva 1', version: 8 };
    act(() => {
      onlineManager.setOnline(false);
      onlineManager.setOnline(true);
    });
    await screen.findByText(/Otra persona cambió/);
    await userEvent.click(desactivar);

    await waitFor(() => expect(s.cuerpos).toMatchObject([{ version: 7 }])); // la que vio, no la nueva
    expect(await screen.findByRole('button', { name: 'Cargar el local actual' })).toBeEnabled();
    expect(boton('Guardar')).toBeDisabled();
  });

  it('Editar_un_local_inactivo_no_pide_confirmacion', async () => {
    const { s } = await editar(crearLocal({ activo: false }));
    await userEvent.type(campo('Nombre'), ' 2');
    await userEvent.click(boton('Guardar'));

    expect(await screen.findByText('Local guardado.')).toBeInTheDocument();
    expect(s.cuerpos).toEqual([expect.objectContaining({ nombre: 'Barranco 2', activo: false })]);
  });

  it('Error_422_muestra_el_motivo_y_conserva_lo_escrito', async () => {
    const motivo = "No puedes desactivar 'Barranco': tiene 1 turno de caja abierto.";
    await editar(crearLocal(), () => problema(422, { detail: motivo }));
    await userEvent.type(campo('Dirección'), ' piso 2');
    await userEvent.click(interruptor('Local activo'));
    await userEvent.click(boton('Guardar'));
    await userEvent.click(await screen.findByRole('button', { name: 'Desactivar local' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(motivo);
    expect(campo('Dirección')).toHaveValue('Av. Grau 200, Barranco piso 2');
    expect(boton('Guardar')).toBeEnabled();
  });
});

describe('PA-26 La sesión (RN-135)', () => {
  it('Guardar_el_local_de_la_sesion_la_renueva', async () => {
    const { s } = await editar(elDeLaSesion({ deliveryHabilitado: true }));
    expect(sesionActual()?.local?.deliveryHabilitado).toBe(true);

    await userEvent.click(interruptor('Delivery'));
    await userEvent.click(boton('Guardar'));

    await waitFor(() => expect(sesionActual()?.local?.deliveryHabilitado).toBe(false));
    expect(s.refresh).toBe(1);
    expect(campo('Nombre')).toHaveValue('Local principal'); // la pantalla sigue ahí
  });

  it('Guardar_cualquier_local_renueva_la_sesion', async () => {
    const { s } = await editar(crearLocal());
    await userEvent.click(interruptor('Delivery'));
    await userEvent.click(boton('Guardar'));

    expect(await screen.findByText('Local guardado.')).toBeInTheDocument();
    await waitFor(() => expect(sesionActual()?.accessToken).toBe('renovado'));
    expect(s.refresh).toBe(1);
  });

  it('Crear_un_local_renueva_la_sesion', async () => {
    const { s } = await llenarNuevo();
    await userEvent.click(boton('Crear local'));

    expect(await screen.findByText('Local creado.')).toBeInTheDocument();
    await waitFor(() => expect(sesionActual()?.accessToken).toBe('renovado'));
    expect(s.refresh).toBe(1);
  });

  it('Desactivar_el_de_la_sesion_avisa_que_saldras', async () => {
    await editar(elDeLaSesion());
    await userEvent.click(interruptor('Local activo'));
    await userEvent.click(boton('Guardar'));

    expect(await screen.findByRole('alertdialog')).toHaveTextContent(
      'Es el local en el que estás: saldrás de él al guardar.',
    );
  });
});
