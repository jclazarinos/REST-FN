import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { delay, http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import type { PromocionDto } from '@/api/generado/modelos';
import { hoyEnLima } from '@/compartido/formato';
import { localMiraflores, localPrincipal } from '@/test/datos';
import { renderizarApp } from '@/test/renderizar';
import { servidor } from '@/test/servidor';
import { duenio, promocion, urlPromociones } from '../datos-de-prueba';

const url = `${urlPromociones}/promo-1`;
const LEJANO = { localId: 'local-lejano', nombre: 'Trujillo' };

function problema(status: number, cuerpo: Record<string, unknown> = {}) {
  return HttpResponse.json(
    { status, title: 'Title en inglés', ...cuerpo },
    { status, headers: { 'Content-Type': 'application/problem+json' } },
  );
}

/** Responde, en orden, a cada escritura y anota sus cuerpos. Sirve también el listado. */
function alEnviar(metodo: 'post' | 'put' | 'delete', ...respuestas: (() => Response)[]) {
  const cuerpos: unknown[] = [];
  servidor.use(
    http.get(urlPromociones, () =>
      HttpResponse.json({ items: [promocion()], pagina: 1, tamano: 20, total: 1 }),
    ),
    http[metodo](metodo === 'post' ? urlPromociones : url, async ({ request }) => {
      const texto = await request.text();
      const responder = respuestas[Math.min(cuerpos.length, respuestas.length - 1)]!;
      cuerpos.push(texto ? JSON.parse(texto) : null);
      await delay(20);
      return responder();
    }),
  );
  return cuerpos;
}
const ok =
  (p: PromocionDto, status = 200) =>
  () =>
    HttpResponse.json(p, { status });

async function abrirNueva() {
  const router = renderizarApp('/promociones/nueva');
  await screen.findByRole('heading', { name: 'Nueva promoción' });
  return router;
}

/** La promoción que tiene el servidor, que se puede cambiar. */
async function abrir(inicial: PromocionDto) {
  const servida = { actual: inicial };
  servidor.use(http.get(url, () => HttpResponse.json(servida.actual)));
  const router = renderizarApp('/promociones/promo-1');
  await screen.findByRole('heading', { name: inicial.nombre });
  return { router, servida };
}

const fecha = (etiqueta: RegExp | string, valor: string) =>
  fireEvent.change(screen.getByLabelText(etiqueta), { target: { value: valor } });

async function llenar() {
  await userEvent.type(screen.getByLabelText('Nombre'), ' Verano ');
  await userEvent.type(screen.getByLabelText('Porcentaje'), '12,5');
  await userEvent.click(screen.getByRole('checkbox', { name: 'Miraflores' }));
}

describe('PA-43 Crear promoción', () => {
  it('Crear_envia_los_datos_y_vuelve_a_la_lista', async () => {
    duenio();
    const cuerpos = alEnviar('post', ok(promocion(), 201));
    const router = await abrirNueva();
    await llenar();
    await userEvent.type(screen.getByLabelText('Descripción (opcional)'), 'Solo enero');
    fecha('Desde', '2099-01-01');
    fecha('Hasta (opcional)', '2099-01-31');
    await userEvent.selectOptions(screen.getByLabelText('Para quién'), 'Colaboradores');
    await userEvent.click(screen.getByRole('button', { name: 'Crear promoción' }));

    expect(await screen.findByText('Promoción creada.')).toBeInTheDocument();
    expect(cuerpos).toEqual([
      {
        nombre: 'Verano',
        descripcion: 'Solo enero',
        tipoDescuento: 'Porcentaje',
        valor: 12.5,
        vigenteDesde: '2099-01-01',
        vigenteHasta: '2099-01-31',
        dirigidaA: 'Colaboradores',
        activa: true,
        locales: [localMiraflores.id],
      },
    ]);
    expect(router.state.location.pathname).toBe('/promociones');
  });

  it('Por_defecto_empieza_hoy_no_vence_y_con_un_solo_local_ya_esta_elegido', async () => {
    duenio([localPrincipal]);
    const cuerpos = alEnviar('post', ok(promocion(), 201));
    await abrirNueva();
    await userEvent.type(screen.getByLabelText('Nombre'), 'Verano');
    await userEvent.selectOptions(
      screen.getByLabelText('Tipo de descuento'),
      'Monto fijo en soles',
    );
    await userEvent.type(screen.getByLabelText('Monto'), '150');
    await userEvent.click(screen.getByRole('button', { name: 'Crear promoción' }));

    await waitFor(() => expect(cuerpos).toHaveLength(1));
    expect(cuerpos[0]).toMatchObject({
      tipoDescuento: 'MontoFijo',
      valor: 150, // el tope de 100 es solo del porcentaje
      descripcion: null,
      vigenteDesde: hoyEnLima(),
      vigenteHasta: null,
      locales: [localPrincipal.id],
    });
  });

  it('El_ejemplo_distingue_porcentaje_de_soles', async () => {
    duenio();
    await abrirNueva();
    expect(screen.queryByText(/En un pedido de/)).not.toBeInTheDocument();
    await userEvent.type(screen.getByLabelText('Porcentaje'), '20');
    expect(screen.getByText(/^En un pedido de S\/\s80\.00 descuenta S\/\s16\.00\.$/)).toBeVisible();

    const tipo = screen.getByLabelText('Tipo de descuento');
    await userEvent.selectOptions(tipo, 'Monto fijo en soles');
    expect(screen.getByText(/descuenta S\/\s20\.00\.$/)).toBeVisible();

    await userEvent.type(screen.getByLabelText('Monto'), '0'); // S/ 200: nunca más que el pedido
    expect(screen.getByText(/descuenta S\/\s80\.00\.$/)).toBeVisible();
    await userEvent.selectOptions(tipo, 'Porcentaje'); // 200 % no existe
    expect(screen.queryByText(/En un pedido de/)).not.toBeInTheDocument();
  });

  it('Avisa_del_100_y_de_una_fecha_pasada_sin_bloquear', async () => {
    duenio();
    const cuerpos = alEnviar('post', ok(promocion(), 201));
    await abrirNueva();
    await userEvent.type(screen.getByLabelText('Nombre'), 'Cortesía');
    await userEvent.type(screen.getByLabelText('Porcentaje'), '10');
    expect(screen.queryByText(/sale gratis/)).not.toBeInTheDocument();
    await userEvent.type(screen.getByLabelText('Porcentaje'), '0');
    expect(screen.getByText('Con 100 % el pedido sale gratis.')).toBeInTheDocument();

    fecha('Desde', '2020-01-01');
    fecha('Hasta (opcional)', hoyEnLima());
    expect(screen.queryByText(/ya pasó/)).not.toBeInTheDocument(); // hoy todavía vale
    fecha('Hasta (opcional)', '2020-01-31');
    expect(screen.getByText(/Esa fecha de fin ya pasó/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('switch', { name: 'Activa' }));
    expect(screen.queryByText(/ya pasó/)).not.toBeInTheDocument(); // apagada no la ofrece nadie

    await userEvent.click(screen.getByRole('checkbox', { name: 'Local principal' }));
    await userEvent.click(screen.getByRole('button', { name: 'Crear promoción' }));
    await waitFor(() => expect(cuerpos).toHaveLength(1));
    expect(cuerpos[0]).toMatchObject({ valor: 100, vigenteHasta: '2020-01-31', activa: false });
  });

  it('Datos_invalidos_no_se_envian', async () => {
    duenio();
    const cuerpos = alEnviar('post', ok(promocion(), 201));
    await abrirNueva();
    const crear = screen.getByRole('button', { name: 'Crear promoción' });
    fecha('Desde', '');
    await userEvent.click(crear);
    expect(await screen.findByText('Escribe el nombre de la promoción.')).toBeInTheDocument();
    expect(screen.getByText('Escribe el monto.')).toBeInTheDocument();
    expect(screen.getByText('Elige desde qué día vale.')).toBeInTheDocument();
    expect(screen.getByText('Elige al menos un local.')).toBeInTheDocument();

    await llenar();
    fecha('Desde', '2099-02-01');
    fecha('Hasta (opcional)', '2099-01-31');
    const porcentaje = screen.getByLabelText('Porcentaje');
    await userEvent.clear(porcentaje);
    await userEvent.type(porcentaje, '100.01');
    await userEvent.click(crear);
    expect(await screen.findByText('Un porcentaje no puede pasar de 100.')).toBeInTheDocument();
    expect(
      screen.getByText('La fecha de fin no puede ser anterior a la de inicio.'),
    ).toBeInTheDocument();
    expect(cuerpos).toHaveLength(0);
  });

  it('Doble_toque_guarda_una_vez', async () => {
    duenio();
    const cuerpos = alEnviar('post', ok(promocion(), 201));
    await abrirNueva();
    await llenar();
    const crear = screen.getByRole('button', { name: 'Crear promoción' });
    fireEvent.click(crear);
    fireEvent.click(crear);
    await screen.findByText('Promoción creada.');
    expect(cuerpos).toHaveLength(1);
  });

  it('Error_400_en_su_campo', async () => {
    duenio();
    const cuerpos = alEnviar(
      'post',
      () => problema(400, { errors: { Nombre: ['Ese nombre no sirve.'] } }),
      ok(promocion(), 201),
    );
    await abrirNueva();
    await llenar();
    await userEvent.click(screen.getByRole('button', { name: 'Crear promoción' }));
    expect(await screen.findByText('Ese nombre no sirve.')).toBeInTheDocument();
    expect(screen.getByLabelText('Nombre')).toBeInvalid();

    // El candado se soltó: se puede volver a intentar.
    await userEvent.click(screen.getByRole('button', { name: 'Crear promoción' }));
    expect(await screen.findByText('Promoción creada.')).toBeInTheDocument();
    expect(cuerpos).toHaveLength(2);
  });
});

describe('PA-43 Editar promoción', () => {
  it('Editar_conserva_los_locales_fuera_de_la_sesion', async () => {
    duenio();
    const sedes = [LEJANO, { localId: localPrincipal.id, nombre: localPrincipal.nombre }];
    await abrir(promocion({ sedes }));
    const cuerpos = alEnviar('put', ok(promocion({ sedes, valor: 25, situacion: 'Inactiva' })));
    const guardar = screen.getByRole('button', { name: 'Guardar' });
    expect(guardar).toBeDisabled();
    expect(screen.getByRole('checkbox', { name: /Trujillo \(no está entre/ })).toBeChecked();
    expect(screen.getByText(/conservan el descuento con que se aplicó/)).toBeInTheDocument();

    // Marcar y desmarcar no es un cambio.
    const principal = screen.getByRole('checkbox', { name: 'Local principal' });
    await userEvent.click(principal);
    expect(guardar).toBeEnabled();
    await userEvent.click(principal);
    expect(guardar).toBeDisabled();

    const porcentaje = screen.getByLabelText('Porcentaje');
    await userEvent.clear(porcentaje);
    await userEvent.type(porcentaje, '25');
    await userEvent.click(guardar);
    expect(await screen.findByText('Promoción guardada.')).toBeInTheDocument();
    expect(cuerpos).toEqual([
      expect.objectContaining({ valor: 25, locales: [localPrincipal.id, LEJANO.localId] }),
    ]);
    expect(screen.getByText('Inactiva')).toBeInTheDocument(); // la situación que devolvió el servidor
    expect(guardar).toBeDisabled();
  });

  it('Se_puede_volver_a_guardar', async () => {
    duenio();
    await abrir(promocion());
    const cuerpos = alEnviar(
      'put',
      ok(promocion({ activa: false, situacion: 'Inactiva', version: 8 })),
      ok(promocion({ version: 9 })),
    );
    const activa = screen.getByRole('switch', { name: 'Activa' });
    const guardar = screen.getByRole('button', { name: 'Guardar' });
    await userEvent.click(activa);
    await userEvent.click(guardar);
    await waitFor(() => expect(guardar).toBeDisabled());
    await screen.findByText('Promoción guardada.');
    await userEvent.click(activa);
    await userEvent.click(guardar);
    await waitFor(() => expect(cuerpos).toHaveLength(2));
    expect(cuerpos).toMatchObject([
      { activa: false, version: 7 },
      { activa: true, version: 8 }, // la que devolvió el guardado
    ]);
  });

  it('Cambio_ajeno_avisa_y_no_guarda_hasta_cargarlo', async () => {
    duenio();
    const { servida } = await abrir(promocion());
    const miraflores = { localId: localMiraflores.id, nombre: localMiraflores.nombre };
    const cuerpos = alEnviar(
      'put',
      () => problema(409, { detail: 'Otra persona modificó esta promoción.' }),
      ok(promocion({ version: 9 })),
    );
    const guardar = screen.getByRole('button', { name: 'Guardar' });
    await userEvent.click(screen.getByRole('switch', { name: 'Activa' }));
    // Otra persona solo cambió los locales.
    servida.actual = promocion({ sedes: [miraflores], version: 8 });
    await userEvent.click(guardar);

    const cargar = await screen.findByRole('button', { name: 'Cargar la promoción actual' });
    expect(screen.getByRole('alert')).toHaveTextContent('Otra persona cambió esta promoción');
    expect(guardar).toBeDisabled();
    expect(screen.getByRole('checkbox', { name: 'Local principal' })).toBeChecked();
    await userEvent.click(cargar);
    expect(screen.getByRole('checkbox', { name: 'Local principal' })).not.toBeChecked();
    expect(screen.getByRole('checkbox', { name: 'Miraflores' })).toBeChecked();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole('switch', { name: 'Activa' }));
    await userEvent.click(guardar);
    expect(await screen.findByText('Promoción guardada.')).toBeInTheDocument();
    expect(cuerpos).toMatchObject([
      { version: 7, locales: [localPrincipal.id] },
      { version: 8, locales: [localMiraflores.id], activa: false },
    ]);
  });

  it('Error_404_no_existe', async () => {
    duenio();
    servidor.use(http.get(url, () => problema(404, { detail: 'No se encontró.' })));
    renderizarApp('/promociones/promo-1');
    const aviso = await screen.findByRole('alert');
    expect(aviso).toHaveTextContent('Esta promoción no existe.');
    expect(within(aviso).getByRole('link', { name: 'Ver las promociones' })).toBeInTheDocument();
  });

  it('Error_404_al_guardar_muestra_el_motivo', async () => {
    duenio();
    await abrir(promocion());
    alEnviar('put', () => problema(404, { detail: 'No se encontró Local.' }));
    await userEvent.click(screen.getByRole('switch', { name: 'Activa' }));
    await userEvent.click(screen.getByRole('button', { name: 'Guardar' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('No se encontró Local.');
  });
});

describe('PA-43 Borrar promoción', () => {
  it('Borrar_solo_si_nunca_se_uso', async () => {
    duenio();
    await abrir(promocion({ usada: true }));
    expect(screen.getByText(/no se puede borrar/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Borrar promoción' })).not.toBeInTheDocument();
  });

  it('Borrar_pide_confirmacion_y_vuelve_a_la_lista', async () => {
    duenio();
    const { router } = await abrir(promocion());
    const cuerpos = alEnviar('delete', () => new HttpResponse(null, { status: 204 }));
    await userEvent.click(screen.getByRole('button', { name: 'Borrar promoción' }));
    const dialogo = await screen.findByRole('alertdialog', {
      name: '¿Borrar la promoción Fin de año?',
    });
    expect(cuerpos).toHaveLength(0);
    const borrar = within(dialogo).getByRole('button', { name: 'Borrar' });
    fireEvent.click(borrar);
    fireEvent.click(borrar); // doble toque: uno solo
    expect(await screen.findByText('Promoción Fin de año borrada.')).toBeInTheDocument();
    expect(cuerpos).toHaveLength(1);
    expect(router.state.location.pathname).toBe('/promociones');
  });

  it('Error_409_al_borrar_muestra_el_motivo', async () => {
    duenio();
    const { servida } = await abrir(promocion());
    const motivo = 'La promoción ya se usó en pedidos: desactívala en lugar de borrarla.';
    const cuerpos = alEnviar('delete', () => problema(409, { detail: motivo }));
    await userEvent.click(screen.getByRole('button', { name: 'Borrar promoción' }));
    const dialogo = await screen.findByRole('alertdialog');
    servida.actual = promocion({ usada: true }); // Caja la aplicó mientras tanto
    await userEvent.click(within(dialogo).getByRole('button', { name: 'Borrar' }));

    expect(await within(dialogo).findByRole('alert')).toHaveTextContent(motivo);
    await userEvent.click(within(dialogo).getByRole('button', { name: 'Borrar' }));
    await waitFor(() => expect(cuerpos).toHaveLength(2)); // el candado se soltó

    await waitFor(() =>
      expect(within(dialogo).getByRole('button', { name: 'No borrar' })).toBeEnabled(),
    );
    await userEvent.click(within(dialogo).getByRole('button', { name: 'No borrar' }));
    expect(await screen.findByText(/así que no se puede borrar/)).toBeInTheDocument();
  });
});
