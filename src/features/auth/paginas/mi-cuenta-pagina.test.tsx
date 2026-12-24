import { fireEvent, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import { config } from '@/compartido/config';
import { crearAuth, permisosDeRol } from '@/test/datos';
import { renderizarApp } from '@/test/renderizar';
import { servidor } from '@/test/servidor';
import { accessToken, iniciarSesion, refreshToken } from '../sesion';

const problema = (status: number, detail: string) =>
  HttpResponse.json(
    { status, title: 'Title en inglés', detail },
    { status, headers: { 'Content-Type': 'application/problem+json' } },
  );

async function abrir(rechazo?: () => Response) {
  iniciarSesion(crearAuth({ permisos: permisosDeRol.mesero }));
  const envios: unknown[] = [];
  servidor.use(
    http.post(`${config.apiUrl}/api/auth/cambiar-password`, async ({ request }) => {
      envios.push(await request.json());
      return (
        rechazo?.() ??
        HttpResponse.json(
          crearAuth({
            permisos: permisosDeRol.mesero,
            accessToken: 'access-nuevo',
            refreshToken: 'refresh-nuevo',
          }),
        )
      );
    }),
  );
  const router = renderizarApp('/');
  await userEvent.click(await screen.findByRole('link', { name: 'Mi cuenta: Ana Torres' }));
  await screen.findByRole('heading', { name: 'Mi cuenta' });
  return { envios, router };
}

const campo = (etiqueta: string) => screen.getByLabelText(etiqueta);
async function llenar(actual: string, nueva: string, repetida = nueva) {
  for (const [etiqueta, texto] of [
    ['Contraseña actual', actual],
    ['Contraseña nueva', nueva],
    ['Repite la contraseña nueva', repetida],
  ] as const) {
    await userEvent.clear(campo(etiqueta));
    if (texto) await userEvent.type(campo(etiqueta), texto);
  }
}
const boton = () => screen.getByRole('button', { name: 'Cambiar contraseña' });

describe('PA-37 Mi contraseña', () => {
  it('Cambiar_la_contrasena_conserva_la_sesion', async () => {
    const { envios, router } = await abrir();
    expect(router.state.location.pathname).toBe('/mi-cuenta');
    expect(screen.getByText(/En los otros equipos/)).toBeInTheDocument();
    await llenar('la de antes', 'una nueva ');
    await userEvent.click(boton());

    expect(await screen.findByText('Contraseña cambiada.')).toBeInTheDocument();
    expect(envios).toEqual([{ actual: 'la de antes', nueva: 'una nueva ' }]); // tal cual, sin recortar
    // El servidor revocó los tokens de antes: sin guardar los nuevos, saldría al renovar.
    expect(accessToken()).toBe('access-nuevo');
    expect(refreshToken()).toBe('refresh-nuevo');
    expect(router.state.location.pathname).toBe('/mi-cuenta');
    expect(campo('Contraseña actual')).toHaveValue('');
    expect(campo('Contraseña nueva')).toHaveValue('');
  });

  it.each([
    ['', 'una nueva', 'una nueva', 'Escribe tu contraseña actual.'],
    ['la de antes', '1234567', '1234567', 'Al menos 8 caracteres.'],
    ['la de antes', 'la de antes', 'la de antes', 'Debe ser distinta de la actual.'],
    ['la de antes', 'una nueva', 'otra nueva', 'No coincide con la nueva.'],
  ])('Datos_invalidos_no_se_envian "%s" "%s" "%s"', async (actual, nueva, repetida, mensaje) => {
    const { envios } = await abrir();
    await llenar(actual, nueva, repetida);
    await userEvent.click(boton());

    expect(await screen.findByText(mensaje)).toBeInTheDocument();
    expect(envios).toHaveLength(0);
  });

  it('Error_422_actual_incorrecta', async () => {
    const motivo = 'La contraseña actual no es correcta.';
    const { envios } = await abrir(() => problema(422, motivo));
    await llenar('equivocada', 'una nueva');
    await userEvent.click(boton());

    expect(await screen.findByText(motivo)).toBeInTheDocument();
    expect(campo('Contraseña actual')).toHaveAttribute('aria-invalid', 'true');
    expect(campo('Contraseña nueva')).toHaveValue('una nueva');
    expect(accessToken()).toBe('access-token-de-prueba');
    await userEvent.click(boton()); // se puede reintentar
    await waitFor(() => expect(envios).toHaveLength(2));
  });

  it('Otro_error_va_en_el_formulario', async () => {
    await abrir(() => HttpResponse.error());
    await llenar('la de antes', 'una nueva');
    await userEvent.click(boton());

    expect(await screen.findByRole('alert')).toHaveTextContent('No hay conexión con el servidor');
  });

  it('Doble_toque_envia_una_vez', async () => {
    const { envios } = await abrir();
    await llenar('la de antes', 'una nueva');
    fireEvent.click(boton());
    fireEvent.click(boton());

    await screen.findByText('Contraseña cambiada.');
    expect(envios).toHaveLength(1);
  });
});
