import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, it, vi } from 'vitest';
import type { ComprobanteDeCuentaDto, ComprobanteDto } from '@/api/generado/modelos';
import { config } from '@/compartido/config';
import { iniciarSesion } from '@/features/auth';
import { crearAuth, permisosDeRol } from '@/test/datos';
import { renderizarApp } from '@/test/renderizar';
import { servidor } from '@/test/servidor';
import { comprobante, cuenta, cuentas, pago, pedidoPorCobrar, turno } from '../datos-de-prueba';

const url = (ruta: string) => `${config.apiUrl}${ruta}`;

function problema(status: number, detail?: string) {
  return HttpResponse.json(
    { status, title: 'Title en inglés', ...(detail && { detail }) },
    { status, headers: { 'Content-Type': 'application/problem+json' } },
  );
}

const vigente = (
  numero: string,
  tipo: ComprobanteDeCuentaDto['tipo'] = 'Boleta',
  id = 'comp-1',
): ComprobanteDeCuentaDto => ({
  id,
  tipo,
  numero,
  estadoSunat: tipo === 'NotaVenta' ? null : 'Aceptado',
});

/** Pedido 12 ya pagado (cuenta 1 por `monto`) con la cuenta que dice el backend en cada lectura (sus comprobantes). */
async function abrirCobroPagado({
  monto = 145.5,
  comprobantes = [[]],
}: { monto?: number; comprobantes?: ComprobanteDeCuentaDto[][] } = {}) {
  iniciarSesion(crearAuth({ permisos: permisosDeRol.cajero }));
  let lecturas = 0;
  servidor.use(
    http.get(url('/api/pedidos/pedido-12'), () =>
      HttpResponse.json(pedidoPorCobrar({ estado: 'Pagado', total: monto, subtotal: monto })),
    ),
    http.get(url('/api/pedidos/pedido-12/cuentas'), () =>
      HttpResponse.json(
        cuentas([
          cuenta(1, monto, {
            pagos: [pago('p1', 'Efectivo', monto)],
            comprobantes: comprobantes[Math.min(lecturas++, comprobantes.length - 1)]!,
          }),
        ]),
      ),
    ),
    http.get(url('/api/caja/turnos/actual'), () => HttpResponse.json(turno())),
    http.get(url('/api/pedidos'), () =>
      HttpResponse.json({ items: [], pagina: 1, tamano: 20, total: 0 }),
    ),
  );
  renderizarApp('/caja/pedidos/pedido-12');
  await screen.findByRole('listitem', { name: 'Cuenta 1' });
}

/** El pedido 12 pagado, sin comprobantes, con el diálogo para emitir abierto. */
async function abrirComprobante({
  monto = 145.5,
  comprobantes = [[]] as ComprobanteDeCuentaDto[][],
} = {}) {
  await abrirCobroPagado({ monto, comprobantes });
  await userEvent.click(await screen.findByRole('button', { name: 'Emitir comprobante' }));
  return screen.findByRole('alertdialog', { name: 'Comprobante de la cuenta 1' });
}

function alEmitir(...respuestas: (ComprobanteDto | Response)[]) {
  const cuerpos: unknown[] = [];
  servidor.use(
    http.post(url('/api/pedidos/pedido-12/cuentas/1/comprobantes'), async ({ request }) => {
      cuerpos.push(await request.json());
      const r = respuestas[Math.min(cuerpos.length - 1, respuestas.length - 1)]!;
      return r instanceof Response ? r : HttpResponse.json(r, { status: 201 });
    }),
  );
  return cuerpos;
}

const elegir = (d: HTMLElement, opcion: string) =>
  userEvent.click(within(d).getByRole('radio', { name: opcion }));
const emitir = (d: HTMLElement) =>
  userEvent.click(within(d).getByRole('button', { name: 'Emitir' }));

describe('PA-11 Emitir comprobante', () => {
  it('Emitir_boleta_sin_documento', async () => {
    const cuerpos = alEmitir(comprobante());
    const dialogo = await abrirComprobante();
    expect(within(dialogo).getByRole('radio', { name: 'Boleta' })).toHaveAttribute(
      'aria-checked',
      'true',
    );

    await emitir(dialogo);

    const emitido = await screen.findByRole('alertdialog', { name: 'Boleta B001-123 emitida' });
    expect(within(emitido).getByText('Aceptado por SUNAT')).toBeInTheDocument();
    expect(cuerpos).toEqual([
      {
        tipo: 'Boleta',
        clienteTipoDoc: 'Ninguno',
        clienteNumDoc: null,
        clienteNombre: null,
        clienteDireccion: null,
      },
    ]);
  });

  it('Buscar_RUC_completa_nombre_y_direccion', async () => {
    servidor.use(
      http.get(url('/api/documentos/RUC/20123456789'), () =>
        HttpResponse.json({
          tipo: 'RUC',
          numero: '20123456789',
          nombre: 'EMPRESA DEMO S.A.C.',
          direccion: 'Av. Larco 123, Miraflores',
          estado: 'ACTIVO',
          condicion: 'HABIDO',
          alertas: [],
          desdeCache: false,
          desactualizado: true,
          consultadoEn: '2026-12-19T20:00:00Z',
        }),
      ),
    );
    const cuerpos = alEmitir(
      comprobante({ tipo: 'Factura', numero: 'F001-45', clienteTipoDoc: 'RUC' }),
    );
    const dialogo = await abrirComprobante();

    await elegir(dialogo, 'Factura');
    await elegir(dialogo, 'RUC');
    const buscar = within(dialogo).getByRole('button', { name: 'Buscar' });
    expect(buscar).toBeDisabled(); // sin los 11 dígitos no busca
    await userEvent.type(within(dialogo).getByLabelText('Número de RUC'), '20123456789');
    await userEvent.click(buscar);

    expect(await within(dialogo).findByDisplayValue('EMPRESA DEMO S.A.C.')).toBeInTheDocument();
    expect(within(dialogo).getByLabelText('Dirección fiscal')).toHaveValue(
      'Av. Larco 123, Miraflores',
    );
    expect(
      within(dialogo).getByText('Dato del padrón posiblemente desactualizado.'),
    ).toBeInTheDocument();

    await emitir(dialogo);
    await screen.findByRole('alertdialog', { name: 'Factura F001-45 emitida' });
    expect(cuerpos).toEqual([
      {
        tipo: 'Factura',
        clienteTipoDoc: 'RUC',
        clienteNumDoc: '20123456789',
        clienteNombre: 'EMPRESA DEMO S.A.C.',
        clienteDireccion: 'Av. Larco 123, Miraflores',
      },
    ]);
  });

  it('Buscar_un_documento_sin_servicio_pide_el_nombre_a_mano', async () => {
    servidor.use(
      http.get(url('/api/documentos/DNI/45678912'), () =>
        problema(503, 'El servicio no responde.'),
      ),
    );
    const dialogo = await abrirComprobante();

    await elegir(dialogo, 'DNI');
    await userEvent.type(within(dialogo).getByLabelText('Número de DNI'), '45678912');
    await userEvent.click(within(dialogo).getByRole('button', { name: 'Buscar' }));

    expect(
      await within(dialogo).findByText(
        'No se pudo consultar el documento: escribe el nombre a mano.',
      ),
    ).toBeInTheDocument();
  });

  it('Factura_sin_RUC_no_se_envia', async () => {
    const cuerpos = alEmitir(comprobante());
    const dialogo = await abrirComprobante();

    await elegir(dialogo, 'Factura');
    await emitir(dialogo);

    expect(await within(dialogo).findByText('La factura se emite a un RUC.')).toBeInTheDocument();
    expect(cuerpos).toHaveLength(0);
  });

  it('Boleta_de_700_exige_documento', async () => {
    const cuerpos = alEmitir(comprobante());
    const dialogo = await abrirComprobante({ monto: 750 });

    await emitir(dialogo);

    expect(
      await within(dialogo).findByText(
        'Una boleta de S/ 700.00 o más necesita el documento del cliente.',
        {
          normalizer: (t) => t.replace(/\s+/g, ' '),
        },
      ),
    ).toBeInTheDocument();
    expect(cuerpos).toHaveLength(0);
  });

  it('SUNAT_pendiente_lo_avisa_y_deja_imprimir', async () => {
    const imprimir = vi.spyOn(window, 'print').mockImplementation(() => {});
    alEmitir(comprobante({ estadoSunat: 'Pendiente' }));
    const dialogo = await abrirComprobante();

    await emitir(dialogo);

    const emitido = await screen.findByRole('alertdialog', { name: 'Boleta B001-123 emitida' });
    expect(
      within(emitido).getByText(/SUNAT no respondió; la venta está guardada/),
    ).toBeInTheDocument();
    await userEvent.click(within(emitido).getByRole('button', { name: 'Imprimir' }));
    expect(imprimir).toHaveBeenCalledOnce();
    imprimir.mockRestore();
  });

  it('Error_409_ya_tiene_comprobante_muestra_el_motivo', async () => {
    alEmitir(problema(409, 'La cuenta 1 ya tiene la boleta B001-120 vigente.'));
    const dialogo = await abrirComprobante();

    await emitir(dialogo);

    expect(await within(dialogo).findByRole('alert')).toHaveTextContent(
      'La cuenta 1 ya tiene la boleta B001-120 vigente.',
    );
  });

  it('Error_422_sin_serie_muestra_el_motivo', async () => {
    alEmitir(problema(422, 'El local no tiene una serie de Boleta configurada.'));
    const dialogo = await abrirComprobante();

    await emitir(dialogo);

    expect(await within(dialogo).findByRole('alert')).toHaveTextContent(
      'El local no tiene una serie de Boleta configurada.',
    );
  });

  it('Tras_emitir_la_cuenta_ofrece_reimprimir_y_ya_no_emitir', async () => {
    alEmitir(comprobante());
    // La cuenta se vuelve a pedir tras emitir y el backend ya la trae con su boleta (CU-47).
    const dialogo = await abrirComprobante({ comprobantes: [[], [vigente('B001-123')]] });
    await emitir(dialogo);
    await userEvent.click(
      within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Listo' }),
    );

    expect(
      await screen.findByRole('button', { name: 'Reimprimir boleta B001-123' }),
    ).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Emitir comprobante' })).not.toBeInTheDocument();
  });
});

describe('PA-10 Reimprimir', () => {
  it('Cuenta_con_boleta_ofrece_reimprimir_y_no_emitir', async () => {
    const imprimir = vi.spyOn(window, 'print').mockImplementation(() => {});
    let pedidas = 0;
    servidor.use(
      http.get(url('/api/comprobantes/comp-1'), () => {
        pedidas++;
        return HttpResponse.json(comprobante());
      }),
    );
    await abrirCobroPagado({ comprobantes: [[vigente('B001-123')]] }); // emitida antes (otra pestaña, otro día)

    expect(screen.queryByRole('button', { name: 'Emitir comprobante' })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Reimprimir boleta B001-123' }));

    const emitido = await screen.findByRole('alertdialog', { name: 'Boleta B001-123 emitida' });
    await userEvent.click(within(emitido).getByRole('button', { name: 'Imprimir' }));
    expect(imprimir).toHaveBeenCalledOnce();
    expect(screen.getByTestId('zona-impresion')).toHaveTextContent('B001-123');
    expect(pedidas).toBe(1);
    imprimir.mockRestore();
  });

  it('Con_solo_nota_de_venta_ofrece_reimprimirla_y_emitir_la_boleta', async () => {
    await abrirCobroPagado({ comprobantes: [[vigente('NV01-9', 'NotaVenta', 'comp-9')]] });

    expect(
      screen.getByRole('button', { name: 'Reimprimir nota de venta NV01-9' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Emitir comprobante' })).toBeInTheDocument(); // RN-45: la NV no lo impide
  });

  it('Reimprimir_sin_conexion_muestra_reintentar', async () => {
    let pedidas = 0;
    servidor.use(
      http.get(url('/api/comprobantes/comp-1'), () =>
        ++pedidas === 1 ? HttpResponse.error() : HttpResponse.json(comprobante()),
      ),
    );
    await abrirCobroPagado({ comprobantes: [[vigente('B001-123')]] });

    await userEvent.click(screen.getByRole('button', { name: 'Reimprimir boleta B001-123' }));
    const dialogo = await screen.findByRole('alertdialog', { name: 'Reimprimir comprobante' });
    await userEvent.click(await within(dialogo).findByRole('button', { name: 'Reintentar' }));

    expect(
      await screen.findByRole('alertdialog', { name: 'Boleta B001-123 emitida' }),
    ).toBeInTheDocument();
  });
});

describe('RF-13 Ticket del comprobante', () => {
  it('El_ticket_lleva_los_datos_del_emisor', async () => {
    alEmitir(
      comprobante({
        emisor: {
          ruc: '20131312955',
          razonSocial: 'Restaurantes del Sur SAC',
          nombreComercial: 'El Fogón',
          domicilioFiscal: 'Av. Arequipa 100, Lima',
          direccionEstablecimiento: 'Jr. Unión 200, Lima',
          codigoEstablecimiento: '0002',
        },
      }),
    );
    const dialogo = await abrirComprobante();
    await emitir(dialogo);
    await screen.findByRole('alertdialog', { name: 'Boleta B001-123 emitida' });

    const texto = screen.getByTestId('zona-impresion').textContent!.replace(/\s+/g, ' ');
    for (const parte of [
      'El Fogón',
      'Restaurantes del Sur SAC',
      'RUC 20131312955',
      'Av. Arequipa 100, Lima',
      'Establecimiento: Jr. Unión 200, Lima',
    ]) {
      expect(texto).toContain(parte);
    }
    expect(texto).not.toContain('Local principal'); // con emisor, el nombre del local no se repite
    expect(texto.indexOf('RUC 20131312955')).toBeLessThan(
      texto.indexOf('BOLETA DE VENTA ELECTRÓNICA'),
    );
  });

  it('Si_el_local_es_el_domicilio_fiscal_no_se_repite', async () => {
    alEmitir(
      comprobante({
        emisor: {
          ruc: '20131312955',
          razonSocial: 'Restaurantes del Sur SAC',
          nombreComercial: null,
          domicilioFiscal: 'Av. Arequipa 100, Lima',
          direccionEstablecimiento: 'Av. Arequipa 100, Lima',
          codigoEstablecimiento: '0000',
        },
      }),
    );
    const dialogo = await abrirComprobante();
    await emitir(dialogo);
    await screen.findByRole('alertdialog', { name: 'Boleta B001-123 emitida' });

    const ticket = screen.getByTestId('zona-impresion');
    expect(ticket).not.toHaveTextContent('Establecimiento:');
    expect(ticket.textContent!.match(/Av\. Arequipa 100, Lima/g)).toHaveLength(1);
  });

  it('El_ticket_muestra_numero_lineas_igv_y_total', async () => {
    alEmitir(
      comprobante({
        clienteTipoDoc: 'DNI',
        clienteNumDoc: '45678912',
        clienteNombre: 'JUAN PEREZ',
      }),
    );
    const dialogo = await abrirComprobante();
    await emitir(dialogo);
    await screen.findByRole('alertdialog', { name: 'Boleta B001-123 emitida' });

    const ticket = screen.getByTestId('zona-impresion');
    expect(ticket.parentElement).toBe(document.body);
    const texto = ticket.textContent!.replace(/\s+/g, ' ');
    for (const parte of [
      'Local principal',
      'BOLETA DE VENTA ELECTRÓNICA',
      'B001-123',
      'DNI: 45678912',
      'JUAN PEREZ',
      '2 x Lomo saltado',
      'Op. gravadaS/ 123.31',
      'IGV 18%S/ 22.19',
      'TOTALS/ 145.50',
      'Hash: abc123hash',
    ]) {
      expect(texto).toContain(parte);
    }
  });

  it('La_nota_de_venta_no_es_comprobante_de_pago', async () => {
    alEmitir(comprobante({ tipo: 'NotaVenta', numero: 'NV01-9', estadoSunat: null, hash: null }));
    const dialogo = await abrirComprobante();
    await elegir(dialogo, 'Nota de venta');
    await emitir(dialogo);

    await waitFor(() =>
      expect(screen.getByTestId('zona-impresion')).toHaveTextContent(
        'No es un comprobante de pago.',
      ),
    );
    expect(screen.getByTestId('zona-impresion')).not.toHaveTextContent('IGV');
  });
});
