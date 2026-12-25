import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import type { MesaDto } from '@/api/generado/modelos';
import { config } from '@/compartido/config';
import { iniciarSesion } from '@/features/auth';
import { crearAuth, permisosDeRol } from '@/test/datos';
import { crearQueryClientDePrueba, renderizarApp } from '@/test/renderizar';
import { servidor } from '@/test/servidor';

const urlMesas = `${config.apiUrl}/api/mesas`;

const mesa = (numero: number, cambios: Partial<MesaDto> = {}): MesaDto => ({
  id: `mesa-${numero}`,
  numero,
  capacidad: 4,
  zona: null,
  activa: true,
  pedidoActivoId: null,
  proximaReserva: null,
  pedidoActivo: null,
  version: 7,
  ...cambios,
});
const delLocal = [
  mesa(3, { capacidad: 1 }),
  mesa(2, { zona: 'Terraza' }),
  mesa(1, { zona: 'Terraza', activa: false }),
];

const problema = (status: number, cuerpo: Record<string, unknown>) =>
  HttpResponse.json(
    { status, title: 'Title en inglés', ...cuerpo },
    { status, headers: { 'Content-Type': 'application/problem+json' } },
  );

const entrar = () => iniciarSesion(crearAuth({ permisos: permisosDeRol.administradorLocal }));

let mesas: MesaDto[] = [];
/** Otra persona cambia la mesa: la próxima lectura ya la trae distinta. */
function cambiaOtro(id: string, cambios: Partial<MesaDto>) {
  mesas = mesas.map((m) => (m.id === id ? { ...m, ...cambios, version: m.version + 1 } : m));
}

/** Las mesas viven en el "servidor"; sin IncluirInactivas no manda las inactivas, como el backend. */
async function abrir(
  iniciales: MesaDto[] = delLocal,
  rechazo?: () => Response | undefined,
  queryClient = crearQueryClientDePrueba(),
) {
  entrar();
  mesas = iniciales;
  const envios: { metodo: string; id?: string; cuerpo: unknown }[] = [];
  servidor.use(
    http.get(urlMesas, ({ request }) => {
      const todas = new URL(request.url).searchParams.get('IncluirInactivas') === 'true';
      return HttpResponse.json(mesas.filter((m) => todas || m.activa));
    }),
    http.post(urlMesas, async ({ request }) => {
      const cuerpo = (await request.json()) as Partial<MesaDto>;
      envios.push({ metodo: 'POST', cuerpo });
      const no = rechazo?.();
      if (no) return no;
      const nueva = mesa(cuerpo.numero!, cuerpo);
      mesas = [...mesas, nueva];
      return HttpResponse.json(nueva, { status: 201 });
    }),
    http.put(`${urlMesas}/:id`, async ({ params, request }) => {
      const cuerpo = (await request.json()) as Partial<MesaDto>;
      envios.push({ metodo: 'PUT', id: String(params.id), cuerpo });
      const no = rechazo?.();
      if (no) return no;
      mesas = mesas.map((m) =>
        m.id === params.id ? { ...m, ...cuerpo, version: m.version + 1 } : m,
      );
      return HttpResponse.json(mesas.find((m) => m.id === params.id));
    }),
  );
  renderizarApp('/administracion/mesas', { queryClient });
  await waitFor(() => expect(screen.getByRole('button', { name: 'Nueva mesa' })).toBeEnabled());
  return envios;
}

const tocar = (nombre: string) => userEvent.click(screen.getByRole('button', { name: nombre }));
const campo = (etiqueta: string) => screen.getByLabelText(etiqueta);
async function escribir(etiqueta: string, texto: string) {
  await userEvent.clear(campo(etiqueta));
  if (texto) await userEvent.type(campo(etiqueta), texto);
}

describe('PA-34 Mesas del local', () => {
  it('Lista_las_mesas_por_zona_con_las_inactivas', async () => {
    await abrir();

    expect(screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)).toEqual([
      'Terraza',
      'Sin zona',
    ]);
    const terraza = within(screen.getByRole('list', { name: 'Terraza' })).getAllByRole('listitem');
    expect(terraza[0]).toHaveTextContent(/Mesa 1 4 personas Inactiva/);
    expect(terraza[1]).toHaveTextContent(/Mesa 2 4 personas/);
    expect(terraza[1]).not.toHaveTextContent('Inactiva');
    expect(screen.getByRole('list', { name: 'Sin zona' })).toHaveTextContent('Mesa 3 1 persona');
  });

  it('Crear_envia_los_datos', async () => {
    const envios = await abrir();
    await tocar('Nueva mesa');
    expect(campo('Número')).toHaveValue('4'); // la siguiente
    expect(screen.queryByRole('switch')).not.toBeInTheDocument();
    // Sugiere las zonas que ya existen, sin repetir.
    const sugeridas = document.getElementById(campo('Zona (opcional)').getAttribute('list')!);
    expect([...sugeridas!.children].map((o) => o.getAttribute('value'))).toEqual(['Terraza']);

    await escribir('Personas', '6');
    await escribir('Zona (opcional)', ' Salón ');
    await tocar('Crear mesa');

    expect(await screen.findByText('Mesa creada.')).toBeInTheDocument();
    expect(envios).toEqual([
      { metodo: 'POST', cuerpo: { numero: 4, capacidad: 6, zona: 'Salón' } },
    ]);
    expect(await screen.findByRole('list', { name: 'Salón' })).toHaveTextContent('Mesa 4');
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
  });

  it('Editar_envia_los_datos', async () => {
    const envios = await abrir();
    await tocar('Editar mesa 2');
    expect(campo('Zona (opcional)')).toHaveValue('Terraza');
    await escribir('Zona (opcional)', '');
    await escribir('Personas', '2');
    await tocar('Guardar');

    expect(await screen.findByText('Mesa guardada.')).toBeInTheDocument();
    expect(envios).toEqual([
      {
        metodo: 'PUT',
        id: 'mesa-2',
        cuerpo: { numero: 2, capacidad: 2, zona: null, activa: true, version: 7 },
      },
    ]);
  });

  it('Desactivar_pide_confirmacion', async () => {
    const envios = await abrir();
    await tocar('Editar mesa 2');
    await userEvent.click(screen.getByRole('switch', { name: 'Activa' }));
    await tocar('Guardar');

    expect(
      await screen.findByRole('heading', { name: '¿Desactivar la mesa 2?' }),
    ).toBeInTheDocument();
    await tocar('Volver');
    expect(envios).toHaveLength(0);
    await tocar('Guardar');
    await userEvent.click(await screen.findByRole('button', { name: 'Desactivar mesa' }));

    expect(await screen.findByText('Mesa guardada.')).toBeInTheDocument();
    expect(envios[0]?.cuerpo).toMatchObject({ activa: false });
  });

  it('Activar_no_pide_confirmacion', async () => {
    const envios = await abrir();
    await tocar('Editar mesa 1');
    await userEvent.click(screen.getByRole('switch', { name: 'Activa' }));
    await tocar('Guardar');

    expect(await screen.findByText('Mesa guardada.')).toBeInTheDocument();
    expect(envios[0]?.cuerpo).toMatchObject({ activa: true });
  });

  it.each([
    ['Número', '0', 9999],
    ['Número', '1.5', 9999],
    ['Número', '', 9999],
    ['Personas', '0', 50],
    ['Personas', '51', 50],
  ])('Datos_invalidos_no_se_envian %s "%s"', async (etiqueta, valor, maximo) => {
    const envios = await abrir();
    await tocar('Nueva mesa');
    await escribir(etiqueta, valor);
    await tocar('Crear mesa');

    expect(
      await screen.findByText(`Escribe un número entero de 1 a ${maximo}.`),
    ).toBeInTheDocument();
    expect(campo(etiqueta)).toHaveAttribute('aria-invalid', 'true');
    expect(envios).toHaveLength(0);
  });

  it('Error_409_numero_repetido', async () => {
    const motivo = 'Ya existe la mesa 2 en este local.';
    await abrir(delLocal, () => problema(409, { detail: motivo }));
    await tocar('Nueva mesa');
    await escribir('Número', '2');
    await tocar('Crear mesa');

    expect(await screen.findByRole('alert')).toHaveTextContent(motivo);
    expect(campo('Número')).toHaveValue('2');
    expect(screen.getByRole('button', { name: 'Crear mesa' })).toBeEnabled();
  });

  it('Error_422_mesa_en_uso', async () => {
    const motivo = 'No puedes desactivar la mesa 2: tiene un pedido sin cerrar.';
    const envios = await abrir(delLocal, () => problema(422, { detail: motivo }));
    await tocar('Editar mesa 2');
    await userEvent.click(screen.getByRole('switch', { name: 'Activa' }));
    await tocar('Guardar');
    await userEvent.click(await screen.findByRole('button', { name: 'Desactivar mesa' }));

    // Vuelve al formulario, con el motivo y lo elegido; y se puede reintentar.
    expect(await screen.findByRole('alert')).toHaveTextContent(motivo);
    expect(screen.getByRole('switch', { name: 'Activa' })).not.toBeChecked();
    await tocar('Guardar');
    await userEvent.click(await screen.findByRole('button', { name: 'Desactivar mesa' }));
    await waitFor(() => expect(envios).toHaveLength(2));
  });

  it('Guarda_con_la_version_con_que_se_abrio', async () => {
    const envios = await abrir();
    for (const personas of ['2', '3']) {
      await tocar('Editar mesa 2');
      await escribir('Personas', personas);
      await tocar('Guardar');
      await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument());
      await screen.findByText(`${personas} personas`);
    }

    expect(envios.map((e) => e.cuerpo)).toMatchObject([{ version: 7 }, { version: 8 }]);
  });

  it('Cambio_ajeno_avisa_y_no_guarda_hasta_cargarlo', async () => {
    const respuestas = [problema(409, { detail: 'Otra persona modificó esta mesa.' })];
    const envios = await abrir(delLocal, () => respuestas.shift());
    await tocar('Editar mesa 2');
    await escribir('Personas', '2');
    cambiaOtro('mesa-2', { capacidad: 8 });
    await tocar('Guardar');

    const cargar = await screen.findByRole('button', { name: 'Cargar la mesa actual' });
    expect(screen.getByRole('alert')).toHaveTextContent('Otra persona cambió esta mesa');
    expect(screen.getByRole('button', { name: 'Guardar' })).toBeDisabled();
    expect(campo('Personas')).toHaveValue('2'); // lo escrito sigue ahí hasta decidir
    await userEvent.click(cargar);
    expect(campo('Personas')).toHaveValue('8');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();

    await escribir('Zona (opcional)', 'Patio');
    await tocar('Guardar');
    expect(await screen.findByText('Mesa guardada.')).toBeInTheDocument();
    expect(envios.map((e) => e.cuerpo)).toMatchObject([
      { version: 7, capacidad: 2 },
      { version: 8, capacidad: 8, zona: 'Patio' },
    ]);
  });

  it('Si_la_lista_se_recarga_con_el_cuadro_abierto_tambien_avisa', async () => {
    const queryClient = crearQueryClientDePrueba();
    const envios = await abrir(delLocal, undefined, queryClient);
    await tocar('Editar mesa 2');
    cambiaOtro('mesa-2', { capacidad: 8 });
    await act(() => queryClient.invalidateQueries());

    expect(await screen.findByRole('button', { name: 'Cargar la mesa actual' })).toBeEnabled();
    expect(screen.getByRole('button', { name: 'Guardar' })).toBeDisabled();
    expect(envios).toHaveLength(0);
  });

  it('Si_cambia_con_la_confirmacion_abierta_no_pisa_el_cambio', async () => {
    const queryClient = crearQueryClientDePrueba();
    const rechazo = () => problema(409, { detail: 'Otra persona.' });
    const envios = await abrir(delLocal, rechazo, queryClient);
    await tocar('Editar mesa 2');
    await userEvent.click(screen.getByRole('switch', { name: 'Activa' }));
    await tocar('Guardar');
    const desactivar = await screen.findByRole('button', { name: 'Desactivar mesa' });
    cambiaOtro('mesa-2', { capacidad: 8 });
    await act(() => queryClient.invalidateQueries());
    await screen.findByText('8 personas');
    await userEvent.click(desactivar);

    expect(await screen.findByRole('button', { name: 'Cargar la mesa actual' })).toBeEnabled();
    expect(envios.map((e) => e.cuerpo)).toMatchObject([{ version: 7 }]); // la que vio, no la nueva
    expect(screen.getByRole('button', { name: 'Guardar' })).toBeDisabled();
  });

  it('Doble_toque_crea_una_sola', async () => {
    const envios = await abrir();
    await tocar('Nueva mesa');
    const crear = screen.getByRole('button', { name: 'Crear mesa' });
    fireEvent.click(crear);
    fireEvent.click(crear);

    expect(await screen.findByText('Mesa creada.')).toBeInTheDocument();
    expect(envios).toHaveLength(1);
  });

  it('Vacio_lo_dice', async () => {
    await abrir([]);
    expect(screen.getByText(/Aún no hay mesas en este local/)).toBeInTheDocument();
    await tocar('Nueva mesa');
    expect(campo('Número')).toHaveValue('1');
  });

  it('Error_muestra_reintentar', async () => {
    entrar();
    servidor.use(http.get(urlMesas, () => HttpResponse.error()));
    renderizarApp('/administracion/mesas');

    const aviso = await screen.findByRole('alert');
    expect(screen.getByRole('button', { name: 'Nueva mesa' })).toBeDisabled();
    servidor.use(http.get(urlMesas, () => HttpResponse.json(delLocal)));
    await userEvent.click(within(aviso).getByRole('button', { name: 'Reintentar' }));
    expect(await screen.findByText('Mesa 2')).toBeInTheDocument();
  });

  it('Sin_mesas_gestionar_no_entra', async () => {
    iniciarSesion(crearAuth({ permisos: ['usuarios.gestionar'] }));
    renderizarApp('/administracion/mesas');

    expect(
      await screen.findByRole('heading', { name: 'No tienes permiso para ver esta sección' }),
    ).toBeInTheDocument();
  });

  it('Se_llega_desde_administracion_solo_con_mesas_gestionar', async () => {
    iniciarSesion(crearAuth({ permisos: ['mesas.gestionar'] }));
    renderizarApp('/administracion');

    expect(await screen.findByRole('link', { name: /^Mesas/ })).toHaveAttribute(
      'href',
      '/administracion/mesas',
    );
    expect(screen.queryByRole('link', { name: /^Personal/ })).not.toBeInTheDocument();
    expect(screen.queryByText(/Los roles/)).not.toBeInTheDocument();
  });
});
