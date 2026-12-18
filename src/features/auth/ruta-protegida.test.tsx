import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse, delay } from 'msw';
import type { RouteObject } from 'react-router';
import { describe, expect, it } from 'vitest';
import { config } from '@/compartido/config';
import { Permisos } from '@/compartido/permisos';
import { crearAuth, localMiraflores, localPrincipal } from '@/test/datos';
import { renderizarApp, renderizarRutas } from '@/test/renderizar';
import { servidor } from '@/test/servidor';
import { tienePermiso } from './permisos';
import { RutaProtegida } from './ruta-protegida';
import { CLAVE_REFRESH, iniciarSesion, sesionActual } from './sesion';

const urlRefresh = `${config.apiUrl}/api/auth/refresh`;

/** Rutas mínimas: una sección que exige cocina.ver, más login y elegir local para ver a dónde redirige. */
const rutas: RouteObject[] = [
  { path: '/login', element: <h1>Pantalla de login</h1> },
  {
    path: '/elegir-local',
    element: (
      <RutaProtegida requiereLocal={false}>
        <h1>Pantalla de elegir local</h1>
      </RutaProtegida>
    ),
  },
  {
    path: '/cocina',
    element: (
      <RutaProtegida permiso={Permisos.CocinaVer}>
        <h1>Cola de cocina</h1>
      </RutaProtegida>
    ),
  },
];

describe('PA-03 · RF-03 Rutas protegidas', () => {
  it('Sin_sesion_va_al_login_recordando_a_donde_iba', async () => {
    const router = renderizarRutas(rutas, '/cocina?filtro=pendientes');

    expect(await screen.findByRole('heading', { name: 'Pantalla de login' })).toBeInTheDocument();
    // Primera visita, sin una sesión que haya vencido: recuerda el origen pero no avisa nada.
    expect(router.state.location.state).toEqual({
      desde: '/cocina?filtro=pendientes',
      vencida: false,
    });
  });

  it('Sin_local_va_a_elegir_local', async () => {
    iniciarSesion(
      crearAuth({ local: null, localesDisponibles: [localPrincipal, localMiraflores] }),
    );
    const router = renderizarRutas(rutas, '/cocina');

    expect(
      await screen.findByRole('heading', { name: 'Pantalla de elegir local' }),
    ).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/elegir-local');
  });

  it('Ruta_sin_permiso_muestra_403', async () => {
    iniciarSesion(crearAuth({ permisos: [Permisos.PedidosCrear] }));
    const router = renderizarRutas(rutas, '/cocina');

    expect(
      await screen.findByRole('heading', { name: 'No tienes permiso para ver esta sección' }),
    ).toBeInTheDocument();
    expect(screen.queryByText('Cola de cocina')).not.toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/cocina'); // 403 en el lugar
  });

  it('Con_el_permiso_entra', async () => {
    iniciarSesion(crearAuth({ permisos: [Permisos.CocinaVer] }));
    renderizarRutas(rutas, '/cocina');

    expect(await screen.findByRole('heading', { name: 'Cola de cocina' })).toBeInTheDocument();
  });

  it('El_super_admin_entra_sin_tener_el_permiso', async () => {
    iniciarSesion(crearAuth({ esSuperAdmin: true, permisos: [] }));
    renderizarRutas(rutas, '/cocina');

    expect(await screen.findByRole('heading', { name: 'Cola de cocina' })).toBeInTheDocument();
  });

  it('El_permiso_se_decide_por_codigo_nunca_por_nombre_de_rol', () => {
    const cajeroQueVeCocina = crearAuth({
      local: { ...localPrincipal, rol: 'Cajero' },
      permisos: [Permisos.CocinaVer],
    });
    const meseroSinCocina = crearAuth({
      local: { ...localPrincipal, rol: 'Mesero' },
      permisos: [Permisos.PedidosCrear],
    });

    iniciarSesion(cajeroQueVeCocina);
    expect(tienePermiso(sesionActual(), Permisos.CocinaVer)).toBe(true);
    iniciarSesion(meseroSinCocina);
    expect(tienePermiso(sesionActual(), Permisos.CocinaVer)).toBe(false);
  });
});

describe('PA-03 Recuperar la sesión al recargar', () => {
  it('Recargar_mantiene_la_sesion', async () => {
    localStorage.setItem(CLAVE_REFRESH, 'R-GUARDADO'); // recargó: memoria vacía, refresh token en localStorage
    let usado = '';
    servidor.use(
      http.post(urlRefresh, async ({ request }) => {
        usado = ((await request.json()) as { refreshToken: string }).refreshToken;
        await delay(30);
        return HttpResponse.json(
          crearAuth({ permisos: [Permisos.CocinaVer], refreshToken: 'R-NUEVO' }),
        );
      }),
    );
    renderizarRutas(rutas, '/cocina');

    expect(screen.getByRole('status')).toHaveTextContent('Recuperando tu sesión…');
    expect(await screen.findByRole('heading', { name: 'Cola de cocina' })).toBeInTheDocument();
    expect(usado).toBe('R-GUARDADO');
    expect(localStorage.getItem(CLAVE_REFRESH)).toBe('R-NUEVO');
  });

  it('Recargar_con_el_refresh_vencido_va_al_login', async () => {
    localStorage.setItem(CLAVE_REFRESH, 'R-VENCIDO');
    servidor.use(http.post(urlRefresh, () => new HttpResponse(null, { status: 401 })));
    const router = renderizarRutas(rutas, '/cocina');

    expect(await screen.findByRole('heading', { name: 'Pantalla de login' })).toBeInTheDocument();
    // La sesión venció al recargar: el login recuerda a dónde iba y lo avisa.
    expect(router.state.location.state).toEqual({ desde: '/cocina', vencida: true });
    expect(localStorage.getItem(CLAVE_REFRESH)).toBeNull();
  });

  it('Recargar_sin_conexion_ofrece_reintentar_y_conserva_la_sesion', async () => {
    localStorage.setItem(CLAVE_REFRESH, 'R-GUARDADO');
    let conRed = false;
    servidor.use(
      http.post(urlRefresh, () =>
        conRed
          ? HttpResponse.json(crearAuth({ permisos: [Permisos.CocinaVer] }))
          : HttpResponse.error(),
      ),
    );
    renderizarRutas(rutas, '/cocina');

    expect(
      await screen.findByRole('heading', { name: 'No hay conexión con el servidor' }),
    ).toBeInTheDocument();
    expect(localStorage.getItem(CLAVE_REFRESH)).toBe('R-GUARDADO');

    conRed = true;
    await userEvent.setup().click(screen.getByRole('button', { name: 'Reintentar' }));

    expect(await screen.findByRole('heading', { name: 'Cola de cocina' })).toBeInTheDocument();
  });

  it('Recargar_el_login_con_sesion_guardada_entra_sin_pedir_credenciales', async () => {
    localStorage.setItem(CLAVE_REFRESH, 'R-GUARDADO');
    servidor.use(http.post(urlRefresh, () => HttpResponse.json(crearAuth())));
    const router = renderizarApp('/login');

    expect(await screen.findByRole('heading', { name: 'Hola, Ana Torres' })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/');
  });

  it('Tras_entrar_vuelve_a_donde_iba', async () => {
    servidor.use(
      http.post(`${config.apiUrl}/api/auth/login`, () => HttpResponse.json(crearAuth())),
    );
    const router = renderizarApp('/no-existe-aun');
    router.navigate('/login', { state: { desde: '/' } });
    await screen.findByRole('heading', { name: 'RestSistem' });

    const usuario = userEvent.setup();
    await usuario.type(screen.getByLabelText('Correo'), 'ana@restsistem.local');
    await usuario.type(screen.getByLabelText('Contraseña'), 'Secreta123!');
    await usuario.click(screen.getByRole('button', { name: 'Ingresar' }));

    expect(await screen.findByRole('heading', { name: 'Hola, Ana Torres' })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/');
  });
});
