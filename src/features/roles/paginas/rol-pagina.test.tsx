import { onlineManager } from '@tanstack/react-query';
import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { delay, http, HttpResponse } from 'msw';
import { beforeEach, describe, expect, it } from 'vitest';
import type { RolDto } from '@/api/generado/modelos';
import { renderizarApp } from '@/test/renderizar';
import { servidor } from '@/test/servidor';
import {
  catalogo,
  crearRol,
  entrarDuenio,
  entrarGestor,
  problema,
  urlPermisos,
  urlRoles,
} from '../datos-de-prueba';

const RUTA = '/administracion/roles';
const url = `${urlRoles}/rol-1`;

const ok =
  (rol: RolDto, status = 200) =>
  () =>
    HttpResponse.json(rol, { status });

/** Responde, en orden, a cada escritura y anota sus cuerpos. */
function alEnviar(metodo: 'post' | 'put' | 'delete', ...respuestas: (() => Response)[]) {
  const cuerpos: unknown[] = [];
  servidor.use(
    http[metodo](metodo === 'post' ? urlRoles : url, async ({ request }) => {
      const texto = await request.text();
      const responder = respuestas[Math.min(cuerpos.length, respuestas.length - 1)]!;
      cuerpos.push(texto ? JSON.parse(texto) : null);
      await delay(20);
      return responder();
    }),
  );
  return cuerpos;
}

/** El rol que tiene el servidor, que se puede cambiar. */
async function abrir(inicial: RolDto = crearRol()) {
  const servido = { actual: inicial };
  servidor.use(http.get(url, () => HttpResponse.json(servido.actual)));
  const router = renderizarApp(`${RUTA}/rol-1`);
  await screen.findByRole('heading', { name: inicial.nombre, level: 1 });
  return Object.assign(servido, { router });
}

async function abrirNuevo() {
  const router = renderizarApp(`${RUTA}/nuevo`);
  await screen.findByLabelText('Nombre');
  return router;
}

const nombre = () => screen.getByLabelText('Nombre');
const casilla = (descripcion: string | RegExp) =>
  screen.getByRole('checkbox', { name: descripcion });
const tocar = (descripcion: string) => userEvent.click(casilla(descripcion));
const guardar = () => screen.getByRole('button', { name: 'Guardar' });
const cuadro = () => screen.findByRole('alertdialog');

const ABRIR_CAJA = 'Abrir y cerrar su turno de caja';
const COCINA = 'Ver la cola de cocina';

beforeEach(() => {
  servidor.use(
    http.get(urlPermisos, () => HttpResponse.json(catalogo)),
    http.get(urlRoles, () => HttpResponse.json([crearRol()])),
  );
});

describe('PA-53 Crear un rol', () => {
  it('Crear_envia_el_rol', async () => {
    entrarDuenio();
    const cuerpos = alEnviar('post', ok(crearRol(), 201));
    const router = await abrirNuevo();
    await userEvent.type(nombre(), ' Encargado ');
    await tocar('Registrar pagos');
    await tocar(COCINA);
    await tocar(ABRIR_CAJA);
    await tocar(COCINA); // se arrepiente
    await userEvent.click(screen.getByRole('button', { name: 'Crear rol' }));

    expect(await screen.findByText('Rol Encargado creado.')).toBeInTheDocument();
    expect(cuerpos).toEqual([
      { nombre: 'Encargado', descripcion: null, permisos: ['caja.operar', 'pagos.registrar'] },
    ]);
    expect(router.state.location.pathname).toBe(RUTA);
  });

  it('Permisos_agrupados_por_modulo_con_los_sensibles_marcados', async () => {
    entrarDuenio();
    await abrirNuevo();
    const grupos = screen
      .getAllByRole('group')
      .map((g) => g.querySelector('legend')!.textContent.trim());
    expect(grupos).toEqual(['Acceso (0 de 1) Sensible', 'Caja (0 de 3)', 'Cocina (0 de 1)']);
    const caja = within(screen.getByRole('group', { name: 'Caja (0 de 3)' }));
    expect(caja.getAllByRole('checkbox')).toHaveLength(3);
    await tocar('Registrar pagos');
    expect(screen.getByRole('group', { name: 'Caja (1 de 3)' })).toBeInTheDocument();
    expect(screen.queryByText(/pagos\.registrar/)).not.toBeInTheDocument(); // el código no se muestra
  });

  it('Sin_permisos_avisa_y_deja_guardar', async () => {
    entrarDuenio();
    const cuerpos = alEnviar('post', ok(crearRol(), 201));
    await abrirNuevo();
    expect(screen.getByText(/Sin permisos: quien tenga este rol/)).toBeInTheDocument();
    await tocar(COCINA);
    expect(screen.queryByText(/Sin permisos: quien tenga este rol/)).not.toBeInTheDocument();
    await tocar(COCINA);
    await userEvent.type(nombre(), 'Visita');
    await userEvent.click(screen.getByRole('button', { name: 'Crear rol' }));
    await waitFor(() => expect(cuerpos).toMatchObject([{ nombre: 'Visita', permisos: [] }]));
  });

  it('Doble_toque_guarda_una_vez', async () => {
    entrarDuenio();
    const cuerpos = alEnviar('post', ok(crearRol(), 201));
    await abrirNuevo();
    await userEvent.type(nombre(), 'Encargado');
    const boton = screen.getByRole('button', { name: 'Crear rol' });
    act(() => {
      boton.click();
      boton.click();
    });
    await screen.findByText('Rol Encargado creado.');
    expect(cuerpos).toHaveLength(1);
  });

  it('Error_400_en_su_campo', async () => {
    entrarDuenio();
    const cuerpos = alEnviar(
      'post',
      () => problema(400, { errors: { Nombre: ['Ese nombre no sirve.'] } }),
      ok(crearRol(), 201),
    );
    await abrirNuevo();
    await userEvent.type(nombre(), 'E');
    await userEvent.click(screen.getByRole('button', { name: 'Crear rol' }));
    expect(await screen.findByText('Escribe un nombre de 2 letras o más.')).toBeInTheDocument();
    expect(cuerpos).toHaveLength(0);

    await userEvent.type(nombre(), 'ncargado');
    await userEvent.click(screen.getByRole('button', { name: 'Crear rol' }));
    expect(await screen.findByText('Ese nombre no sirve.')).toBeInTheDocument();
    expect(nombre()).toBeInvalid();
    await userEvent.click(screen.getByRole('button', { name: 'Crear rol' })); // el candado se soltó
    expect(await screen.findByText('Rol Encargado creado.')).toBeInTheDocument();
  });

  it('Un_permiso_que_no_tengo_no_se_puede_dar', async () => {
    entrarGestor('cocina.ver');
    await abrirNuevo();
    expect(casilla(COCINA)).toBeEnabled();
    expect(casilla(/^Registrar pagos \(tú no tienes este permiso\)$/)).toBeDisabled();
  });

  it('Sin_catalogo_deja_reintentar', async () => {
    entrarDuenio();
    let pedidas = 0;
    servidor.use(
      http.get(urlPermisos, () =>
        ++pedidas === 1 ? HttpResponse.error() : HttpResponse.json(catalogo),
      ),
    );
    renderizarApp(`${RUTA}/nuevo`);
    await userEvent.click(await screen.findByRole('button', { name: 'Reintentar' }));
    expect(await screen.findByLabelText('Nombre')).toBeInTheDocument();
  });
});

describe('PA-53 Editar un rol', () => {
  it('Editar_un_rol_asignado_confirma_lo_que_cambia', async () => {
    entrarDuenio();
    const cuerpos = alEnviar(
      'put',
      ok(crearRol({ asignaciones: 2, permisos: ['cocina.ver', 'pagos.registrar'], version: 8 })),
    );
    await abrir(crearRol({ asignaciones: 2 }));
    expect(guardar()).toBeDisabled(); // nada que guardar
    await tocar(ABRIR_CAJA);
    await tocar(COCINA);
    await tocar('Anular o ajustar un pago');
    expect(screen.getByText('Permisos sin guardar: +2 / −1')).toBeInTheDocument();
    await tocar('Anular o ajustar un pago');
    await userEvent.click(guardar());

    const dialogo = within(await cuadro());
    expect(dialogo.getByText(/Tiene 2 asignaciones\..*todas las sedes.*15 minutos/)).toBeVisible();
    const lista = (n: string) =>
      within(dialogo.getByRole('list', { name: n }))
        .getAllByRole('listitem')
        .map((l) => l.textContent);
    expect(lista('Se agrega')).toEqual([`Cocina: ${COCINA}`]);
    expect(lista('Se quita')).toEqual([`Caja: ${ABRIR_CAJA}`]);
    expect(dialogo.queryByText('Sus permisos no cambian.')).not.toBeInTheDocument();

    await userEvent.click(dialogo.getByRole('button', { name: 'Volver' }));
    expect(cuerpos).toHaveLength(0);
    expect(casilla(COCINA)).toBeChecked(); // volver no pierde lo marcado

    await userEvent.click(guardar());
    const confirmar = within(await cuadro()).getByRole('button', { name: 'Guardar cambios' });
    act(() => {
      confirmar.click();
      confirmar.click();
    });
    expect(await screen.findByText('Rol guardado.')).toBeInTheDocument();
    expect(cuerpos).toEqual([
      {
        nombre: 'Encargado',
        descripcion: 'Turno de noche',
        permisos: ['cocina.ver', 'pagos.registrar'],
        version: 7,
      },
    ]);
    expect(screen.queryByText(/Permisos sin guardar/)).not.toBeInTheDocument();
    expect(guardar()).toBeDisabled();
  });

  it('Cambiar_solo_el_nombre_dice_que_los_permisos_no_cambian', async () => {
    entrarDuenio();
    await abrir(crearRol({ asignaciones: 1 }));
    await userEvent.type(nombre(), ' 2');
    await userEvent.click(guardar());
    const dialogo = within(await cuadro());
    expect(dialogo.getByText('Sus permisos no cambian.')).toBeInTheDocument();
    expect(dialogo.queryByRole('list')).not.toBeInTheDocument();
  });

  it('Sin_asignaciones_guarda_sin_confirmar', async () => {
    entrarDuenio();
    // El servidor puede devolverlos en otro orden: no cuenta como cambio.
    await abrir(crearRol({ permisos: ['pagos.registrar', 'caja.operar'] }));
    const guardado = (version: number) => ok(crearRol({ permisos: ['caja.operar'], version }));
    const cuerpos = alEnviar('put', guardado(8), guardado(9));
    let visto = false;
    const vigia = new MutationObserver(() => {
      visto ||= !!screen.queryByText(/Otra persona cambió este rol/);
    });
    vigia.observe(document.body, { childList: true, subtree: true });

    await tocar('Registrar pagos');
    await tocar('Registrar pagos');
    expect(guardar()).toBeDisabled(); // marcar y desmarcar lo deja como estaba
    await tocar('Registrar pagos');
    await userEvent.click(guardar());
    expect(await screen.findByText('Rol guardado.')).toBeInTheDocument();
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();

    await userEvent.type(nombre(), ' 2');
    await userEvent.click(guardar());
    await waitFor(() => expect(cuerpos).toHaveLength(2));
    expect(cuerpos).toMatchObject([{ version: 7 }, { version: 8 }]); // la que devolvió el guardado
    await waitFor(() => expect(guardar()).toBeDisabled());
    vigia.disconnect();
    expect(visto).toBe(false);
  });

  it('Error_409_de_version_bloquea_hasta_cargar_la_actual', async () => {
    entrarDuenio();
    const servido = await abrir();
    const cuerpos = alEnviar(
      'put',
      () => problema(409, { detail: 'Otra persona modificó este rol.' }),
      ok(crearRol({ version: 10 })),
    );
    servido.actual = crearRol({ permisos: ['pagos.registrar'], version: 9 }); // otra persona quitó la caja
    await tocar(COCINA);
    await userEvent.click(guardar());

    const cargar = await screen.findByRole('button', { name: 'Cargar el rol actual' });
    expect(guardar()).toBeDisabled();
    await userEvent.click(cargar);
    expect(casilla(ABRIR_CAJA)).not.toBeChecked();
    expect(casilla(COCINA)).not.toBeChecked();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();

    await tocar(COCINA);
    await userEvent.click(guardar());
    expect(await screen.findByText('Rol guardado.')).toBeInTheDocument();
    expect(cuerpos).toMatchObject([
      { version: 7, permisos: ['caja.operar', 'cocina.ver', 'pagos.registrar'] },
      { version: 9, permisos: ['cocina.ver', 'pagos.registrar'] },
    ]);
  });

  it('Si_cambia_con_la_confirmacion_abierta_no_pisa_el_cambio', async () => {
    entrarDuenio();
    const servido = await abrir(crearRol({ asignaciones: 1 }));
    const cuerpos = alEnviar('put', () => problema(409, { detail: 'Otra persona lo modificó.' }));
    await tocar(COCINA);
    await userEvent.click(guardar());
    await cuadro();
    // Al volver la red se pide otra vez el rol, que otra persona ya cambió.
    servido.actual = crearRol({ nombre: 'Jefe', asignaciones: 1, version: 9 });
    act(() => {
      onlineManager.setOnline(false);
      onlineManager.setOnline(true);
    });
    expect(await screen.findByText('¿Guardar los cambios de Jefe?')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Guardar cambios' }));
    await waitFor(() => expect(cuerpos).toMatchObject([{ version: 7 }])); // el backend responde 409
    expect(await screen.findByRole('button', { name: 'Cargar el rol actual' })).toBeVisible();
  });

  it.each([
    ['Error_409_de_nombre', 409, "Ya existe un rol llamado 'Cajero'."],
    ['Error_422_de_caja', 422, "Luis tiene la caja abierta en 'Miraflores' con este rol."],
  ])('%s', async (_, status, detail) => {
    entrarDuenio();
    await abrir(crearRol({ asignaciones: 1 }));
    const cuerpos = alEnviar('put', () => problema(status, { detail }), ok(crearRol()));
    await tocar(ABRIR_CAJA);
    for (const intento of [1, 2]) {
      await userEvent.click(guardar());
      await userEvent.click(
        within(await cuadro()).getByRole('button', { name: 'Guardar cambios' }),
      );
      if (intento === 1) expect(await screen.findByRole('alert')).toHaveTextContent(detail);
    }
    expect(await screen.findByText('Rol guardado.')).toBeInTheDocument();
    expect(cuerpos).toMatchObject([{ version: 7 }, { version: 7 }]);
  });

  it('Rol_con_mas_permisos_en_solo_lectura', async () => {
    entrarGestor('caja.operar');
    await abrir();
    expect(screen.getByText(/Solo lectura: este rol tiene permisos que tú no/)).toBeVisible();
    expect(casilla(ABRIR_CAJA)).toBeChecked();
    expect(screen.getAllByText(/tú no tienes este permiso/)).toHaveLength(1); // el que lo impide
    expect(casilla(/^Registrar pagos \(tú no tienes/)).toBeChecked();
    for (const c of screen.getAllByRole('checkbox')) expect(c).toBeDisabled();
    expect(screen.queryByRole('button', { name: /Guardar|Eliminar/ })).not.toBeInTheDocument();
  });

  it('Con_todos_sus_permisos_se_puede_editar', async () => {
    entrarGestor('caja.operar', 'pagos.registrar');
    await abrir();
    expect(casilla(ABRIR_CAJA)).toBeEnabled();
    expect(screen.getByRole('button', { name: 'Eliminar rol' })).toBeInTheDocument();
  });

  it('Error_404', async () => {
    entrarDuenio();
    servidor.use(http.get(url, () => problema(404, { detail: 'Rol no encontrado.' })));
    renderizarApp(`${RUTA}/rol-1`);
    expect(await screen.findByText('Este rol no existe.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Ver los roles' })).toHaveAttribute('href', RUTA);
  });

  it('Sin_red_deja_reintentar', async () => {
    entrarDuenio();
    let pedidas = 0;
    servidor.use(
      http.get(url, () => (++pedidas === 1 ? HttpResponse.error() : HttpResponse.json(crearRol()))),
    );
    renderizarApp(`${RUTA}/rol-1`);
    await userEvent.click(await screen.findByRole('button', { name: 'Reintentar' }));
    expect(await screen.findByLabelText('Nombre')).toHaveValue('Encargado');
  });
});

describe('PA-53 Eliminar un rol', () => {
  const eliminar = () => screen.getByRole('button', { name: 'Eliminar rol' });

  it('Eliminar_con_confirmacion', async () => {
    entrarDuenio();
    const pedidos = alEnviar('delete', () => new HttpResponse(null, { status: 204 }));
    const { router } = await abrir();
    await userEvent.click(eliminar());
    expect(await cuadro()).toHaveTextContent('¿Eliminar el rol Encargado?');
    await userEvent.click(screen.getByRole('button', { name: 'Volver' }));
    expect(pedidos).toHaveLength(0);

    await userEvent.click(eliminar());
    const boton = within(await cuadro()).getByRole('button', { name: 'Eliminar' });
    act(() => {
      boton.click();
      boton.click();
    });
    expect(await screen.findByText('Rol Encargado eliminado.')).toBeInTheDocument();
    expect(pedidos).toHaveLength(1);
    await waitFor(() => expect(router.state.location.pathname).toBe(RUTA));
  });

  it('Si_lo_asignan_entretanto_dice_por_que_no', async () => {
    entrarDuenio();
    const servido = await abrir();
    const motivo = "El rol 'Encargado' está asignado a 1 persona(s).";
    const pedidos = alEnviar('delete', () => problema(409, { detail: motivo }));
    servido.actual = crearRol({ asignaciones: 1 });
    await userEvent.click(eliminar());
    const boton = () => screen.getByRole('button', { name: 'Eliminar' });
    await userEvent.click(boton());
    expect(await screen.findByRole('alert')).toHaveTextContent(motivo);
    await userEvent.click(boton()); // el candado se soltó
    await waitFor(() => expect(pedidos).toHaveLength(2));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Volver' })).toBeEnabled());
    await userEvent.click(screen.getByRole('button', { name: 'Volver' }));
    expect(await screen.findByText(/Tiene 1 asignación: antes de eliminarlo/)).toBeVisible();
  });

  it.each([
    ['base', { esSistema: true, asignaciones: 2 }, /Es un rol base del sistema/],
    ['asignado', { asignaciones: 2 }, /Tiene 2 asignaciones: antes de eliminarlo/],
  ])('Rol_base_o_asignado_no_se_elimina_y_dice_por_que (%s)', async (_, cambios, motivo) => {
    entrarDuenio();
    await abrir(crearRol(cambios));
    expect(screen.getByText(motivo)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Eliminar rol' })).not.toBeInTheDocument();
  });
});
