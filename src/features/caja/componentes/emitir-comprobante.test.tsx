import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, it, vi } from 'vitest';
import type { ComprobanteDto } from '@/api/generado/modelos';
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

/** Pedido 12 ya pagado (cuenta 1 por `monto`) y el diálogo de su comprobante abierto. */
async function abrirComprobante({ monto = 145.5 } = {}) {
  iniciarSesion(crearAuth({ permisos: permisosDeRol.cajero }));
  servidor.use(
    http.get(url('/api/pedidos/pedido-12'), () =>
      HttpResponse.json(pedidoPorCobrar({ estado: 'Pagado', total: monto, subtotal: monto })),
    ),
    http.get(url('/api/pedidos/pedido-12/cuentas'), () =>
      HttpResponse.json(cuentas([cuenta(1, monto, { pagos: [pago('p1', 'Efectivo', monto)] })])),
    ),
    http.get(url('/api/caja/turnos/actual'), () => HttpResponse.json(turno())),
    http.get(url('/api/pedidos'), () =>
      HttpResponse.json({ items: [], pagina: 1, tamano: 20, total: 0 }),
    ),
  );
  renderizarApp('/caja/pedidos/pedido-12');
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

  it('Tras_emitir_la_cuenta_ofrece_reimprimir', async () => {
    alEmitir(comprobante());
    const dialogo = await abrirComprobante();
    await emitir(dialogo);
    await userEvent.click(
      within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Listo' }),
    );

    expect(await screen.findByRole('button', { name: 'Reimprimir B001-123' })).toBeInTheDocument();
  });
});

describe('RF-13 Ticket del comprobante', () => {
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
