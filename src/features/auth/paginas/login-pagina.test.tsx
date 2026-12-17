import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import { iniciarSesion, sesionActual } from '../sesion';
import { config } from '@/compartido/config';
import { crearAuth, localMiraflores, localPrincipal } from '@/test/datos';
import { renderizarApp } from '@/test/renderizar';
import { servidor } from '@/test/servidor';

const urlLogin = `${config.apiUrl}/api/auth/login`;

function problema(status: number, cuerpo: Record<string, unknown>) {
  return HttpResponse.json(
    { status, ...cuerpo },
    { status, headers: { 'Content-Type': 'application/problem+json' } },
  );
}

async function ingresar(email = 'ana@restsistem.local', password = 'Secreta123!') {
  const usuario = userEvent.setup();
  if (email) await usuario.type(screen.getByLabelText('Correo'), email); // '' = dejar el campo vacío
  if (password) await usuario.type(screen.getByLabelText('Contraseña'), password);
  await usuario.click(screen.getByRole('button', { name: 'Ingresar' }));
}

describe('PA-01 Iniciar sesión', () => {
  it('Login_correcto_con_un_local_entra_al_inicio', async () => {
    let cuerpo: unknown;
    servidor.use(
      http.post(urlLogin, async ({ request }) => {
        cuerpo = await request.json();
        return HttpResponse.json(crearAuth());
      }),
    );
    const router = renderizarApp('/login');

    await ingresar();

    expect(await screen.findByRole('heading', { name: 'Hola, Ana Torres' })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/');
    expect(cuerpo).toEqual({ email: 'ana@restsistem.local', password: 'Secreta123!' });
  });

  it('Login_con_varios_locales_va_a_elegir_local', async () => {
    servidor.use(
      http.post(urlLogin, () =>
        HttpResponse.json(
          crearAuth({ local: null, localesDisponibles: [localPrincipal, localMiraflores] }),
        ),
      ),
    );
    const router = renderizarApp('/login');

    await ingresar();

    expect(await screen.findByRole('heading', { name: 'Elige tu local' })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/elegir-local');
    expect(screen.getByText('Miraflores')).toBeInTheDocument();
  });

  it('Credenciales_invalidas_muestra_error', async () => {
    servidor.use(
      http.post(urlLogin, () =>
        problema(401, { title: 'No autorizado', detail: 'Credenciales inválidas.' }),
      ),
    );
    const router = renderizarApp('/login');

    await ingresar('ana@restsistem.local', 'equivocada');

    // Login ciego: no dice si falló el correo o la contraseña.
    expect(await screen.findByRole('alert')).toHaveTextContent('Correo o contraseña incorrectos.');
    expect(router.state.location.pathname).toBe('/login');
    expect(sesionActual()).toBeNull();
  });

  it('Sin_locales_activos_muestra_el_mensaje_del_backend', async () => {
    const motivo = 'No tienes locales asignados. Pide a un administrador que te asigne a uno.';
    servidor.use(
      http.post(urlLogin, () => problema(403, { title: 'Acceso denegado', detail: motivo })),
    );
    renderizarApp('/login');

    await ingresar();

    expect(await screen.findByRole('alert')).toHaveTextContent(motivo);
  });

  it('Error_400_del_backend_marca_el_campo', async () => {
    servidor.use(
      http.post(urlLogin, () =>
        problema(400, {
          title: 'Error de validación',
          errors: { Email: ['El correo no es válido.'] },
        }),
      ),
    );
    renderizarApp('/login');

    await ingresar();

    expect(await screen.findByText('El correo no es válido.')).toBeInTheDocument();
    expect(screen.getByLabelText('Correo')).toHaveAttribute('aria-invalid', 'true');
  });

  it('Formato_invalido_no_llama_al_backend', async () => {
    let llamadas = 0;
    servidor.use(
      http.post(urlLogin, () => {
        llamadas++;
        return HttpResponse.json(crearAuth());
      }),
    );
    renderizarApp('/login');

    await ingresar('ana', '');

    expect(await screen.findByText('El correo no tiene un formato válido.')).toBeInTheDocument();
    expect(screen.getByText('Escribe tu contraseña.')).toBeInTheDocument();
    expect(llamadas).toBe(0);
  });

  it('Con_sesion_iniciada_el_login_va_directo_al_inicio', async () => {
    iniciarSesion(crearAuth());
    const router = renderizarApp('/login');

    expect(await screen.findByRole('heading', { name: 'Hola, Ana Torres' })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/');
  });
});
