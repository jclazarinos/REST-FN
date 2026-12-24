import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { delay, http, HttpResponse } from 'msw';
import { describe, expect, it, vi } from 'vitest';
import type { ComprobanteDto, EnvioSunatDto } from '@/api/generado/modelos';
import { config } from '@/compartido/config';
import { iniciarSesion } from '@/features/auth';
import { crearAuth, permisosDeRol } from '@/test/datos';
import { renderizarApp } from '@/test/renderizar';
import { servidor } from '@/test/servidor';
import { comprobante, cuenta, cuentas, pedidoPorCobrar, turno } from '../datos-de-prueba';

const url = `${config.apiUrl}/api/comprobantes/comp-1`;

const envio = (cambios: Partial<EnvioSunatDto> = {}): EnvioSunatDto => ({
  intento: 1,
  operacion: 'Emision',
  entorno: 'Beta',
  resultado: 'Aceptado',
  codigo: '0',
  mensaje: 'Aceptado (prueba)',
  enviadoEn: '2026-12-19T20:05:10Z',
  ...cambios,
});
const sinRespuesta = { resultado: null, codigo: null, mensaje: 'Tiempo de espera agotado' };

const emitido = (cambios: Partial<ComprobanteDto> = {}) =>
  comprobante({ envios: [envio()], ...cambios });
const pendiente = emitido({ estadoSunat: 'Pendiente', envios: [envio(sinRespuesta)] });
const conBaja = (cambios: Partial<EnvioSunatDto>, bajaPendiente: boolean) =>
  emitido({
    estado: 'Anulado',
    motivoAnulacion: 'Error en el RUC',
    bajaPendiente,
    envios: [envio(), envio({ intento: 2, operacion: 'Baja', ...cambios })],
  });

function problema(status: number, detail: string) {
  return HttpResponse.json(
    { status, title: 'Title en inglés', detail },
    { status, headers: { 'Content-Type': 'application/problem+json' } },
  );
}

/** El comprobante que tiene el servidor (se puede cambiar) y cuántas veces se pidió. */
function enElServidor(inicial: ComprobanteDto) {
  const servido = { actual: inicial, lecturas: 0 };
  servidor.use(
    http.get(url, () => {
      servido.lecturas++;
      return HttpResponse.json(servido.actual);
    }),
  );
  return servido;
}

/** Responde, en orden, a cada POST y anota sus cuerpos. */
function alEnviar(accion: 'anular' | 'reenviar', ...respuestas: (ComprobanteDto | Response)[]) {
  const cuerpos: unknown[] = [];
  servidor.use(
    http.post(`${url}/${accion}`, async ({ request }) => {
      const texto = await request.text();
      const r = respuestas[Math.min(cuerpos.length, respuestas.length - 1)]!;
      cuerpos.push(texto ? JSON.parse(texto) : null);
      await delay(20);
      return r instanceof Response ? r.clone() : HttpResponse.json(r);
    }),
  );
  return cuerpos;
}

/** "S/ 5.00" con el espacio de no separación que pone formatearSoles. */
const conMontos = (texto: string) => texto.replaceAll('S/ ', 'S/\u00a0');

async function abrir(permisos: string[] = permisosDeRol.administradorLocal) {
  iniciarSesion(crearAuth({ permisos }));
  const router = renderizarApp('/comprobantes/comp-1');
  await screen.findByRole('heading', { name: 'Boleta B001-123' });
  return router;
}

async function abrirDialogo() {
  await userEvent.click(screen.getByRole('button', { name: 'Anular' }));
  return screen.findByRole('alertdialog', { name: '¿Anular boleta B001-123?' });
}

describe('PA-41 Detalle de un comprobante', () => {
  it('Muestra_el_comprobante_y_la_bitacora', async () => {
    enElServidor(
      emitido({
        clienteTipoDoc: 'DNI',
        clienteNumDoc: '45678912',
        clienteNombre: 'Rosa Díaz',
        descuento: 10,
        envios: [envio(sinRespuesta), envio({ intento: 2 })],
      }),
    );
    await abrir();

    expect(screen.getByText('Rosa Díaz · DNI 45678912', { selector: 'dd' })).toBeInTheDocument();
    const tabla = screen.getByRole('table', { name: 'Detalle del comprobante' });
    expect(
      within(tabla).getByRole('row', { name: conMontos('Lomo saltado 2 S/ 32.00 S/ 64.00') }),
    ).toBeInTheDocument();
    expect(
      within(tabla).getByRole('row', { name: conMontos('Descuento -S/ 10.00') }),
    ).toBeInTheDocument();
    expect(
      within(tabla).getByRole('row', { name: conMontos('Op. gravada S/ 123.31') }),
    ).toBeInTheDocument();
    expect(
      within(tabla).getByRole('row', { name: conMontos('IGV 18% S/ 22.19') }),
    ).toBeInTheDocument();
    expect(
      within(tabla).getByRole('row', { name: conMontos('Total S/ 145.50') }),
    ).toBeInTheDocument();

    const bitacora = screen.getByRole('region', { name: 'Envíos a SUNAT' });
    const [primero, segundo] = within(bitacora).getAllByRole('listitem');
    expect(primero).toHaveTextContent('1. Emisión · 19/12/2026 15:05');
    expect(primero).toHaveTextContent('Sin respuesta');
    expect(primero).toHaveTextContent('Tiempo de espera agotado');
    expect(segundo).toHaveTextContent('0: Aceptado (prueba)');
    expect(screen.getByRole('link', { name: 'Ver el cobro' })).toHaveAttribute(
      'href',
      '/caja/pedidos/pedido-12',
    );
  });

  it('Una_nota_de_venta_no_muestra_IGV_ni_SUNAT', async () => {
    enElServidor(comprobante({ tipo: 'NotaVenta', numero: 'NV01-7', estadoSunat: null }));
    iniciarSesion(crearAuth({ permisos: permisosDeRol.administradorLocal }));
    renderizarApp('/comprobantes/comp-1');
    await screen.findByRole('heading', { name: 'Nota de venta NV01-7' });
    expect(screen.queryByRole('row', { name: /IGV/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Envíos a SUNAT' })).not.toBeInTheDocument();
  });

  it('Reimprime_el_ticket', async () => {
    const imprimir = vi.spyOn(window, 'print').mockImplementation(() => {});
    enElServidor(emitido());
    await abrir();
    await userEvent.click(screen.getByRole('button', { name: 'Reimprimir' }));
    expect(imprimir).toHaveBeenCalledOnce();
    const ticket = screen.getByTestId('zona-impresion');
    expect(ticket).toHaveTextContent('BOLETA DE VENTA ELECTRÓNICAB001-123');
    expect(ticket).toHaveTextContent('Aceptado por SUNAT');
    expect(ticket).not.toHaveTextContent('ANULADO');
    imprimir.mockRestore();
  });

  it('Un_anulado_se_imprime_con_ANULADO', async () => {
    enElServidor(conBaja({}, false));
    await abrir();
    const ticket = screen.getByTestId('zona-impresion');
    expect(within(ticket).getAllByText('ANULADO - SIN VALIDEZ')).toHaveLength(2);
    expect(ticket).not.toHaveTextContent('Aceptado por SUNAT');
    expect(ticket).not.toHaveTextContent('Gracias por su visita');
    expect(screen.getByText('Error en el RUC', { selector: 'dd' })).toBeInTheDocument();
  });

  it('Anular_envia_el_motivo', async () => {
    enElServidor(emitido());
    const cuerpos = alEnviar('anular', conBaja({}, false));
    await abrir();
    const dialogo = await abrirDialogo();
    expect(dialogo).toHaveTextContent('no devuelve el dinero');
    expect(dialogo).not.toHaveTextContent('Conviene reenviarlo');

    await userEvent.type(within(dialogo).getByLabelText('Motivo'), '  Error en el RUC ');
    await userEvent.click(within(dialogo).getByRole('button', { name: 'Anular' }));

    expect(await screen.findByText('B001-123 quedó anulado.')).toBeInTheDocument();
    expect(cuerpos).toEqual([{ motivo: 'Error en el RUC' }]);
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    expect(screen.getByText('Anulado')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Anular' })).not.toBeInTheDocument();
  });

  it('Tras_anular_el_cobro_se_vuelve_a_pedir', async () => {
    enElServidor(emitido());
    alEnviar('anular', conBaja({}, false));
    let lecturas = 0;
    const api = (ruta: string) => `${config.apiUrl}/api/${ruta}`;
    servidor.use(
      http.get(api('pedidos/pedido-12'), () => HttpResponse.json(pedidoPorCobrar())),
      http.get(api('pedidos/pedido-12/cuentas'), () => {
        lecturas++;
        return HttpResponse.json(cuentas([cuenta(1, 145.5)]));
      }),
      http.get(api('caja/turnos/actual'), () => HttpResponse.json(turno())),
      http.get(api('pedidos'), () =>
        HttpResponse.json({ items: [], pagina: 1, tamano: 20, total: 0 }),
      ),
    );
    const router = await abrir();
    await userEvent.click(screen.getByRole('link', { name: 'Ver el cobro' }));
    await screen.findByRole('heading', { name: 'Cobrar pedido n.º 12' });
    await waitFor(() => expect(lecturas).toBe(1));

    await router.navigate('/comprobantes/comp-1');
    await screen.findByRole('heading', { name: 'Boleta B001-123' });
    const dialogo = await abrirDialogo();
    await userEvent.type(within(dialogo).getByLabelText('Motivo'), 'Error');
    await userEvent.click(within(dialogo).getByRole('button', { name: 'Anular' }));
    await screen.findByText('B001-123 quedó anulado.');

    await userEvent.click(screen.getByRole('link', { name: 'Ver el cobro' }));
    await waitFor(() => expect(lecturas).toBe(2)); // sin esto saldría vigente hasta 30 s
  });

  it('Anular_con_SUNAT_caida_avisa_que_la_baja_quedo_pendiente', async () => {
    enElServidor(emitido());
    alEnviar('anular', conBaja(sinRespuesta, true));
    await abrir();
    const dialogo = await abrirDialogo();
    await userEvent.type(within(dialogo).getByLabelText('Motivo'), 'Error');
    await userEvent.click(within(dialogo).getByRole('button', { name: 'Anular' }));

    expect(
      await screen.findByText('B001-123 quedó anulado, pero SUNAT aún no aceptó la baja.'),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Reenviar la baja' })).toBeInTheDocument();
  });

  it('Anular_sin_motivo_no_se_envia', async () => {
    enElServidor(pendiente);
    const cuerpos = alEnviar('anular', conBaja({}, false));
    await abrir();
    const dialogo = await abrirDialogo();
    expect(dialogo).toHaveTextContent('Conviene reenviarlo antes de anularlo'); // SUNAT pudo recibirlo

    await userEvent.type(within(dialogo).getByLabelText('Motivo'), '   ');
    await userEvent.click(within(dialogo).getByRole('button', { name: 'Anular' }));
    expect(await within(dialogo).findByText(/Escribe el motivo/)).toBeInTheDocument();
    expect(cuerpos).toHaveLength(0);
  });

  it('Doble_toque_anula_una_vez', async () => {
    enElServidor(emitido());
    const cuerpos = alEnviar('anular', conBaja({}, false));
    await abrir();
    const dialogo = await abrirDialogo();
    await userEvent.type(within(dialogo).getByLabelText('Motivo'), 'Error');
    const boton = within(dialogo).getByRole('button', { name: 'Anular' });
    fireEvent.click(boton);
    fireEvent.click(boton);

    await screen.findByText('B001-123 quedó anulado.');
    expect(cuerpos).toHaveLength(1);
  });

  it('Error_422_muestra_el_motivo', async () => {
    const servido = enElServidor(emitido());
    const cuerpos = alEnviar(
      'anular',
      problema(422, 'El comprobante B001-123 ya está anulado.'),
      conBaja({}, false),
    );
    await abrir();
    const dialogo = await abrirDialogo();
    await userEvent.type(within(dialogo).getByLabelText('Motivo'), 'Error');
    await userEvent.click(within(dialogo).getByRole('button', { name: 'Anular' }));

    expect(await within(dialogo).findByRole('alert')).toHaveTextContent(
      'El comprobante B001-123 ya está anulado.',
    );
    await waitFor(() => expect(servido.lecturas).toBe(2)); // se vuelve a pedir lo que hay

    // El candado se soltó: se puede volver a intentar.
    await userEvent.click(within(dialogo).getByRole('button', { name: 'Anular' }));
    await waitFor(() => expect(cuerpos).toHaveLength(2));
  });

  it('Reenviar_la_emision_pendiente', async () => {
    enElServidor(pendiente);
    const cuerpos = alEnviar(
      'reenviar',
      { ...pendiente, envios: [envio(sinRespuesta), envio({ intento: 2, ...sinRespuesta })] },
      emitido({ envios: [envio(sinRespuesta), envio({ intento: 2 }), envio({ intento: 3 })] }),
    );
    await abrir();
    const boton = screen.getByRole('button', { name: 'Reenviar' });
    fireEvent.click(boton);
    fireEvent.click(boton); // doble toque: uno solo
    expect(
      await screen.findByText('SUNAT sigue sin responder. Inténtalo más tarde.'),
    ).toBeInTheDocument();
    expect(cuerpos).toHaveLength(1);

    await userEvent.click(await screen.findByRole('button', { name: 'Reenviar' }));
    expect(await screen.findByText('SUNAT aceptó el comprobante.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Reenviar' })).not.toBeInTheDocument();
  });

  it('Reenviar_la_baja_pendiente', async () => {
    enElServidor(conBaja(sinRespuesta, true));
    alEnviar('reenviar', conBaja({ resultado: 'Rechazado' }, true), conBaja({}, false));
    await abrir();
    expect(screen.getByText(/para SUNAT sigue vigente/)).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Reenviar la baja' }));
    expect(await screen.findByText('SUNAT rechazó la baja.')).toBeInTheDocument();

    await userEvent.click(await screen.findByRole('button', { name: 'Reenviar la baja' }));
    expect(await screen.findByText('SUNAT aceptó la baja.')).toBeInTheDocument();
    expect(screen.queryByText(/para SUNAT sigue vigente/)).not.toBeInTheDocument();
  });

  it('Error_409_al_reenviar_avisa_y_vuelve_a_pedir', async () => {
    const servido = enElServidor(pendiente);
    const cuerpos = alEnviar('reenviar', problema(409, 'Otra persona modificó este dato.'));
    await abrir();
    servido.actual = emitido(); // otra caja ya lo había reenviado
    await userEvent.click(screen.getByRole('button', { name: 'Reenviar' }));

    expect(await screen.findByText('Otra persona modificó este dato.')).toBeInTheDocument();
    await waitFor(() =>
      expect(screen.queryByRole('button', { name: 'Reenviar' })).not.toBeInTheDocument(),
    );
    expect(cuerpos).toHaveLength(1);
  });

  it('Error_422_al_reenviar_vuelve_a_pedir', async () => {
    const servido = enElServidor(pendiente);
    alEnviar('reenviar', problema(422, 'No hay nada que reenviar.'));
    await abrir();
    servido.actual = emitido();
    await userEvent.click(screen.getByRole('button', { name: 'Reenviar' }));

    expect(await screen.findByText('No hay nada que reenviar.')).toBeInTheDocument();
    await waitFor(() =>
      expect(screen.queryByRole('button', { name: 'Reenviar' })).not.toBeInTheDocument(),
    );
  });

  it('Un_anulado_con_la_baja_aceptada_no_se_reenvia', async () => {
    // La emisión nunca tuvo respuesta, pero SUNAT ya aceptó la baja: no queda nada pendiente (RN-140).
    enElServidor({ ...conBaja({}, false), estadoSunat: 'Pendiente' });
    await abrir();
    expect(screen.getByText('Anulado')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Reenviar/ })).not.toBeInTheDocument();
  });

  it('Un_rechazado_se_anula_no_se_reenvia', async () => {
    enElServidor(
      emitido({ estadoSunat: 'Rechazado', envios: [envio({ resultado: 'Rechazado' })] }),
    );
    await abrir();
    expect(screen.getByText(/hay que anularlo y emitir otro/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Reenviar/ })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Anular' })).toBeInTheDocument();
  });

  it('Cada_accion_segun_su_permiso', async () => {
    enElServidor(pendiente);
    await abrir(['comprobantes.emitir']);
    expect(screen.queryByText(/Lo reenvía quien emite/)).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Reenviar' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Anular' })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Ver el cobro' })).not.toBeInTheDocument();
  });

  it('Quien_solo_anula_no_reenvia', async () => {
    enElServidor(pendiente);
    await abrir(['comprobantes.anular']);
    expect(screen.getByText(/Lo reenvía quien emite comprobantes/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Anular' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Reenviar' })).not.toBeInTheDocument();
  });

  it('Error_404_comprobante_de_otro_local', async () => {
    servidor.use(http.get(url, () => problema(404, 'No se encontró.')));
    iniciarSesion(crearAuth({ permisos: ['comprobantes.emitir'] }));
    renderizarApp('/comprobantes/comp-1');
    const aviso = await screen.findByRole('alert');
    expect(aviso).toHaveTextContent('Este comprobante no existe o es de otro local.');
    expect(within(aviso).getByRole('link', { name: 'Ver los comprobantes' })).toBeInTheDocument();
  });

  it('Sin_permiso_no_entra', async () => {
    const servido = enElServidor(emitido());
    iniciarSesion(crearAuth({ permisos: permisosDeRol.mesero }));
    renderizarApp('/comprobantes/comp-1');
    expect(await screen.findByText(/no tienes permiso/i)).toBeInTheDocument();
    expect(servido.lecturas).toBe(0);
  });
});
