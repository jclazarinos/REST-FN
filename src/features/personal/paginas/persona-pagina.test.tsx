import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import type { UsuarioDetalleDto } from '@/api/generado/modelos';
import { iniciarSesion } from '@/features/auth';
import { crearAuth, localMiraflores, localPrincipal, permisosDeRol } from '@/test/datos';
import { renderizarApp } from '@/test/renderizar';
import { servidor } from '@/test/servidor';
import {
  crearPersona,
  enMiraflores,
  enPrincipal,
  entrarAdministrador,
  entrarSuperAdmin,
  problema,
  rolCajero,
  rolMesero,
  urlUsuarios,
} from '../datos-de-prueba';

interface Envio {
  metodo: string;
  ruta: string;
  cuerpo: unknown;
}

/** Una persona en el "servidor": cada escritura la cambia, o responde `rechazo`. */
function enElServidor(inicial: UsuarioDetalleDto, rechazo?: () => Response) {
  let persona = inicial;
  const envios: Envio[] = [];
  const anotar = async (request: Request) => {
    const texto = await request.text();
    envios.push({
      metodo: request.method,
      ruta: new URL(request.url).pathname.replace('/api/usuarios', ''),
      cuerpo: texto ? JSON.parse(texto) : null,
    });
  };
  servidor.use(
    http.get(`${urlUsuarios}/roles-asignables`, () => HttpResponse.json([rolCajero, rolMesero])),
    http.get(urlUsuarios, () =>
      HttpResponse.json({ items: [persona], pagina: 1, tamano: 20, total: 1 }),
    ),
    http.get(`${urlUsuarios}/${inicial.id}`, () => HttpResponse.json(persona)),
    http.post(urlUsuarios, async ({ request }) => {
      await anotar(request);
      return rechazo?.() ?? HttpResponse.json(persona, { status: 201 });
    }),
    http.put(`${urlUsuarios}/:id`, async ({ request }) => {
      const cuerpo = (await request.clone().json()) as Partial<UsuarioDetalleDto>;
      await anotar(request);
      if (rechazo) return rechazo();
      persona = { ...persona, ...cuerpo };
      return HttpResponse.json(persona);
    }),
    http.put(`${urlUsuarios}/:id/locales/:localId`, async ({ params, request }) => {
      const { rolId, activo } = (await request.clone().json()) as {
        rolId: string;
        activo: boolean;
      };
      await anotar(request);
      if (rechazo) return rechazo();
      const local = params.localId === localPrincipal.id ? enPrincipal : enMiraflores;
      const rol = rolId === rolCajero.id ? 'Cajero' : 'Mesero';
      persona = {
        ...persona,
        locales: [
          ...persona.locales.filter((a) => a.localId !== params.localId),
          { ...local, rolId, rol, activo },
        ],
      };
      return HttpResponse.json(persona);
    }),
    http.delete(`${urlUsuarios}/:id/locales/:localId`, async ({ request }) => {
      await anotar(request);
      return rechazo?.() ?? new HttpResponse(null, { status: 204 });
    }),
    http.post(`${urlUsuarios}/:id/password`, async ({ request }) => {
      await anotar(request);
      return rechazo?.() ?? new HttpResponse(null, { status: 204 });
    }),
  );
  return envios;
}

const tocar = (nombre: string) => userEvent.click(screen.getByRole('button', { name: nombre }));
const campo = (etiqueta: string) => screen.getByLabelText(etiqueta);
async function escribir(etiqueta: string, texto: string) {
  await userEvent.clear(campo(etiqueta));
  if (texto) await userEvent.type(campo(etiqueta), texto);
}
/** Dos toques en el acto, antes de que el botón alcance a desactivarse. */
function dobleToque(boton: HTMLElement) {
  fireEvent.click(boton);
  fireEvent.click(boton);
}
const enElDialogo = (nombre: string) =>
  within(screen.getByRole('alertdialog')).getByRole('button', { name: nombre });

describe('PA-36 Alta de una persona', () => {
  async function abrir(rechazo?: () => Response, entrar = entrarAdministrador) {
    entrar();
    const envios = enElServidor(crearPersona(), rechazo);
    const router = renderizarApp('/administracion/personal/nuevo');
    await screen.findByLabelText('Nombre');
    return { envios, router };
  }

  async function llenar() {
    await escribir('Nombre', ' Rosa Quispe ');
    await escribir('Correo', 'rosa@restsistem.local');
    await userEvent.selectOptions(campo('Rol'), 'Mesero');
    await escribir('Contraseña temporal', 'temporal 1');
  }

  it('Crear_envia_los_datos_y_abre_la_ficha', async () => {
    const { envios, router } = await abrir();
    expect(screen.queryByLabelText('Local')).not.toBeInTheDocument(); // crea en su local
    await llenar();
    expect(screen.getByText('Toma pedidos en el salón.')).toBeInTheDocument();
    await tocar('Agregar persona');

    expect(await screen.findByText('Rosa Quispe ya puede entrar con su correo.')).toBeVisible();
    expect(envios).toEqual([
      {
        metodo: 'POST',
        ruta: '',
        cuerpo: {
          nombre: 'Rosa Quispe',
          email: 'rosa@restsistem.local',
          password: 'temporal 1',
          localId: localPrincipal.id,
          rolId: 'rol-mesero',
        },
      },
    ]);
    expect(await screen.findByRole('heading', { name: 'Rosa Quispe' })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/administracion/personal/per-rosa');
    expect(router.state.historyAction).toBe('REPLACE'); // "atrás" no vuelve al alta
  });

  it('Super_admin_elige_el_local', async () => {
    const { envios } = await abrir(undefined, entrarSuperAdmin);
    expect(campo('Local')).toHaveDisplayValue('Local principal');
    await userEvent.selectOptions(campo('Local'), 'Miraflores');
    await llenar();
    await tocar('Agregar persona');

    await waitFor(() => expect(envios).toHaveLength(1));
    expect(envios[0]?.cuerpo).toMatchObject({ localId: localMiraflores.id, rolId: 'rol-mesero' });
  });

  it('Datos_invalidos_no_se_envian', async () => {
    const { envios } = await abrir();
    await escribir('Correo', 'rosa');
    await escribir('Contraseña temporal', '1234567');
    await tocar('Agregar persona');

    expect(await screen.findByText('Escribe su nombre completo.')).toBeInTheDocument();
    expect(screen.getByText('El correo no tiene un formato válido.')).toBeInTheDocument();
    expect(screen.getByText('Elige su rol.')).toBeInTheDocument();
    expect(screen.getByText('Al menos 8 caracteres.')).toBeInTheDocument();
    expect(envios).toHaveLength(0);
  });

  it('Error_400_marca_el_campo', async () => {
    await abrir(() => problema(400, { errors: { Email: ['Ese correo no es válido.'] } }));
    await llenar();
    await tocar('Agregar persona');

    expect(await screen.findByText('Ese correo no es válido.')).toBeInTheDocument();
    expect(campo('Correo')).toHaveAttribute('aria-invalid', 'true');
  });

  it('Error_409_correo_repetido', async () => {
    const motivo = "Ya existe un usuario con el email 'rosa@restsistem.local'.";
    const { envios } = await abrir(() => problema(409, { detail: motivo }));
    await llenar();
    await tocar('Agregar persona');

    expect(await screen.findByRole('alert')).toHaveTextContent(motivo);
    expect(campo('Contraseña temporal')).toHaveValue('temporal 1');
    await tocar('Agregar persona'); // se puede reintentar
    await waitFor(() => expect(envios).toHaveLength(2));
  });

  it('Doble_toque_crea_una_sola', async () => {
    const { envios } = await abrir();
    await llenar();
    dobleToque(screen.getByRole('button', { name: 'Agregar persona' }));

    await screen.findByRole('heading', { name: 'Rosa Quispe' });
    expect(envios).toHaveLength(1);
  });

  it('Un_toque_mientras_se_abre_la_ficha_no_crea_otra', async () => {
    const { envios } = await abrir();
    await llenar();
    // Al aparecer el aviso, el formulario sigue a la vista un instante.
    let reenviado = false;
    const observador = new MutationObserver(() => {
      const formulario = document.querySelector('form');
      if (reenviado || !formulario || !document.body.textContent.includes('ya puede entrar'))
        return;
      reenviado = true;
      fireEvent.submit(formulario);
    });
    observador.observe(document.body, { childList: true, subtree: true });
    await tocar('Agregar persona');
    await screen.findByRole('heading', { name: 'Rosa Quispe' });
    observador.disconnect();

    expect(envios.filter((e) => e.metodo === 'POST')).toHaveLength(1);
  });

  it('Si_fallan_los_roles_se_puede_reintentar', async () => {
    entrarAdministrador();
    enElServidor(crearPersona());
    servidor.use(http.get(`${urlUsuarios}/roles-asignables`, () => HttpResponse.error()));
    renderizarApp('/administracion/personal/nuevo');

    const aviso = await screen.findByRole('alert');
    enElServidor(crearPersona());
    await userEvent.click(within(aviso).getByRole('button', { name: 'Reintentar' }));
    expect(await screen.findByLabelText('Rol')).toBeInTheDocument();
  });
});

describe('PA-36 Ficha de una persona', () => {
  async function abrir(
    persona = crearPersona(),
    rechazo?: () => Response,
    entrar = entrarAdministrador,
  ) {
    entrar();
    const envios = enElServidor(persona, rechazo);
    const router = renderizarApp(`/administracion/personal/${persona.id}`);
    await screen.findByRole('heading', { name: persona.nombre });
    if (!persona.esSuperAdmin) await screen.findByRole('region', { name: 'Rol en el local' });
    return { envios, router };
  }

  it('Corregir_el_nombre', async () => {
    const { envios } = await abrir();
    expect(screen.getByRole('button', { name: 'Guardar nombre' })).toBeDisabled();
    expect(screen.getByText('rosa@restsistem.local')).toBeInTheDocument();
    await escribir('Nombre', 'Rosa Quispe Díaz');
    dobleToque(screen.getByRole('button', { name: 'Guardar nombre' }));

    expect(await screen.findByText('Nombre guardado.')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Rosa Quispe Díaz' })).toBeInTheDocument();
    expect(envios).toEqual([
      { metodo: 'PUT', ruta: '/per-rosa', cuerpo: { nombre: 'Rosa Quispe Díaz', activo: true } },
    ]);
  });

  it('Si_falla_el_nombre_se_puede_reintentar', async () => {
    const { envios } = await abrir(crearPersona(), () =>
      problema(400, { errors: { Nombre: ['Ese nombre no es válido.'] } }),
    );
    await escribir('Nombre', 'Rosa Q.');
    await tocar('Guardar nombre');
    expect(await screen.findByText('Ese nombre no es válido.')).toBeInTheDocument();
    await tocar('Guardar nombre');

    await waitFor(() => expect(envios).toHaveLength(2));
    expect(campo('Nombre')).toHaveValue('Rosa Q.');
  });

  it('Corregir_el_nombre_de_una_inactiva_no_la_activa', async () => {
    const { envios } = await abrir(crearPersona({ activo: false }));
    await escribir('Nombre', 'Rosa Q.');
    await tocar('Guardar nombre');

    await waitFor(() => expect(envios).toHaveLength(1));
    expect(envios[0]?.cuerpo).toEqual({ nombre: 'Rosa Q.', activo: false });
  });

  it('Cambiar_el_rol', async () => {
    const { envios } = await abrir();
    expect(campo('Rol')).toHaveDisplayValue('Mesero');
    expect(screen.getByRole('button', { name: 'Guardar rol' })).toBeDisabled();
    await userEvent.selectOptions(campo('Rol'), 'Cajero');
    dobleToque(screen.getByRole('button', { name: 'Guardar rol' }));

    expect(await screen.findByText('Rol guardado.')).toBeInTheDocument();
    expect(envios).toEqual([
      {
        metodo: 'PUT',
        ruta: `/per-rosa/locales/${localPrincipal.id}`,
        cuerpo: { rolId: 'rol-cajero', activo: true },
      },
    ]);
    expect(campo('Rol')).toHaveDisplayValue('Cajero');
    expect(screen.getByRole('button', { name: 'Guardar rol' })).toBeDisabled();
  });

  it('En_pausa_cambiar_el_rol_no_la_quita_y_quitarla_si', async () => {
    const { envios } = await abrir(crearPersona({ locales: [{ ...enPrincipal, activo: false }] }));
    expect(screen.getByText('En pausa')).toBeInTheDocument();
    await userEvent.selectOptions(campo('Rol'), 'Cajero');
    await tocar('Guardar rol');
    await screen.findByText('Rol guardado.');
    await tocar('Quitar la pausa');

    expect(await screen.findByText('Ya puede entrar a este local.')).toBeInTheDocument();
    expect(envios.map((e) => e.cuerpo)).toEqual([
      { rolId: 'rol-cajero', activo: false },
      { rolId: 'rol-cajero', activo: true },
    ]);
    expect(screen.queryByText('En pausa')).not.toBeInTheDocument();
  });

  it('Un_rol_que_no_puedo_dar_se_ve_pero_no_se_elige', async () => {
    await abrir(
      crearPersona({ locales: [{ ...enPrincipal, rolId: 'rol-gerente', rol: 'Gerente' }] }),
    );

    expect(campo('Rol')).toHaveDisplayValue('Gerente');
    expect(screen.getByRole('option', { name: 'Gerente' })).toBeDisabled();
  });

  it('Quitar_del_local_pide_confirmacion', async () => {
    const { envios, router } = await abrir();
    await tocar('Quitar del local');
    expect(
      screen.getByRole('alertdialog', { name: '¿Quitar a Rosa Quispe de Local principal?' }),
    ).toBeInTheDocument();
    await tocar('Volver');
    expect(envios).toHaveLength(0);

    await tocar('Quitar del local');
    dobleToque(enElDialogo('Quitar del local'));
    // Ya no es de su personal: su ficha respondería 404.
    expect(await screen.findByRole('list', { name: 'Personal' })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/administracion/personal');
    expect(envios).toEqual([
      { metodo: 'DELETE', ruta: `/per-rosa/locales/${localPrincipal.id}`, cuerpo: null },
    ]);
  });

  it('Super_admin_quita_un_local_y_sigue_en_la_ficha', async () => {
    const { router } = await abrir(
      crearPersona({ locales: [enPrincipal, enMiraflores] }),
      undefined,
      entrarSuperAdmin,
    );
    expect(screen.queryByRole('group', { name: 'Agregar a otro local' })).not.toBeInTheDocument();
    const miraflores = screen.getByRole('group', { name: 'Miraflores' });
    await userEvent.click(within(miraflores).getByRole('button', { name: 'Quitar del local' }));
    await userEvent.click(enElDialogo('Quitar del local'));

    await waitFor(() =>
      expect(screen.queryByRole('group', { name: 'Miraflores' })).not.toBeInTheDocument(),
    );
    expect(screen.getByRole('group', { name: 'Local principal' })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/administracion/personal/per-rosa');
  });

  it('Super_admin_agrega_a_otro_local', async () => {
    const { envios } = await abrir(crearPersona(), undefined, entrarSuperAdmin);
    const otro = within(screen.getByRole('group', { name: 'Agregar a otro local' }));
    expect(otro.queryByRole('option', { name: 'Local principal' })).not.toBeInTheDocument();
    expect(otro.getByRole('button', { name: 'Agregar al local' })).toBeDisabled();
    await userEvent.selectOptions(otro.getByLabelText('Rol'), 'Cajero');
    await userEvent.click(otro.getByRole('button', { name: 'Agregar al local' }));

    expect(await screen.findByText('Ya puede entrar a Miraflores.')).toBeInTheDocument();
    expect(envios).toEqual([
      {
        metodo: 'PUT',
        ruta: `/per-rosa/locales/${localMiraflores.id}`,
        cuerpo: { rolId: 'rol-cajero', activo: true },
      },
    ]);
    expect(await screen.findByRole('group', { name: 'Miraflores' })).toBeInTheDocument();
  });

  it('El_administrador_no_puede_agregar_a_otro_local', async () => {
    // Aunque él trabaje en los dos: solo gestiona el de su sesión (RN-08).
    await abrir(crearPersona(), undefined, () =>
      iniciarSesion(
        crearAuth({
          permisos: permisosDeRol.administradorLocal,
          localesDisponibles: [localPrincipal, localMiraflores],
        }),
      ),
    );
    expect(screen.queryByRole('group', { name: 'Agregar a otro local' })).not.toBeInTheDocument();
  });

  it('Desactivar_pide_confirmacion', async () => {
    const { envios } = await abrir();
    await tocar('Desactivar');
    expect(
      screen.getByRole('alertdialog', { name: '¿Desactivar a Rosa Quispe?' }),
    ).toHaveTextContent('se cierran sus sesiones');
    await tocar('Volver');
    expect(envios).toHaveLength(0);

    await tocar('Desactivar');
    dobleToque(enElDialogo('Desactivar'));
    expect(await screen.findByText('Inactiva')).toBeInTheDocument();
    expect(envios).toEqual([
      { metodo: 'PUT', ruta: '/per-rosa', cuerpo: { nombre: 'Rosa Quispe', activo: false } },
    ]);

    await userEvent.click(await screen.findByRole('button', { name: 'Activar' }));
    expect(await screen.findByText('Ya puede volver a entrar.')).toBeInTheDocument();
    expect(envios[1]?.cuerpo).toEqual({ nombre: 'Rosa Quispe', activo: true });
  });

  it('Error_422_caja_abierta_muestra_el_motivo', async () => {
    const motivo = "Rosa Quispe tiene la caja abierta en 'Local principal'.";
    const { envios } = await abrir(crearPersona(), () => problema(422, { detail: motivo }));

    // Al desactivar y al quitar del local, en el diálogo; se puede reintentar.
    for (const accion of ['Desactivar', 'Quitar del local']) {
      await tocar(accion);
      await userEvent.click(enElDialogo(accion));
      expect(await within(screen.getByRole('alertdialog')).findByText(motivo)).toBeInTheDocument();
      const antes = envios.length;
      await userEvent.click(enElDialogo(accion));
      await waitFor(() => expect(envios).toHaveLength(antes + 1));
      await waitFor(() => expect(enElDialogo('Volver')).toBeEnabled());
      await userEvent.click(enElDialogo('Volver'));
    }
    // Al cambiar a un rol sin caja, junto al rol.
    await userEvent.selectOptions(campo('Rol'), 'Cajero');
    await tocar('Guardar rol');
    expect(await screen.findByRole('alert')).toHaveTextContent(motivo);
    const antes = envios.length;
    await tocar('Guardar rol');
    await waitFor(() => expect(envios).toHaveLength(antes + 1));
  });

  it('Restablecer_la_contrasena', async () => {
    const { envios } = await abrir();
    await tocar('Restablecer contraseña');
    expect(screen.getByRole('alertdialog')).toHaveTextContent('se cierran sus sesiones');
    await escribir('Contraseña temporal', '1234567');
    await userEvent.click(enElDialogo('Restablecer contraseña'));
    expect(await screen.findByText('Al menos 8 caracteres.')).toBeInTheDocument();
    expect(envios).toHaveLength(0);

    await escribir('Contraseña temporal', 'temporal 2');
    dobleToque(enElDialogo('Restablecer contraseña'));
    expect(await screen.findByText(/Contraseña restablecida/)).toBeInTheDocument();
    expect(envios).toEqual([
      { metodo: 'POST', ruta: '/per-rosa/password', cuerpo: { nueva: 'temporal 2' } },
    ]);
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
  });

  it('Error_403_trabaja_en_otro_local', async () => {
    const motivo = 'Esta persona también trabaja en otros locales: solo un super admin puede…';
    const { envios } = await abrir(crearPersona({ activo: false }), () =>
      problema(403, { detail: motivo }),
    );
    await tocar('Restablecer contraseña');
    await escribir('Contraseña temporal', 'temporal 2');
    await userEvent.click(enElDialogo('Restablecer contraseña'));
    expect(await screen.findByText(motivo)).toBeInTheDocument();
    await userEvent.click(enElDialogo('Restablecer contraseña')); // se puede reintentar
    await waitFor(() => expect(envios).toHaveLength(2));
    await waitFor(() => expect(enElDialogo('Volver')).toBeEnabled());
    await tocar('Volver');

    await tocar('Activar'); // sin diálogo: el motivo se lee en la ficha
    expect(await screen.findByRole('alert')).toHaveTextContent(motivo);
  });

  it('Error_404', async () => {
    entrarAdministrador();
    enElServidor(crearPersona());
    servidor.use(http.get(`${urlUsuarios}/per-otra`, () => problema(404)));
    renderizarApp('/administracion/personal/per-otra');

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Esta persona no existe o no trabaja en tu local.',
    );
    expect(screen.getByRole('link', { name: 'Ver el personal' })).toBeInTheDocument();
  });

  it('Error_muestra_reintentar', async () => {
    entrarAdministrador();
    servidor.use(http.get(`${urlUsuarios}/per-rosa`, () => HttpResponse.error()));
    renderizarApp('/administracion/personal/per-rosa');
    const aviso = await screen.findByRole('alert');
    enElServidor(crearPersona());
    await userEvent.click(within(aviso).getByRole('button', { name: 'Reintentar' }));

    expect(await screen.findByRole('heading', { name: 'Rosa Quispe' })).toBeInTheDocument();
  });

  it('La_propia_ficha_es_de_solo_lectura', async () => {
    entrarAdministrador();
    const yo = crearPersona({ id: '0193c0de-0000-7000-8000-0000000000aa', nombre: 'Ana Torres' });
    enElServidor(yo);
    renderizarApp(`/administracion/personal/${yo.id}`);

    expect(await screen.findByText(/Es tu propia ficha/)).toBeInTheDocument();
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Desactivar|Quitar|Guardar/ })).toBeNull();
    expect(screen.getByRole('link', { name: 'Cambiar mi contraseña' })).toHaveAttribute(
      'href',
      '/mi-cuenta',
    );
  });

  it('Otro_super_admin_no_tiene_roles', async () => {
    await abrir(crearPersona({ esSuperAdmin: true, locales: [] }), undefined, entrarSuperAdmin);

    expect(screen.getByText(/entra a todos los locales/)).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Rol en el local' })).not.toBeInTheDocument();
  });
});
