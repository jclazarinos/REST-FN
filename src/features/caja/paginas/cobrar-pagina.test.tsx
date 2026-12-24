import { onlineManager } from '@tanstack/react-query';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { delay, http, HttpResponse } from 'msw';
import { afterEach, describe, expect, it } from 'vitest';
import type {
  CuentasDelPedidoDto,
  PedidoDto,
  TurnoDto,
  TurnoResumenDto,
} from '@/api/generado/modelos';
import { config } from '@/compartido/config';
import { Permisos } from '@/compartido/permisos';
import { iniciarSesion } from '@/features/auth';
import { crearAuth, permisosDeRol } from '@/test/datos';
import { renderizarApp } from '@/test/renderizar';
import { servidor } from '@/test/servidor';
import { ajuste, cuenta, cuentas, pago, pedidoPorCobrar, turno } from '../datos-de-prueba';

const url = (ruta: string) => `${config.apiUrl}${ruta}`;

function conSesion(permisos: string[] = permisosDeRol.cajero) {
  iniciarSesion(crearAuth({ permisos }));
}

function problema(status: number, detail?: string) {
  return HttpResponse.json(
    { status, title: 'Title en inglés', ...(detail && { detail }) },
    { status, headers: { 'Content-Type': 'application/problem+json' } },
  );
}

/** GET que responde, en orden, lo dado (el último se repite); cuenta las llamadas. */
function enOrden<T>(ruta: string, ...respuestas: (T | Response)[]) {
  const llamadas = { total: 0 };
  servidor.use(
    http.get(url(ruta), () => {
      const r = respuestas[Math.min(llamadas.total++, respuestas.length - 1)];
      return r instanceof Response ? r : HttpResponse.json(r as object);
    }),
  );
  return llamadas;
}

/** POST/PUT/DELETE: guarda los cuerpos y responde, en orden, lo dado. */
function alEnviar(
  metodo: 'post' | 'put' | 'delete',
  ruta: string,
  ...respuestas: (object | Response)[]
) {
  const cuerpos: unknown[] = [];
  servidor.use(
    http[metodo](url(ruta), async ({ request }) => {
      cuerpos.push(await request.json().catch(() => undefined));
      await delay(20); // mientras viaja, el botón sigue desactivado (RF-12)
      const r = respuestas[Math.min(cuerpos.length - 1, respuestas.length - 1)]!;
      return r instanceof Response ? r : HttpResponse.json(r);
    }),
  );
  return cuerpos;
}

interface Escenario {
  pedido?: PedidoDto | Response;
  cuentas?: (CuentasDelPedidoDto | Response)[];
  turno?: (TurnoDto | null)[];
}

/** El cobro del pedido 12 con su pedido, sus cuentas y el turno (null = sin turno). */
async function abrirCobro({
  pedido = pedidoPorCobrar(),
  cuentas: c = [cuentas([])],
  turno: t = [turno()],
}: Escenario = {}) {
  enOrden('/api/pedidos/pedido-12', pedido);
  const lecturasDeCuentas = enOrden('/api/pedidos/pedido-12/cuentas', ...c);
  const lecturasDeTurno = enOrden(
    '/api/caja/turnos/actual',
    ...t.map((x) => (x ? x : problema(404, 'Sin turno.'))),
  );
  servidor.use(
    http.get(url('/api/pedidos'), () =>
      HttpResponse.json({ items: [], pagina: 1, tamano: 20, total: 0 }),
    ),
  );
  const router = renderizarApp('/caja/pedidos/pedido-12');
  if (!(pedido instanceof Response)) {
    await screen.findByRole('heading', { name: 'Cobrar pedido n.º 12' });
  }
  return { router, lecturasDeCuentas, lecturasDeTurno };
}

const dialogo = () => screen.findByRole('alertdialog');
/** "Cobrar S/ 145.50": entre S/ y el monto va un espacio de no separación (RF-06). */
const cobrar = (monto: string) => new RegExp(`^Cobrar S/\\s${monto.replace('.', '\\.')}$`);
const tarjeta = (nombre: string) => screen.getByRole('listitem', { name: nombre });

describe('PA-10 Cobrar pedido', () => {
  it('Cobrar_en_efectivo_calcula_el_vuelto_y_envia_el_saldo', async () => {
    conSesion();
    const cuerpos = alEnviar(
      'post',
      '/api/pedidos/pedido-12/pagos',
      cuentas([cuenta(1, 145.5, { pagos: [pago('p1', 'Efectivo', 145.5)] })]),
    );
    await abrirCobro();

    await userEvent.click(
      within(tarjeta('Cuenta única')).getByRole('button', { name: cobrar('145.50') }),
    );
    const pagoDialogo = await dialogo();
    expect(within(pagoDialogo).getByRole('radio', { name: 'Efectivo' })).toHaveAttribute(
      'aria-checked',
      'true',
    );
    expect(within(pagoDialogo).getByLabelText('Monto a cobrar')).toHaveValue('145.50');
    await userEvent.type(within(pagoDialogo).getByLabelText('Recibido (opcional)'), '200');
    expect(within(pagoDialogo).getByText('Vuelto: S/ 54.50')).toBeInTheDocument();
    await userEvent.click(within(pagoDialogo).getByRole('button', { name: 'Registrar pago' }));

    // Saldada la cuenta, pasa directo a su comprobante (PA-11).
    expect(
      await screen.findByRole('alertdialog', { name: 'Comprobante de la cuenta 1' }),
    ).toBeInTheDocument();
    expect(cuerpos).toEqual([{ cuenta: null, metodo: 'Efectivo', monto: 145.5, referencia: null }]);
  });

  it('Lo_recibido_que_no_alcanza_no_se_envia', async () => {
    conSesion();
    const cuerpos = alEnviar('post', '/api/pedidos/pedido-12/pagos', cuentas([]));
    await abrirCobro();

    await userEvent.click(screen.getByRole('button', { name: cobrar('145.50') }));
    const pagoDialogo = await dialogo();
    await userEvent.type(within(pagoDialogo).getByLabelText('Recibido (opcional)'), '100');
    await userEvent.click(within(pagoDialogo).getByRole('button', { name: 'Registrar pago' }));

    expect(
      await within(pagoDialogo).findByText('Lo recibido no alcanza para el monto.'),
    ).toBeInTheDocument();
    expect(cuerpos).toHaveLength(0);
  });

  it('Pagos_mixtos_dejan_la_cuenta_pagada', async () => {
    conSesion();
    const parcial = cuentas([cuenta(1, 145.5, { pagos: [pago('p1', 'Yape', 100)] })]);
    const cuerpos = alEnviar(
      'post',
      '/api/pedidos/pedido-12/pagos',
      parcial,
      cuentas([
        cuenta(1, 145.5, { pagos: [pago('p1', 'Yape', 100), pago('p2', 'Tarjeta', 45.5)] }),
      ]),
    );
    await abrirCobro({ cuentas: [cuentas([]), parcial] });

    await userEvent.click(screen.getByRole('button', { name: cobrar('145.50') }));
    let pagoDialogo = await dialogo();
    await userEvent.click(within(pagoDialogo).getByRole('radio', { name: 'Yape' }));
    const monto = within(pagoDialogo).getByLabelText('Monto a cobrar');
    await userEvent.clear(monto);
    await userEvent.type(monto, '100');
    await userEvent.type(
      within(pagoDialogo).getByLabelText('N.º de operación (opcional)'),
      'OP123',
    );
    await userEvent.click(within(pagoDialogo).getByRole('button', { name: 'Registrar pago' }));

    await userEvent.click(await screen.findByRole('button', { name: cobrar('45.50') }));
    pagoDialogo = await dialogo();
    await userEvent.click(within(pagoDialogo).getByRole('radio', { name: 'Tarjeta' }));
    await userEvent.click(within(pagoDialogo).getByRole('button', { name: 'Registrar pago' }));

    expect(
      await screen.findByRole('alertdialog', { name: 'Comprobante de la cuenta 1' }),
    ).toBeInTheDocument();
    expect(cuerpos).toEqual([
      { cuenta: null, metodo: 'Yape', monto: 100, referencia: 'OP123' }, // sin cuentas: el backend crea la única (RN-39)
      { cuenta: 1, metodo: 'Tarjeta', monto: 45.5, referencia: null },
    ]);
  });

  it('Un_pago_no_puede_superar_el_saldo', async () => {
    conSesion();
    const cuerpos = alEnviar('post', '/api/pedidos/pedido-12/pagos', cuentas([]));
    await abrirCobro();

    await userEvent.click(screen.getByRole('button', { name: cobrar('145.50') }));
    const pagoDialogo = await dialogo();
    const monto = within(pagoDialogo).getByLabelText('Monto a cobrar');
    await userEvent.clear(monto);
    await userEvent.type(monto, '150');
    await userEvent.click(within(pagoDialogo).getByRole('button', { name: 'Registrar pago' }));

    expect(
      await within(pagoDialogo).findByText('No puede superar el saldo (S/ 145.50).'),
    ).toBeInTheDocument();
    expect(cuerpos).toHaveLength(0);
  });

  it('Dividir_en_partes_iguales_crea_las_cuentas', async () => {
    conSesion();
    const divididas = cuentas([cuenta(1, 48.5), cuenta(2, 48.5), cuenta(3, 48.5)]);
    const cuerpos = alEnviar('put', '/api/pedidos/pedido-12/division', divididas);
    await abrirCobro({ cuentas: [cuentas([]), divididas] });

    await userEvent.click(screen.getByRole('button', { name: 'Dividir cuenta' }));
    const division = await dialogo();
    await userEvent.click(within(division).getByRole('button', { name: 'Una parte más' }));
    await userEvent.click(within(division).getByRole('button', { name: 'Dividir' }));

    expect(await screen.findByRole('listitem', { name: 'Cuenta 3' })).toBeInTheDocument();
    expect(cuerpos).toEqual([{ modo: 'PartesIguales', partes: 3 }]);
  });

  it('Dividir_por_montos_exige_que_sumen_el_total', async () => {
    conSesion();
    const cuerpos = alEnviar(
      'put',
      '/api/pedidos/pedido-12/division',
      cuentas([cuenta(1, 100), cuenta(2, 45.5)]),
    );
    await abrirCobro();

    await userEvent.click(screen.getByRole('button', { name: 'Dividir cuenta' }));
    const division = await dialogo();
    await userEvent.click(within(division).getByRole('radio', { name: 'Por montos' }));
    await userEvent.type(
      within(division).getByLabelText('Nombre de la cuenta 1 (opcional)'),
      'Juan',
    );
    await userEvent.type(within(division).getByLabelText('Monto de la cuenta 1'), '100');
    await userEvent.type(within(division).getByLabelText('Monto de la cuenta 2'), '40');

    expect(within(division).getByRole('status')).toHaveTextContent('Faltan S/ 5.50.');
    expect(within(division).getByRole('button', { name: 'Dividir' })).toBeDisabled();

    await userEvent.clear(within(division).getByLabelText('Monto de la cuenta 2'));
    await userEvent.type(within(division).getByLabelText('Monto de la cuenta 2'), '45,50');
    expect(within(division).getByRole('status')).toHaveTextContent('Suman el total.');
    await userEvent.click(within(division).getByRole('button', { name: 'Dividir' }));

    await waitFor(() =>
      expect(cuerpos).toEqual([
        {
          modo: 'Montos',
          cuentas: [
            { etiqueta: 'Juan', monto: 100 },
            { etiqueta: null, monto: 45.5 },
          ],
        },
      ]),
    );
  });

  it('Dividir_por_items_reparte_los_platos', async () => {
    conSesion();
    const cuerpos = alEnviar(
      'put',
      '/api/pedidos/pedido-12/division',
      cuentas([cuenta(1, 32), cuenta(2, 113.5)]),
    );
    await abrirCobro();

    await userEvent.click(screen.getByRole('button', { name: 'Dividir cuenta' }));
    const division = await dialogo();
    await userEvent.click(within(division).getByRole('radio', { name: 'Por platos' }));
    const mas = (plato: string, cuenta: number) =>
      userEvent.click(
        within(division).getByRole('button', {
          name: `Uno más de ${plato} en la cuenta ${cuenta}`,
        }),
      );
    await mas('Lomo saltado', 1);
    await mas('Lomo saltado', 2);
    await mas('Ceviche', 2);
    expect(within(division).getByRole('status')).toHaveTextContent('Faltan platos por repartir.');
    expect(
      within(division).getByRole('button', { name: 'Uno más de Lomo saltado en la cuenta 1' }),
    ).toBeDisabled();
    await mas('Pisco sour', 2);
    expect(within(division).getByRole('status')).toHaveTextContent('Todo repartido.');
    await userEvent.click(within(division).getByRole('button', { name: 'Dividir' }));

    await waitFor(() =>
      expect(cuerpos).toEqual([
        {
          modo: 'PorItems',
          cuentas: [
            { items: [{ detalleId: 'det-1', cantidad: 1 }] },
            {
              items: [
                { detalleId: 'det-1', cantidad: 1 },
                { detalleId: 'det-2', cantidad: 1 },
                { detalleId: 'det-3', cantidad: 1 },
              ],
            },
          ],
        },
      ]),
    );
  });

  it('Con_pagos_no_se_puede_dividir_ni_deshacer', async () => {
    conSesion();
    await abrirCobro({
      cuentas: [
        cuentas([cuenta(1, 72.75, { pagos: [pago('p1', 'Efectivo', 72.75)] }), cuenta(2, 72.75)]),
      ],
    });

    expect(screen.queryByRole('button', { name: /Dividir/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Deshacer división' })).not.toBeInTheDocument();
    expect(
      screen.getByText('Con pagos registrados, la división ya no se puede cambiar.'),
    ).toBeInTheDocument();
  });

  it('Deshacer_la_division_sin_pagos', async () => {
    conSesion();
    const cuerpos = alEnviar('delete', '/api/pedidos/pedido-12/division', cuentas([]));
    await abrirCobro({ cuentas: [cuentas([cuenta(1, 72.75), cuenta(2, 72.75)]), cuentas([])] });

    await userEvent.click(screen.getByRole('button', { name: 'Deshacer división' }));

    expect(await screen.findByRole('listitem', { name: 'Cuenta única' })).toBeInTheDocument();
    expect(cuerpos).toHaveLength(1);
  });

  it('Aplicar_descuento_cambia_el_total', async () => {
    conSesion(permisosDeRol.administradorLocal);
    const conDescuento = pedidoPorCobrar({ descuento: 10, total: 135.5 });
    const cuerpos = alEnviar('put', '/api/pedidos/pedido-12/descuento', conDescuento);
    await abrirCobro();
    enOrden('/api/pedidos/pedido-12', conDescuento); // lo que el backend devuelve al recargar tras el descuento

    await userEvent.click(screen.getByRole('button', { name: 'Descuento' }));
    const descuento = await dialogo();
    await userEvent.type(within(descuento).getByLabelText('Descuento'), '10');
    await userEvent.click(within(descuento).getByRole('button', { name: 'Aplicar descuento' }));

    expect(await screen.findByText('-S/ 10.00')).toBeInTheDocument();
    expect(cuerpos).toEqual([{ monto: 10 }]);
  });

  it('Aplicar_promocion', async () => {
    conSesion(permisosDeRol.administradorLocal);
    enOrden('/api/pedidos/pedido-12/promociones', [
      {
        id: 'promo-1',
        nombre: 'Martes de ceviche',
        descripcion: '10 % en todo el pedido',
        tipoDescuento: 'Porcentaje',
        valor: 10,
        dirigidaA: 'Todos',
        vigenteHasta: null,
        descuento: 14.55,
      },
    ]);
    const cuerpos = alEnviar('put', '/api/pedidos/pedido-12/promocion', pedidoPorCobrar());
    await abrirCobro();

    await userEvent.click(screen.getByRole('button', { name: 'Promoción' }));
    const promo = await dialogo();
    expect(await within(promo).findByText('Descuento: S/ 14.55')).toBeInTheDocument();
    await userEvent.click(within(promo).getByRole('button', { name: 'Aplicar Martes de ceviche' }));

    await waitFor(() => expect(cuerpos).toEqual([{ promocionId: 'promo-1' }]));
  });

  it('Asignar_cliente_al_pedido', async () => {
    conSesion();
    const busquedas: string[] = [];
    servidor.use(
      http.get(url('/api/clientes'), ({ request }) => {
        busquedas.push(new URL(request.url).searchParams.get('Buscar') ?? '');
        return HttpResponse.json({
          items: [
            {
              id: 'cli-1',
              tipo: 'Persona',
              tipoDoc: 'DNI',
              numDoc: '45678912',
              nombres: 'Juan Pérez',
              telefono: '999888777',
              email: null,
              fechaNacimiento: null,
              aceptaPromociones: true,
              consentimientoEn: null,
              usuarioId: null,
              anonimizado: false,
              creadoEn: '2026-12-01T12:00:00Z',
            },
          ],
          pagina: 1,
          tamano: 10,
          total: 1,
        });
      }),
    );
    const cuerpos = alEnviar('put', '/api/pedidos/pedido-12/cliente', pedidoPorCobrar());
    await abrirCobro();

    await userEvent.click(screen.getByRole('button', { name: 'Cliente' }));
    const cliente = await dialogo();
    await userEvent.type(within(cliente).getByLabelText('Buscar cliente'), 'Juan');
    expect(await within(cliente).findByText('DNI 45678912 · 999888777')).toBeInTheDocument();
    await userEvent.click(within(cliente).getByRole('button', { name: 'Asociar a Juan Pérez' }));

    await waitFor(() => expect(cuerpos).toEqual([{ clienteId: 'cli-1' }]));
    expect(busquedas.at(-1)).toBe('Juan'); // una sola búsqueda al dejar de escribir (retardo)
  });

  it('Error_422_supera_el_saldo_muestra_el_motivo_y_recarga', async () => {
    conSesion();
    alEnviar(
      'post',
      '/api/pedidos/pedido-12/pagos',
      problema(422, 'El pago (145.50) supera el saldo de la cuenta 1 (45.50).'),
    );
    const { lecturasDeCuentas } = await abrirCobro();

    await userEvent.click(screen.getByRole('button', { name: cobrar('145.50') }));
    await userEvent.click(within(await dialogo()).getByRole('button', { name: 'Registrar pago' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('supera el saldo de la cuenta 1');
    await waitFor(() => expect(lecturasDeCuentas.total).toBeGreaterThan(1));
  });

  it('Error_409_RN73_recarga_las_cuentas', async () => {
    conSesion();
    alEnviar(
      'put',
      '/api/pedidos/pedido-12/division',
      problema(409, 'Otra persona modificó este pedido al mismo tiempo.'),
    );
    const { lecturasDeCuentas } = await abrirCobro();

    await userEvent.click(screen.getByRole('button', { name: 'Dividir cuenta' }));
    await userEvent.click(within(await dialogo()).getByRole('button', { name: 'Dividir' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Otra persona modificó este pedido. Se recargaron los datos.',
    );
    await waitFor(() => expect(lecturasDeCuentas.total).toBeGreaterThan(1));
  });

  it('Error_404_vuelve_a_por_cobrar', async () => {
    conSesion();
    await abrirCobro({ pedido: problema(404, 'Pedido no encontrado.') });

    const aviso = await screen.findByRole('alert');
    expect(aviso).toHaveTextContent('Este pedido no existe en este local.');
    expect(within(aviso).getByRole('link', { name: 'Volver a Por cobrar' })).toHaveAttribute(
      'href',
      '/caja/por-cobrar',
    );
  });

  it('Sin_permiso_no_aparecen_dividir_descuento_promocion_ni_cliente', async () => {
    conSesion(['caja.operar', 'pagos.registrar']);
    await abrirCobro();

    for (const nombre of ['Dividir cuenta', 'Descuento', 'Promoción', 'Cliente']) {
      expect(screen.queryByRole('button', { name: nombre })).not.toBeInTheDocument();
    }
    expect(screen.getByRole('button', { name: cobrar('145.50') })).toBeEnabled();
  });

  it('Un_pedido_aun_abierto_no_se_cobra', async () => {
    conSesion();
    await abrirCobro({ pedido: pedidoPorCobrar({ estado: 'Abierto' }) });

    expect(screen.getByText(/aún no pidió la cuenta/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: cobrar('145.50') })).toBeDisabled();
  });
});

describe('RF-10 Sin turno no se cobra', () => {
  it('Sin_turno_cobrar_esta_desactivado_y_enlaza_a_abrirlo', async () => {
    conSesion();
    await abrirCobro({ turno: [null] });

    const aviso = await screen.findByRole('status');
    expect(aviso).toHaveTextContent('Abre tu turno de caja para cobrar.');
    expect(within(aviso).getByRole('link', { name: 'Abrir turno' })).toHaveAttribute(
      'href',
      '/caja',
    );
    expect(screen.getByRole('button', { name: cobrar('145.50') })).toBeDisabled();
  });

  it('Error_422_sin_turno_recarga_el_turno_y_avisa', async () => {
    conSesion();
    alEnviar(
      'post',
      '/api/pedidos/pedido-12/pagos',
      problema(422, 'Abre tu turno de caja para cobrar.'),
    );
    const { lecturasDeTurno } = await abrirCobro({ turno: [turno(), null] }); // se cerró en otra pestaña

    await userEvent.click(screen.getByRole('button', { name: cobrar('145.50') }));
    await userEvent.click(within(await dialogo()).getByRole('button', { name: 'Registrar pago' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Abre tu turno de caja para cobrar.',
    );
    await waitFor(() => expect(lecturasDeTurno.total).toBe(2));
    expect(await screen.findByRole('link', { name: 'Abrir turno' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: cobrar('145.50') })).toBeDisabled();
  });
});

describe('RF-12 Un pago se registra una sola vez', () => {
  afterEach(() => onlineManager.setOnline(true));

  it('Un_pago_sin_red_falla_en_el_acto_y_no_se_envia_solo_al_volver', async () => {
    conSesion();
    // El primer intento cae sin red; si algo lo reenviara al reconectar, el servidor ya lo aceptaría.
    const cuerpos = alEnviar(
      'post',
      '/api/pedidos/pedido-12/pagos',
      HttpResponse.error(),
      cuentas([cuenta(1, 145.5, { pagos: [pago('p1', 'Efectivo', 145.5)] })]),
    );
    await abrirCobro();
    onlineManager.setOnline(false); // el navegador sabe que no hay red

    await userEvent.click(screen.getByRole('button', { name: cobrar('145.50') }));
    await userEvent.click(within(await dialogo()).getByRole('button', { name: 'Registrar pago' }));

    const aviso = await screen.findByRole('alert');
    expect(aviso).toHaveTextContent('No se pudo confirmar el pago');
    expect(cuerpos).toHaveLength(1);

    onlineManager.setOnline(true);
    await delay(200);
    expect(cuerpos).toHaveLength(1); // el cajero pudo cobrar de otra forma: nada sale por su cuenta
  });

  it('Sin_conexion_al_pagar_recarga_las_cuentas_y_no_ofrece_reintentar', async () => {
    conSesion();
    alEnviar('post', '/api/pedidos/pedido-12/pagos', HttpResponse.error());
    const { lecturasDeCuentas } = await abrirCobro();

    await userEvent.click(screen.getByRole('button', { name: cobrar('145.50') }));
    await userEvent.click(within(await dialogo()).getByRole('button', { name: 'Registrar pago' }));

    const aviso = await screen.findByRole('alert');
    expect(aviso).toHaveTextContent(
      'No se pudo confirmar el pago: se recargaron las cuentas. Revísalas antes de volver a cobrar.',
    );
    expect(within(aviso).queryByRole('button', { name: 'Reintentar' })).not.toBeInTheDocument();
    await waitFor(() => expect(lecturasDeCuentas.total).toBeGreaterThan(1));
  });

  it('Doble_toque_en_cobrar_envia_un_solo_pago', async () => {
    conSesion();
    const cuerpos = alEnviar(
      'post',
      '/api/pedidos/pedido-12/pagos',
      cuentas([cuenta(1, 145.5, { pagos: [pago('p1', 'Efectivo', 145.5)] })]),
    );
    await abrirCobro({ cuentas: [cuentas([])] });

    await userEvent.click(screen.getByRole('button', { name: cobrar('145.50') }));
    // Dos toques en el mismo cuadro, antes de que React repinte el botón desactivado (pasa en pantallas táctiles):
    // la validación del formulario es asíncrona, así que los dos llegarían a enviar sin la guarda de RF-12.
    const registrar = within(await dialogo()).getByRole('button', { name: 'Registrar pago' });
    fireEvent.click(registrar);
    fireEvent.click(registrar);

    await screen.findByRole('alertdialog', { name: 'Comprobante de la cuenta 1' });
    expect(cuerpos).toHaveLength(1);
  });
});

describe('PA-15 Anular un pago', () => {
  const RUTA = '/api/pedidos/pedido-12/pagos/p1/anular';
  const MOTIVO = 'Monto mal digitado';
  const botonAnular = (monto: string, metodo = 'Efectivo') =>
    new RegExp(`^Anular pago de S/\\s${monto.replace('.', '\\.')} en ${metodo}$`);
  const anuladoP1 = (monto: number) =>
    pago('p1', 'Efectivo', monto, { anuladoEn: '2026-12-19T20:30:00Z', motivoAnulacion: MOTIVO });
  const admin = () => conSesion(permisosDeRol.administradorLocal);

  async function anularConMotivo(monto = '50.00', motivo = MOTIVO) {
    await userEvent.click(screen.getByRole('button', { name: botonAnular(monto) }));
    const d = await screen.findByRole('alertdialog', { name: /^¿Anular el pago de/ });
    if (motivo) await userEvent.type(within(d).getByLabelText('Motivo'), motivo);
    return d;
  }

  it('Anular_pago_con_motivo_devuelve_el_saldo_y_reaparece_cobrar', async () => {
    admin();
    const despues = cuentas([cuenta(1, 145.5, { pagos: [anuladoP1(50)] })]);
    const cuerpos = alEnviar('post', RUTA, despues);
    await abrirCobro({
      cuentas: [cuentas([cuenta(1, 145.5, { pagos: [pago('p1', 'Efectivo', 50)] })]), despues],
    });
    expect(screen.getByRole('button', { name: cobrar('95.50') })).toBeInTheDocument();

    const d = await anularConMotivo();
    expect(d).toHaveAccessibleName(/^¿Anular el pago de S\/\s50\.00 en Efectivo de las 15:00\?$/);
    await userEvent.click(within(d).getByRole('button', { name: 'Anular pago' }));

    expect(await screen.findByText('Pago anulado.')).toBeInTheDocument();
    expect(cuerpos).toEqual([{ motivo: MOTIVO }]);
    expect(await screen.findByRole('button', { name: cobrar('145.50') })).toBeInTheDocument();
    // El anulado queda como rastro (RF-14) y ya no ofrece anularse otra vez.
    expect(within(tarjeta('Cuenta 1')).getByText('Anulado')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: botonAnular('50.00') })).not.toBeInTheDocument();
  });

  it('Anular_un_pago_de_pedido_pagado_avisa_que_volvio_a_por_cobrar', async () => {
    admin();
    alEnviar('post', RUTA, cuentas([cuenta(1, 145.5, { pagos: [anuladoP1(145.5)] })]));
    await abrirCobro({
      pedido: pedidoPorCobrar({ estado: 'Pagado' }),
      cuentas: [cuentas([cuenta(1, 145.5, { pagos: [pago('p1', 'Efectivo', 145.5)] })])],
    });

    const d = await anularConMotivo('145.50');
    await userEvent.click(within(d).getByRole('button', { name: 'Anular pago' }));

    expect(
      await screen.findByText('Pago anulado. El pedido volvió a Por cobrar.'),
    ).toBeInTheDocument();
  });

  it('Sin_motivo_no_se_envia', async () => {
    admin();
    const cuerpos = alEnviar('post', RUTA, cuentas([]));
    await abrirCobro({
      cuentas: [cuentas([cuenta(1, 145.5, { pagos: [pago('p1', 'Efectivo', 50)] })])],
    });

    const d = await anularConMotivo('50.00', '   ');
    await userEvent.click(within(d).getByRole('button', { name: 'Anular pago' }));

    expect(
      await within(d).findByText('Escribe el motivo: queda registrado en el pago.'),
    ).toBeInTheDocument();
    expect(within(d).getByLabelText('Motivo')).toHaveAttribute('aria-invalid', 'true');
    expect(cuerpos).toHaveLength(0);
  });

  it('Sin_pagos_anular_no_aparece_anular', async () => {
    conSesion(permisosDeRol.cajero); // registra pagos, pero anularlos es de un administrador
    await abrirCobro({
      cuentas: [cuentas([cuenta(1, 145.5, { pagos: [pago('p1', 'Efectivo', 50)] })])],
    });

    expect(screen.queryByRole('button', { name: botonAnular('50.00') })).not.toBeInTheDocument();
  });

  it('Turno_cerrado_no_ofrece_anular', async () => {
    admin();
    const deAyer = pago('p1', 'Efectivo', 50, { turnoAbierto: false }); // RN-124: su cierre ya cuadró
    await abrirCobro({ cuentas: [cuentas([cuenta(1, 145.5, { pagos: [deAyer] })])] });

    expect(screen.queryByRole('button', { name: botonAnular('50.00') })).not.toBeInTheDocument();
  });

  it('Con_comprobante_vigente_pide_anularlo_primero', async () => {
    admin();
    const conBoleta = cuenta(1, 145.5, {
      pagos: [pago('p1', 'Efectivo', 145.5)],
      comprobantes: [{ id: 'comp-1', tipo: 'Boleta', numero: 'B001-123', estadoSunat: 'Aceptado' }],
    });
    await abrirCobro({
      pedido: pedidoPorCobrar({ estado: 'Pagado' }),
      cuentas: [cuentas([conBoleta])],
    });

    expect(
      within(tarjeta('Cuenta 1')).getByText('Para anularlo, primero anula la boleta B001-123.'),
    ).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: botonAnular('145.50') })).not.toBeInTheDocument();
  });

  it('Solo_con_pagos_anular_entra_al_cobro', async () => {
    conSesion([Permisos.PagosAnular]);
    await abrirCobro({
      cuentas: [cuentas([cuenta(1, 145.5, { pagos: [pago('p1', 'Efectivo', 50)] })])],
    });

    expect(screen.getByRole('button', { name: botonAnular('50.00') })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: cobrar('95.50') })).toBeDisabled();
  });

  it('Con_un_pago_anulado_ya_no_se_ofrece_dividir', async () => {
    conSesion(permisosDeRol.cajero);
    // Lo pagado volvió a 0, pero el rastro del anulado no se borra: dividir respondería 422 (RN-125, RN-37).
    await abrirCobro({
      cuentas: [cuentas([cuenta(1, 145.5, { pagos: [anuladoP1(50)] })])],
    });

    expect(screen.queryByRole('button', { name: 'Dividir cuenta' })).not.toBeInTheDocument();
    expect(
      screen.getByText('Con pagos registrados, la división ya no se puede cambiar.'),
    ).toBeInTheDocument();
  });

  it('Doble_toque_en_anular_envia_una_sola_anulacion', async () => {
    admin();
    const cuerpos = alEnviar('post', RUTA, cuentas([cuenta(1, 145.5, { pagos: [anuladoP1(50)] })]));
    await abrirCobro({
      cuentas: [cuentas([cuenta(1, 145.5, { pagos: [pago('p1', 'Efectivo', 50)] })])],
    });

    const d = await anularConMotivo();
    const confirmar = within(d).getByRole('button', { name: 'Anular pago' });
    fireEvent.click(confirmar);
    fireEvent.click(confirmar);

    expect(await screen.findByText('Pago anulado.')).toBeInTheDocument();
    expect(cuerpos).toHaveLength(1);
  });

  it.each([
    [422, problema(422, 'El turno de este pago ya cerró.'), 'El turno de este pago ya cerró.'],
    [
      409,
      problema(409, 'La mesa 4 ya tiene otro pedido activo.'), // RN-64: el detail nombra la causa
      'La mesa 4 ya tiene otro pedido activo.',
    ],
    [
      0,
      HttpResponse.error(),
      'No se pudo confirmar la anulación: se recargaron las cuentas. Revísalas antes de reintentar.',
    ],
  ])(
    'Error_%s_al_anular_muestra_el_motivo_y_recarga_sin_reintentar',
    async (_, respuesta, texto) => {
      admin();
      alEnviar('post', RUTA, respuesta);
      const { lecturasDeCuentas } = await abrirCobro({
        cuentas: [cuentas([cuenta(1, 145.5, { pagos: [pago('p1', 'Efectivo', 50)] })])],
      });

      const d = await anularConMotivo();
      await userEvent.click(within(d).getByRole('button', { name: 'Anular pago' }));

      const aviso = await screen.findByRole('alert');
      expect(aviso).toHaveTextContent(texto);
      expect(within(aviso).queryByRole('button', { name: 'Reintentar' })).not.toBeInTheDocument();
      await waitFor(() => expect(lecturasDeCuentas.total).toBeGreaterThan(1));
    },
  );
});

describe('PA-16 Ajustar un pago', () => {
  const RUTA = '/api/pedidos/pedido-12/pagos/p1/ajuste';
  const MOTIVO = 'Era Yape, se marcó Efectivo';
  const deAyer = (cambios: Parameters<typeof pago>[3] = {}) =>
    pago('p1', 'Efectivo', 145.5, { turnoAbierto: false, ...cambios });
  const pagado = (p = deAyer()) => cuentas([cuenta(1, 145.5, { pagos: [p] })]);
  const botonAjustar = /^Ajustar método del pago de S\/\s145\.50 en Efectivo$/;
  const admin = () => conSesion(permisosDeRol.administradorLocal);
  /** Un turno abierto como lo lista GET /api/caja/turnos (TurnoResumenDto: sin totales por método ni ajustes). */
  const resumen = (id: string, cajero: string, abiertoEn: string): TurnoResumenDto => {
    const t = turno({ id, cajero, abiertoEn });
    return {
      id: t.id,
      cajeroId: t.cajeroId,
      cajero: t.cajero,
      montoInicial: t.montoInicial,
      abiertoEn: t.abiertoEn,
      cerradoEn: null,
      abierto: true,
      totalCobrado: t.totalCobrado,
      efectivoEsperado: t.efectivoEsperado,
      montoDeclarado: null,
      diferencia: null,
      observaciones: null,
    };
  };

  /** GET /api/caja/turnos?abiertos=true (caja.ver_cierres): el propio (turno-1) y el de Rosa. */
  function turnosAbiertos(
    items = [
      resumen('turno-1', 'Ana Torres', '2026-12-20T13:00:00Z'),
      resumen('turno-2', 'Rosa Díaz', '2026-12-20T13:30:00Z'),
    ],
  ) {
    servidor.use(
      http.get(url('/api/caja/turnos'), () =>
        HttpResponse.json({ items, pagina: 1, tamano: 100, total: items.length, totalPaginas: 1 }),
      ),
    );
  }

  async function abrirAjuste(opciones: Escenario = {}) {
    const r = await abrirCobro({
      pedido: pedidoPorCobrar({ estado: 'Pagado' }),
      cuentas: [pagado()],
      ...opciones,
    });
    await userEvent.click(screen.getByRole('button', { name: botonAjustar }));
    const d = await screen.findByRole('alertdialog', { name: 'Ajustar el método del pago' });
    return { ...r, d };
  }

  async function completar(
    d: HTMLElement,
    { metodo = 'Yape', monto = '25', motivo = MOTIVO } = {},
  ) {
    if (metodo) await userEvent.click(within(d).getByRole('radio', { name: metodo }));
    const campo = within(d).getByLabelText('Monto que se mueve');
    await userEvent.clear(campo);
    await userEvent.type(campo, monto);
    if (motivo) await userEvent.type(within(d).getByLabelText('Motivo'), motivo);
  }

  it('Ajustar_mueve_el_monto_al_metodo_elegido_en_mi_turno', async () => {
    admin();
    turnosAbiertos();
    const despues = pagado(deAyer({ ajuste: ajuste({ pagoId: 'p1', monto: 25 }) }));
    const cuerpos = alEnviar('post', RUTA, despues);
    const { d } = await abrirAjuste({
      pedido: pedidoPorCobrar({ estado: 'Pagado' }),
      cuentas: [pagado(), despues],
    });

    // El propio va primero y ya elegido.
    expect(await within(d).findByRole('radio', { name: 'Mi turno' })).toHaveAttribute(
      'aria-checked',
      'true',
    );
    await completar(d);
    await userEvent.click(within(d).getByRole('button', { name: 'Registrar ajuste' }));

    expect(await screen.findByText('Ajuste registrado.')).toBeInTheDocument();
    // Con el propio no se manda el turno: el backend usa el de quien ajusta (RN-132).
    expect(cuerpos).toEqual([{ turnoCajaId: null, metodo: 'Yape', monto: 25, motivo: MOTIVO }]);
    // Ya ajustado: RF-14 lo muestra y no se ofrece otro ajuste (RN-130).
    expect(await within(tarjeta('Cuenta 1')).findByText('Ajustado')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: botonAjustar })).not.toBeInTheDocument();
  });

  it('Ajustar_en_otro_turno_abierto_con_ver_cierres', async () => {
    admin();
    turnosAbiertos();
    const cuerpos = alEnviar('post', RUTA, pagado(deAyer({ ajuste: ajuste({ pagoId: 'p1' }) })));
    const { d } = await abrirAjuste();

    await completar(d, { monto: '145.50' });
    await userEvent.click(await within(d).findByRole('radio', { name: 'Rosa Díaz · desde 08:30' }));
    await userEvent.click(within(d).getByRole('button', { name: 'Registrar ajuste' }));

    await screen.findByText('Ajuste registrado.');
    expect(cuerpos).toEqual([
      { turnoCajaId: 'turno-2', metodo: 'Yape', monto: 145.5, motivo: MOTIVO },
    ]);
  });

  it('Monto_mayor_al_pago_no_se_envia', async () => {
    admin();
    turnosAbiertos();
    const cuerpos = alEnviar('post', RUTA, pagado());
    const { d } = await abrirAjuste();

    await completar(d, { monto: '200' });
    await userEvent.click(within(d).getByRole('button', { name: 'Registrar ajuste' }));

    expect(await within(d).findByText('No puede superar el pago (S/ 145.50).')).toBeInTheDocument();
    expect(cuerpos).toHaveLength(0);
  });

  it('El_metodo_de_origen_no_se_ofrece_y_hay_que_elegir_uno', async () => {
    admin();
    turnosAbiertos();
    const cuerpos = alEnviar('post', RUTA, pagado());
    const { d } = await abrirAjuste();

    // RN-131: el destino es distinto del origen.
    expect(within(d).queryByRole('radio', { name: 'Efectivo' })).not.toBeInTheDocument();
    await completar(d, { metodo: '' });
    await userEvent.click(within(d).getByRole('button', { name: 'Registrar ajuste' }));

    expect(await within(d).findByText('Elige el método correcto.')).toBeInTheDocument();
    expect(cuerpos).toHaveLength(0);
  });

  it('Sin_turno_abierto_no_se_puede_ajustar', async () => {
    admin();
    turnosAbiertos([]);
    const { d } = await abrirAjuste({
      pedido: pedidoPorCobrar({ estado: 'Pagado' }),
      cuentas: [pagado()],
      turno: [null],
    });

    const aviso = await within(d).findByRole('status');
    expect(aviso).toHaveTextContent('Para ajustar hace falta un turno abierto en este local.');
    expect(within(aviso).getByRole('link', { name: 'Ir a Mi turno' })).toHaveAttribute(
      'href',
      '/caja',
    );
    expect(within(d).getByRole('button', { name: 'Registrar ajuste' })).toBeDisabled();
  });

  it('Pago_ya_ajustado_o_de_turno_abierto_no_ofrece_ajustar', async () => {
    admin();
    turnosAbiertos();
    const ajustado = deAyer({ ajuste: ajuste({ pagoId: 'p1' }) });
    const deHoy = pago('p2', 'Efectivo', 145.5); // turno abierto: se anula, no se ajusta
    await abrirCobro({
      pedido: pedidoPorCobrar({ estado: 'Pagado' }),
      cuentas: [
        cuentas([cuenta(1, 145.5, { pagos: [ajustado] }), cuenta(2, 145.5, { pagos: [deHoy] })]),
      ],
    });

    expect(screen.queryByRole('button', { name: /^Ajustar método/ })).not.toBeInTheDocument();
    expect(
      within(tarjeta('Cuenta 2')).getByRole('button', { name: /^Anular pago de/ }),
    ).toBeInTheDocument();
  });

  it('Sin_pagos_anular_no_ofrece_ajustar', async () => {
    conSesion(permisosDeRol.cajero);
    await abrirCobro({ pedido: pedidoPorCobrar({ estado: 'Pagado' }), cuentas: [pagado()] });

    expect(screen.queryByRole('button', { name: botonAjustar })).not.toBeInTheDocument();
  });

  it('Doble_toque_en_registrar_envia_un_solo_ajuste', async () => {
    admin();
    turnosAbiertos();
    const cuerpos = alEnviar('post', RUTA, pagado(deAyer({ ajuste: ajuste({ pagoId: 'p1' }) })));
    const { d } = await abrirAjuste();

    await completar(d);
    const registrar = within(d).getByRole('button', { name: 'Registrar ajuste' });
    fireEvent.click(registrar);
    fireEvent.click(registrar);

    await screen.findByText('Ajuste registrado.');
    expect(cuerpos).toHaveLength(1);
  });

  it.each([
    [409, problema(409, 'Este pago ya tiene un ajuste.'), 'Este pago ya tiene un ajuste.'],
    [422, problema(422, 'El turno elegido ya cerró.'), 'El turno elegido ya cerró.'],
    [
      0,
      HttpResponse.error(),
      'No se pudo confirmar el ajuste: se recargaron las cuentas. Revísalas antes de reintentar.',
    ],
  ])(
    'Error_%s_al_ajustar_muestra_el_motivo_y_recarga_sin_reintentar',
    async (_, respuesta, texto) => {
      admin();
      turnosAbiertos();
      alEnviar('post', RUTA, respuesta);
      const { d, lecturasDeCuentas } = await abrirAjuste();

      await completar(d);
      await userEvent.click(within(d).getByRole('button', { name: 'Registrar ajuste' }));

      const aviso = await screen.findByRole('alert');
      expect(aviso).toHaveTextContent(texto);
      expect(within(aviso).queryByRole('button', { name: 'Reintentar' })).not.toBeInTheDocument();
      await waitFor(() => expect(lecturasDeCuentas.total).toBeGreaterThan(1));
    },
  );
});

describe('RF-14 Pagos anulados y ajustados a la vista', () => {
  const pagosDe = (nombre: string) => screen.getByRole('list', { name: `Pagos de ${nombre}` });

  it('Pago_anulado_se_ve_tachado_con_su_motivo', async () => {
    conSesion();
    const anulado = pago('p1', 'Efectivo', 50, {
      anuladoEn: '2026-12-19T20:20:00Z',
      motivoAnulacion: 'Monto mal digitado',
    });
    await abrirCobro({ cuentas: [cuentas([cuenta(1, 145.5, { pagos: [anulado] })])] });

    const fila = within(pagosDe('Cuenta 1')).getByRole('listitem');
    expect(within(fila).getByText('Anulado')).toBeInTheDocument(); // con texto, no solo el tachado
    expect(within(fila).getByText('S/ 50.00')).toHaveClass('line-through');
    expect(fila).toHaveTextContent('Motivo: Monto mal digitado · 15:20'); // hora de Lima (RF-06)
    // La cuenta sigue por cobrar entera: el anulado no cuenta (RN-125).
    expect(within(tarjeta('Cuenta 1')).getByText('Pendiente')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: cobrar('145.50') })).toBeInTheDocument();
  });

  it('Pago_ajustado_muestra_el_ajuste', async () => {
    conSesion();
    const ajustado = pago('p1', 'Efectivo', 145.5, {
      turnoAbierto: false,
      ajuste: ajuste({ pagoId: 'p1', monto: 25 }),
    });
    await abrirCobro({
      pedido: pedidoPorCobrar({ estado: 'Pagado' }),
      cuentas: [cuentas([cuenta(1, 145.5, { pagos: [ajustado] })])],
    });

    const fila = within(pagosDe('Cuenta 1')).getByRole('listitem');
    expect(fila).toHaveTextContent(
      'Ajustado Efectivo a Yape S/ 25.00 · por Rosa Díaz · 20/12/2026 09:10',
    );
    // Sigue contando: no se tacha ni se marca anulado.
    expect(within(fila).getByText('S/ 145.50')).not.toHaveClass('line-through');
    expect(within(fila).queryByText('Anulado')).not.toBeInTheDocument();
  });

  it('Saldo_y_pagado_vienen_del_backend_aun_con_pagos_anulados', async () => {
    conSesion();
    // Sumar la lista daría 150 pagado y -4.50 de saldo; el backend ya descuenta el anulado.
    const lista = [
      pago('p1', 'Efectivo', 50, { anuladoEn: '2026-12-19T20:20:00Z', motivoAnulacion: 'Error' }),
      pago('p2', 'Yape', 100),
    ];
    await abrirCobro({
      cuentas: [cuentas([cuenta(1, 145.5, { pagos: lista, pagado: 100, saldo: 45.5 })])],
    });

    expect(tarjeta('Cuenta 1')).toHaveTextContent('S/ 145.50 · pagado S/ 100.00');
    expect(tarjeta('Cuenta 1')).toHaveTextContent('Saldo S/ 45.50');
    expect(screen.getByRole('button', { name: cobrar('45.50') })).toBeInTheDocument();
  });
});
