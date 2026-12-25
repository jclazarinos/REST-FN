import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { delay, http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import type { ClienteDto } from '@/api/generado/modelos';
import { config } from '@/compartido/config';
import { hoyEnLima } from '@/compartido/formato';
import { iniciarSesion } from '@/features/auth';
import { crearAuth, permisosDeRol } from '@/test/datos';
import { renderizarApp } from '@/test/renderizar';
import { servidor } from '@/test/servidor';
import { cliente, entrarCajero, urlClientes } from '../datos-de-prueba';

const url = `${urlClientes}/cli-1`;
const RUC = '20131312955';

function problema(status: number, cuerpo: Record<string, unknown> = {}) {
  return HttpResponse.json(
    { status, title: 'Title en inglés', ...cuerpo },
    { status, headers: { 'Content-Type': 'application/problem+json' } },
  );
}
const ok =
  (c: ClienteDto, status = 200) =>
  () =>
    HttpResponse.json(c, { status });

/** Responde, en orden, a cada escritura y anota sus cuerpos. Sirve también el listado. */
function alEnviar(accion: 'crear' | 'guardar' | 'anonimizar', ...respuestas: (() => Response)[]) {
  const cuerpos: unknown[] = [];
  const [metodo, ruta] = {
    crear: ['post', urlClientes],
    guardar: ['put', url],
    anonimizar: ['post', `${url}/anonimizar`],
  }[accion] as ['post' | 'put', string];
  servidor.use(
    http.get(urlClientes, () =>
      HttpResponse.json({ items: [cliente()], pagina: 1, tamano: 20, total: 1 }),
    ),
    http[metodo](ruta, async ({ request }) => {
      const texto = await request.text();
      const responder = respuestas[Math.min(cuerpos.length, respuestas.length - 1)]!;
      cuerpos.push(texto ? JSON.parse(texto) : null);
      await delay(20);
      return responder();
    }),
  );
  return cuerpos;
}

async function abrirNuevo() {
  const router = renderizarApp('/clientes/nuevo');
  await screen.findByRole('heading', { name: 'Nuevo cliente' });
  return router;
}

/** La ficha que tiene el servidor, que se puede cambiar. */
async function abrir(inicial: ClienteDto) {
  const servida = { actual: inicial };
  servidor.use(http.get(url, () => HttpResponse.json(servida.actual)));
  renderizarApp('/clientes/cli-1');
  await screen.findByRole('heading', { name: inicial.nombres });
  return servida;
}

const numero = () => screen.getByLabelText('Número de documento');
const nombre = () => screen.getByLabelText('Nombre o razón social');
const telefono = () => screen.getByLabelText('Teléfono (opcional)');
const correo = () => screen.getByLabelText('Correo (opcional)');
const promociones = () => screen.getByRole('switch', { name: 'Acepta recibir promociones' });
const nacimiento = () => screen.queryByLabelText('Fecha de nacimiento (opcional)');
const guardar = () => screen.getByRole('button', { name: 'Guardar' });
const registrar = () => screen.getByRole('button', { name: 'Registrar cliente' });
const documento = (texto: string) =>
  userEvent.selectOptions(screen.getByLabelText('Documento'), texto);

async function reescribir(campo: HTMLElement, texto: string) {
  await userEvent.clear(campo);
  await userEvent.type(campo, texto);
}

describe('PA-45 Registrar cliente', () => {
  it('Crear_envia_la_ficha', async () => {
    entrarCajero();
    const cuerpos = alEnviar('crear', ok(cliente(), 201));
    const router = await abrirNuevo();
    await userEvent.type(numero(), '12345678');
    await userEvent.type(nombre(), ' Rosa Quispe ');
    await userEvent.type(correo(), 'rosa@correo.pe');
    await userEvent.click(promociones());
    fireEvent.change(nacimiento()!, { target: { value: '1990-05-01' } });
    await userEvent.click(registrar());

    expect(await screen.findByText('Cliente Rosa Quispe registrado.')).toBeInTheDocument();
    expect(cuerpos).toEqual([
      {
        tipo: 'Cliente',
        tipoDoc: 'DNI',
        numDoc: '12345678',
        nombres: 'Rosa Quispe',
        telefono: null,
        email: 'rosa@correo.pe',
        aceptaPromociones: true,
        fechaNacimiento: '1990-05-01',
        usuarioId: null,
      },
    ]);
    expect(router.state.location.pathname).toBe('/clientes');
  });

  it('Sin_documento_no_envia_el_numero_escrito', async () => {
    entrarCajero();
    const cuerpos = alEnviar('crear', ok(cliente(), 201));
    await abrirNuevo();
    await userEvent.type(numero(), '123');
    await documento('Sin documento');
    expect(screen.queryByLabelText('Número de documento')).not.toBeInTheDocument();
    await userEvent.type(nombre(), 'Rosa');
    await userEvent.click(registrar());
    await waitFor(() => expect(cuerpos).toHaveLength(1));
    expect(cuerpos[0]).toMatchObject({ tipoDoc: null, numDoc: null, nombres: 'Rosa' });
  });

  it('Sin_nombre_con_DNI_se_envia', async () => {
    iniciarSesion(crearAuth({ permisos: ['clientes.gestionar'] }));
    const cuerpos = alEnviar('crear', ok(cliente({ nombres: 'NOMBRE DEL PADRON' }), 201));
    await abrirNuevo();
    await userEvent.type(numero(), '12345678');
    expect(screen.queryByRole('button', { name: 'Buscar nombre' })).not.toBeInTheDocument();
    expect(screen.getByText(/se completa con el documento/)).toBeInTheDocument();
    await userEvent.click(registrar());
    expect(await screen.findByText('Cliente NOMBRE DEL PADRON registrado.')).toBeInTheDocument();
    expect(cuerpos).toMatchObject([{ nombres: null, numDoc: '12345678' }]);
  });

  it('Datos_invalidos_no_se_envian', async () => {
    entrarCajero();
    const cuerpos = alEnviar('crear', ok(cliente(), 201));
    await abrirNuevo();
    await userEvent.type(numero(), '1234567');
    await userEvent.type(correo(), 'rosa');
    await userEvent.click(registrar());
    expect(await screen.findByText('Un DNI tiene 8 dígitos.')).toBeInTheDocument();
    expect(screen.getByText('Ese correo no es válido.')).toBeInTheDocument();

    await documento('RUC');
    await reescribir(numero(), '20131312956'); // el verificador no cuadra
    expect(await screen.findByText(/Ese RUC no es válido/)).toBeInTheDocument();
    await documento('Carné de extranjería');
    await reescribir(numero(), 'AB-12');
    expect(await screen.findByText(/tiene hasta 12 letras/)).toBeInTheDocument();
    expect(screen.getByText('Escribe el nombre del cliente.')).toBeInTheDocument(); // un CE no se consulta
    expect(cuerpos).toHaveLength(0);
  });

  it('Consentimiento_apagado_por_defecto_y_exige_contacto', async () => {
    entrarCajero();
    const cuerpos = alEnviar('crear', ok(cliente(), 201));
    await abrirNuevo();
    expect(promociones()).not.toBeChecked();
    expect(nacimiento()).not.toBeInTheDocument();
    await userEvent.type(numero(), '12345678');
    await userEvent.type(telefono(), '( - )');
    await userEvent.click(promociones());
    fireEvent.change(nacimiento()!, { target: { value: '2999-01-01' } });
    await userEvent.click(registrar());
    expect(
      await screen.findByText('Para enviarle promociones escribe un teléfono o un correo.'),
    ).toBeInTheDocument();
    expect(screen.getByText('La fecha de nacimiento no puede ser futura.')).toBeInTheDocument();
    expect(cuerpos).toHaveLength(0);

    // Escribir el correo, o apagar el consentimiento, también resuelve el error del teléfono.
    const falta = 'Para enviarle promociones escribe un teléfono o un correo.';
    await userEvent.type(correo(), 'rosa@correo.pe');
    await waitFor(() => expect(screen.queryByText(falta)).not.toBeInTheDocument());
    await userEvent.clear(correo());
    expect(await screen.findByText(falta)).toBeInTheDocument();
    await userEvent.click(promociones());
    await waitFor(() => expect(screen.queryByText(falta)).not.toBeInTheDocument());
    await userEvent.click(promociones());

    await reescribir(telefono(), '987 654 321');
    fireEvent.change(nacimiento()!, { target: { value: hoyEnLima() } });
    await userEvent.click(registrar());
    await waitFor(() => expect(cuerpos).toHaveLength(1));
    expect(cuerpos[0]).toMatchObject({ aceptaPromociones: true, telefono: '987 654 321' });
  });

  it('Doble_toque_guarda_una_vez', async () => {
    entrarCajero();
    const cuerpos = alEnviar('crear', ok(cliente(), 201));
    await abrirNuevo();
    await userEvent.type(numero(), '12345678');
    fireEvent.click(registrar());
    fireEvent.click(registrar());
    await screen.findByText('Cliente Rosa Quispe registrado.');
    expect(cuerpos).toHaveLength(1);
  });

  it('Error_400_en_su_campo_y_422_general', async () => {
    entrarCajero();
    const motivo = 'El DNI 12345678 no existe: revisa el número o indica el nombre del cliente.';
    const cuerpos = alEnviar(
      'crear',
      () => problema(400, { errors: { NumDoc: ['Ese número no sirve.'] } }),
      () => problema(422, { detail: motivo }),
      ok(cliente(), 201),
    );
    await abrirNuevo();
    await userEvent.type(numero(), '12345678');
    await userEvent.click(registrar());
    expect(await screen.findByText('Ese número no sirve.')).toBeInTheDocument();
    expect(numero()).toBeInvalid();
    await userEvent.click(registrar());
    expect(await screen.findByRole('alert')).toHaveTextContent(motivo);
    await userEvent.click(registrar());
    expect(await screen.findByText('Cliente Rosa Quispe registrado.')).toBeInTheDocument();
    expect(cuerpos).toHaveLength(3);
  });
});

describe('PA-45 Buscar el nombre', () => {
  const urlDocumento = `${config.apiUrl}/api/documentos/:tipo/:numero`;
  const padron = (cambios = {}) => ({
    tipo: 'RUC',
    numero: RUC,
    nombre: 'EMPRESA S.A.C.',
    direccion: null,
    estado: 'ACTIVO',
    condicion: 'HABIDO',
    alertas: [],
    desdeCache: false,
    desactualizado: false,
    consultadoEn: '2026-12-01T12:00:00Z',
    ...cambios,
  });
  const boton = () => screen.getByRole('button', { name: 'Buscar nombre' });

  it('Buscar_nombre_solo_con_comprobantes_emitir', async () => {
    entrarCajero();
    const pedidos: unknown[] = [];
    servidor.use(
      http.get(urlDocumento, ({ params }) => {
        pedidos.push(params);
        return HttpResponse.json(
          padron({ alertas: ['RUC NO HABIDO: revisa.'], desactualizado: true }),
        );
      }),
    );
    await abrirNuevo();
    await documento('RUC');
    expect(boton()).toBeDisabled();
    await userEvent.type(numero(), RUC);
    await userEvent.click(boton());

    await waitFor(() => expect(nombre()).toHaveValue('EMPRESA S.A.C.'));
    expect(pedidos).toEqual([{ tipo: 'RUC', numero: RUC }]);
    expect(screen.getByText('RUC NO HABIDO: revisa.')).toBeInTheDocument();
    expect(screen.getByText(/posiblemente desactualizado/)).toBeInTheDocument();

    await userEvent.type(numero(), '{Backspace}'); // ya es otro documento
    expect(screen.queryByText('RUC NO HABIDO: revisa.')).not.toBeInTheDocument();
    await documento('Carné de extranjería');
    expect(screen.queryByRole('button', { name: 'Buscar nombre' })).not.toBeInTheDocument();
  });

  it('Un_nombre_que_llega_tarde_no_se_pone_a_otro_documento', async () => {
    entrarCajero();
    servidor.use(
      http.get(urlDocumento, async () => {
        await delay(150);
        return HttpResponse.json(padron());
      }),
    );
    await abrirNuevo();
    await documento('RUC');
    await userEvent.type(numero(), RUC);
    await userEvent.click(boton());
    await userEvent.type(numero(), '{Backspace}');
    await screen.findByRole('button', { name: 'Buscar nombre' }); // terminó la consulta
    expect(nombre()).toHaveValue('');
  });

  it.each([
    [404, 'No se encontró ese documento: revisa el número o escribe el nombre a mano.'],
    [503, 'No se pudo consultar el documento: escribe el nombre a mano.'],
  ])('Error_%i_deja_escribir_el_nombre', async (status, mensaje) => {
    entrarCajero();
    servidor.use(http.get(urlDocumento, () => problema(status)));
    await abrirNuevo();
    await userEvent.type(numero(), '12345678');
    await userEvent.click(boton());
    expect(await screen.findByText(mensaje)).toBeInTheDocument();
    expect(nombre()).toBeEnabled();
  });
});

describe('PA-45 Editar cliente', () => {
  const colaborador = () =>
    cliente({ tipo: 'Colaborador', usuarioId: 'usu-1', usuario: 'Rosa (mesera)' });

  it('Editar_envia_la_version_y_conserva_el_usuario', async () => {
    entrarCajero();
    const servida = await abrir(colaborador());
    const cuerpos = alEnviar(
      'guardar',
      ok({ ...colaborador(), telefono: '911111111', version: 8 }),
      ok({ ...colaborador(), telefono: '922222222', version: 9 }),
    );
    expect(guardar()).toBeDisabled();
    // El cajero ve quién es, pero no puede cambiarlo.
    const usuario = screen.getByRole('group', { name: 'Usuario del sistema' });
    expect(usuario).toHaveTextContent('Rosa (mesera)');
    expect(within(usuario).queryByRole('button')).not.toBeInTheDocument();

    await reescribir(telefono(), '911 111 111');
    servida.actual = { ...colaborador(), telefono: '911111111', version: 8 };
    await userEvent.click(guardar());
    expect(await screen.findByText('Cliente guardado.')).toBeInTheDocument();
    expect(telefono()).toHaveValue('911111111'); // como lo guardó el servidor
    expect(guardar()).toBeDisabled();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();

    await reescribir(telefono(), '922222222');
    await userEvent.click(guardar());
    await waitFor(() => expect(cuerpos).toHaveLength(2));
    expect(cuerpos).toMatchObject([
      { version: 7, usuarioId: 'usu-1', tipo: 'Colaborador', telefono: '911 111 111' },
      { version: 8, usuarioId: 'usu-1' },
    ]);
  });

  it('Guardar_no_hace_parpadear_el_aviso_de_cambio_ajeno', async () => {
    entrarCajero();
    await abrir(cliente());
    alEnviar('guardar', ok(cliente({ telefono: '911111111', version: 8 })));
    let visto = false;
    const vigia = new MutationObserver(() => {
      visto ||= !!screen.queryByText(/Otra persona cambió esta ficha/);
    });
    vigia.observe(document.body, { childList: true, subtree: true });
    await reescribir(telefono(), '911111111');
    await userEvent.click(guardar());
    await screen.findByText('Cliente guardado.');
    await waitFor(() => expect(guardar()).toBeDisabled());
    vigia.disconnect();
    expect(visto).toBe(false);
  });

  it('Error_409_obliga_a_cargar_la_ficha_actual', async () => {
    entrarCajero();
    const abierta = cliente({
      aceptaPromociones: true,
      consentimientoEn: '2026-12-02T15:00:00Z',
      fechaNacimiento: '1990-05-01',
    });
    const servida = await abrir(abierta);
    const cuerpos = alEnviar(
      'guardar',
      () => problema(409, { detail: 'Otra persona modificó esta ficha.' }),
      ok(cliente({ nombres: 'Rosa Q.', version: 10 })),
    );
    servida.actual = cliente({ version: 9 }); // otra persona retiró el consentimiento
    await reescribir(nombre(), 'Rosa Q.');
    await userEvent.click(guardar());

    const cargar = await screen.findByRole('button', { name: 'Cargar la ficha actual' });
    expect(guardar()).toBeDisabled(); // con lo viejo ya no se puede guardar
    await userEvent.click(cargar);
    expect(promociones()).not.toBeChecked();
    expect(nombre()).toHaveValue('Rosa Quispe');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();

    await reescribir(nombre(), 'Rosa Q.');
    await userEvent.click(guardar());
    expect(await screen.findByText('Cliente guardado.')).toBeInTheDocument();
    expect(cuerpos).toMatchObject([
      { version: 7, aceptaPromociones: true },
      { version: 9, aceptaPromociones: false },
    ]);
  });

  it('Error_409_por_documento_repetido_deja_corregirlo', async () => {
    entrarCajero();
    await abrir(cliente());
    const motivo = 'Ya hay un cliente registrado con el DNI 87654321.';
    const cuerpos = alEnviar(
      'guardar',
      () => problema(409, { detail: motivo }),
      ok(cliente({ numDoc: '87654322', version: 8 })),
    );
    await reescribir(numero(), '87654321');
    await userEvent.click(guardar());
    expect(await screen.findByRole('alert')).toHaveTextContent(motivo);
    await reescribir(numero(), '87654322');
    await userEvent.click(guardar());
    expect(await screen.findByText('Cliente guardado.')).toBeInTheDocument();
    expect(cuerpos).toMatchObject([{ version: 7 }, { version: 7, numDoc: '87654322' }]);
  });

  it('Retirar_consentimiento_avisa_y_quita_la_fecha', async () => {
    entrarCajero();
    await abrir(
      cliente({
        aceptaPromociones: true,
        consentimientoEn: '2026-12-02T15:00:00Z',
        fechaNacimiento: '1990-05-01',
      }),
    );
    const cuerpos = alEnviar('guardar', ok(cliente({ version: 8 })));
    expect(screen.getByText(/Aceptó el 02\/12\/2026/)).toBeInTheDocument();
    expect(nacimiento()).toHaveValue('1990-05-01');
    expect(screen.queryByText(/se retira su consentimiento/)).not.toBeInTheDocument();
    await userEvent.click(promociones());
    expect(screen.getByText(/se retira su consentimiento/)).toBeInTheDocument();
    await userEvent.click(guardar());
    await screen.findByText('Cliente guardado.');
    expect(cuerpos).toMatchObject([{ aceptaPromociones: false, fechaNacimiento: null }]);
    expect(screen.queryByText(/se retira su consentimiento/)).not.toBeInTheDocument();
  });

  it('Pasar_a_cliente_avisa_que_se_desvincula', async () => {
    entrarCajero();
    await abrir(colaborador());
    const cuerpos = alEnviar('guardar', ok(cliente({ version: 8 })));
    await userEvent.selectOptions(screen.getByLabelText('Tipo'), 'Cliente');
    expect(screen.getByText(/dejará de estar vinculado a Rosa \(mesera\)/)).toBeInTheDocument();
    await userEvent.click(guardar());
    await screen.findByText('Cliente guardado.');
    expect(cuerpos).toMatchObject([{ tipo: 'Cliente', usuarioId: null }]);
  });

  it('Usuario_solo_lo_cambia_quien_gestiona_usuarios', async () => {
    iniciarSesion(crearAuth({ permisos: permisosDeRol.administradorLocal }));
    await abrir(colaborador());
    const buscados: (string | null)[] = [];
    servidor.use(
      http.get(`${config.apiUrl}/api/usuarios`, ({ request }) => {
        const buscar = new URL(request.url).searchParams.get('Buscar');
        buscados.push(buscar);
        const items =
          buscar === 'nadie' ? [] : [{ id: 'usu-2', nombre: 'Luis Rojas', email: 'luis@r.local' }];
        return HttpResponse.json({ items, pagina: 1, tamano: 10, total: items.length });
      }),
    );
    const cuerpos = alEnviar(
      'guardar',
      ok({ ...colaborador(), usuarioId: 'usu-2', usuario: 'Luis Rojas', version: 8 }),
      ok({ ...colaborador(), usuarioId: null, usuario: null, version: 9 }),
    );
    await reescribir(telefono(), '911111111'); // con cambios sin guardar, Enter sí enviaría la ficha
    await userEvent.click(screen.getByRole('button', { name: 'Cambiar' }));
    const busqueda = screen.getByLabelText('Buscar en el personal');
    await userEvent.type(busqueda, 'nadie{Enter}');
    expect(await screen.findByText('Nadie del personal coincide.')).toBeInTheDocument();
    await reescribir(busqueda, 'luis');
    await userEvent.click(await screen.findByRole('button', { name: 'Elegir a Luis Rojas' }));
    expect(screen.queryByLabelText('Buscar en el personal')).not.toBeInTheDocument();
    expect(buscados).toContain('luis');
    expect(cuerpos).toHaveLength(0); // ni Enter ni elegir guardan la ficha

    await userEvent.click(guardar());
    await screen.findByText('Cliente guardado.');
    await userEvent.click(screen.getByRole('button', { name: 'Desvincular' }));
    expect(screen.getByText('Sin usuario vinculado')).toBeInTheDocument();
    await userEvent.click(guardar());
    await waitFor(() => expect(cuerpos).toHaveLength(2));
    expect(cuerpos).toMatchObject([{ usuarioId: 'usu-2' }, { usuarioId: null }]);
  });

  it('Error_404_no_existe', async () => {
    entrarCajero();
    servidor.use(http.get(url, () => problema(404, { detail: 'No se encontró.' })));
    renderizarApp('/clientes/cli-1');
    const aviso = await screen.findByRole('alert');
    expect(aviso).toHaveTextContent('Este cliente no existe.');
    expect(within(aviso).getByRole('link', { name: 'Ver los clientes' })).toBeInTheDocument();
  });
});

describe('PA-45 Anonimizar cliente', () => {
  const anonimo = () =>
    cliente({
      nombres: 'Cliente anonimizado',
      tipoDoc: null,
      numDoc: null,
      telefono: null,
      anonimizado: true,
      version: 8,
    });

  it('Anonimizar_pide_confirmacion', async () => {
    entrarCajero();
    await abrir(cliente());
    const cuerpos = alEnviar('anonimizar', ok(anonimo()));
    await userEvent.click(screen.getByRole('button', { name: 'Anonimizar cliente' }));
    const dialogo = await screen.findByRole('alertdialog', { name: '¿Anonimizar a Rosa Quispe?' });
    expect(dialogo).toHaveTextContent(/No se puede deshacer/);
    expect(dialogo).toHaveTextContent(/Se conservan los comprobantes ya emitidos/);
    expect(cuerpos).toHaveLength(0);
    const confirmar = within(dialogo).getByRole('button', { name: 'Anonimizar' });
    fireEvent.click(confirmar);
    fireEvent.click(confirmar); // doble toque: uno solo

    expect(await screen.findByText('Cliente anonimizado.')).toBeInTheDocument();
    expect(await screen.findByText(/no se puede editar/)).toBeInTheDocument();
    expect(screen.queryByRole('form')).not.toBeInTheDocument();
    expect(cuerpos).toHaveLength(1);
  });

  it('Anonimizado_en_solo_lectura', async () => {
    entrarCajero();
    await abrir(anonimo());
    expect(screen.getByText('Anonimizado')).toBeInTheDocument();
    expect(screen.queryByRole('form')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Anonimizar cliente' })).not.toBeInTheDocument();
  });

  it('Error_422_al_anonimizar_muestra_el_motivo_y_deja_reintentar', async () => {
    entrarCajero();
    await abrir(cliente());
    const motivo = 'No se pudo anonimizar.';
    const cuerpos = alEnviar('anonimizar', () => problema(422, { detail: motivo }), ok(anonimo()));
    await userEvent.click(screen.getByRole('button', { name: 'Anonimizar cliente' }));
    const dialogo = await screen.findByRole('alertdialog');
    await userEvent.click(within(dialogo).getByRole('button', { name: 'Anonimizar' }));
    expect(await within(dialogo).findByRole('alert')).toHaveTextContent(motivo);
    await userEvent.click(within(dialogo).getByRole('button', { name: 'Anonimizar' }));
    expect(await screen.findByText(/no se puede editar/)).toBeInTheDocument();
    expect(cuerpos).toHaveLength(2);
  });
});
