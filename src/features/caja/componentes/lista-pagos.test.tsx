import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { pago } from '../datos-de-prueba';
import { ListaPagos } from './lista-pagos';

describe('RF-14 ListaPagos', () => {
  it('Pago_anulado_no_ofrece_acciones', () => {
    const pagos = [
      pago('vigente', 'Yape', 100),
      pago('anulado', 'Efectivo', 50, {
        anuladoEn: '2026-12-19T20:20:00Z',
        motivoAnulacion: 'Error',
      }),
    ];

    render(
      <ListaPagos
        pagos={pagos}
        etiqueta="Pagos de Cuenta 1"
        acciones={(p) => <button type="button">Acción de {p.id}</button>}
      />,
    );

    // Las acciones (anular, ajustar: PA-15, PA-16) son para pagos vigentes; un anulado es solo rastro (RN-125).
    expect(screen.getByRole('button', { name: 'Acción de vigente' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Acción de anulado' })).not.toBeInTheDocument();
  });

  it('Sin_pagos_no_pinta_la_lista', () => {
    render(<ListaPagos pagos={[]} etiqueta="Pagos de Cuenta 1" />);

    expect(screen.queryByRole('list')).not.toBeInTheDocument();
  });
});
