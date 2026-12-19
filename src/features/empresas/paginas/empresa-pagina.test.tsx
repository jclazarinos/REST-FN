import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import type { EmpresaDto } from '@/api/generado/modelos';
import { config } from '@/compartido/config';
import { iniciarSesion } from '@/features/auth';
import { crearAuth, permisosDeRol } from '@/test/datos';
import { renderizarApp } from '@/test/renderizar';
import { servidor } from '@/test/servidor';

const url = `${config.apiUrl}/api/empresa`;

function duenio() {
  iniciarSesion(
    crearAuth({ permisos: ['locales.gestionar', 'usuarios.gestionar', 'roles.gestionar'] }),
  );
}

function problema(status: number, cuerpo: Record<string, unknown> = {}) {
  return HttpResponse.json(
    { status, title: 'Title en inglés', ...cuerpo },
    { status, headers: { 'Content-Type': 'application/problem+json' } },
  );
}

function empresa(cambios: Partial<EmpresaDto> = {}): EmpresaDto {
  return {
    id: 'empresa-1',
    ruc: '20131312955',
    razonSocial: 'Restaurantes del Sur SAC',
    nombreComercial: 'El Fogón',
    domicilioFiscal: 'Av. Arequipa 100, Lima',
    creadoEn: '2026-12-19T15:00:00Z',
    actualizadoEn: null,
    ...cambios,
  };
}

/** GET responde, en orden, lo dado (null = 404 sin configurar); cuenta las lecturas. PUT guarda los cuerpos. */
function enElServidor(
  lecturas: (EmpresaDto | null | Response)[],
  respuestaPut?: EmpresaDto | Response,
) {
  const estado = { lecturas: 0, cuerpos: [] as unknown[] };
  servidor.use(
    http.get(url, () => {
      const r = lecturas[Math.min(estado.lecturas++, lecturas.length - 1)];
      if (r === null)
        return problema(404, { detail: 'Empresa con id \u0027única\u0027 no existe.' });
      return r instanceof Response ? r : HttpResponse.json(r);
    }),
    http.put(url, async ({ request }) => {
      estado.cuerpos.push(await request.json());
      const r = respuestaPut ?? empresa();
      return r instanceof Response ? r : HttpResponse.json(r);
    }),
  );
  return estado;
}

const campo = (etiqueta: string) => screen.getByLabelText(etiqueta);
const guardar = () => screen.getByRole('button', { name: 'Guardar' });

describe('PA-12 Datos de la empresa emisora', () => {
  it('Sin_empresa_muestra_el_aviso_y_la_crea', async () => {
    duenio();
    const s = enElServidor([null], empresa());
    renderizarApp('/administracion/empresa');

    expect(await screen.findByRole('status')).toHaveTextContent('Aún no configuraste la empresa');
    await userEvent.type(campo('RUC'), '20131312955');
    await userEvent.type(campo('Razón social'), '  Restaurantes del Sur SAC ');
    await userEvent.type(campo('Domicilio fiscal'), 'Av. Arequipa 100, Lima');
    await userEvent.click(guardar());

    expect(await screen.findByText('Datos de la empresa guardados.')).toBeInTheDocument();
    expect(s.cuerpos).toEqual([
      {
        ruc: '20131312955',
        razonSocial: 'Restaurantes del Sur SAC',
        nombreComercial: null,
        domicilioFiscal: 'Av. Arequipa 100, Lima',
      },
    ]);
    expect(screen.queryByText(/Aún no configuraste la empresa/)).not.toBeInTheDocument();
    expect(screen.getByText(/Última actualización: 19\/12\/2026 10:00/)).toBeInTheDocument();
  });

  it('Con_empresa_carga_los_datos_y_los_actualiza', async () => {
    duenio();
    const s = enElServidor(
      [empresa()],
      empresa({ razonSocial: 'Fogón Peruano SAC', actualizadoEn: '2026-12-19T17:30:00Z' }),
    );
    renderizarApp('/administracion/empresa');

    expect(await screen.findByDisplayValue('Restaurantes del Sur SAC')).toBeInTheDocument();
    expect(campo('RUC')).toHaveValue('20131312955');
    expect(campo('Nombre comercial (opcional)')).toHaveValue('El Fogón');
    expect(guardar()).toBeDisabled(); // sin cambios no hay nada que guardar

    await userEvent.clear(campo('Razón social'));
    await userEvent.type(campo('Razón social'), 'Fogón Peruano SAC');
    await userEvent.click(guardar());

    expect(await screen.findByText(/Última actualización: 19\/12\/2026 12:30/)).toBeInTheDocument();
    expect(s.cuerpos).toEqual([
      {
        ruc: '20131312955',
        razonSocial: 'Fogón Peruano SAC',
        nombreComercial: 'El Fogón',
        domicilioFiscal: 'Av. Arequipa 100, Lima',
      },
    ]);
    expect(guardar()).toBeDisabled();
  });

  it('RUC_con_verificador_incorrecto_no_se_envia', async () => {
    duenio();
    const s = enElServidor([null]);
    renderizarApp('/administracion/empresa');

    await userEvent.type(await screen.findByLabelText('RUC'), '20131312954');
    await userEvent.type(campo('Razón social'), 'Restaurantes del Sur SAC');
    await userEvent.type(campo('Domicilio fiscal'), 'Av. Arequipa 100, Lima');
    await userEvent.click(guardar());

    expect(
      await screen.findByText('El RUC no es válido: revisa el dígito verificador.'),
    ).toBeInTheDocument();
    expect(campo('RUC')).toHaveAttribute('aria-invalid', 'true');
    expect(s.cuerpos).toHaveLength(0);
  });

  it('Campos_obligatorios_no_se_envian_vacios', async () => {
    duenio();
    const s = enElServidor([null]);
    renderizarApp('/administracion/empresa');

    await userEvent.click(await screen.findByRole('button', { name: 'Guardar' }));

    expect(await screen.findByText('El RUC tiene 11 dígitos.')).toBeInTheDocument();
    expect(screen.getByText('Escribe la razón social.')).toBeInTheDocument();
    expect(screen.getByText('Escribe el domicilio fiscal completo.')).toBeInTheDocument();
    expect(s.cuerpos).toHaveLength(0);
  });

  it('Error_400_del_backend_marca_el_campo', async () => {
    duenio();
    enElServidor(
      [empresa()],
      problema(400, {
        errors: { RazonSocial: ['La razón social tiene caracteres no permitidos.'] },
      }),
    );
    renderizarApp('/administracion/empresa');

    await userEvent.type(await screen.findByLabelText('Razón social'), ' 2');
    await userEvent.click(guardar());

    expect(
      await screen.findByText('La razón social tiene caracteres no permitidos.'),
    ).toBeInTheDocument();
    expect(campo('Razón social')).toHaveAttribute('aria-invalid', 'true');
  });

  it('Error_409_recarga_y_avisa', async () => {
    duenio();
    const s = enElServidor(
      [null, empresa({ razonSocial: 'Creada por otro dueño SAC' })],
      problema(409, { detail: 'El registro ya existe.' }),
    );
    renderizarApp('/administracion/empresa');

    await userEvent.type(await screen.findByLabelText('RUC'), '20131312955');
    await userEvent.type(campo('Razón social'), 'Restaurantes del Sur SAC');
    await userEvent.type(campo('Domicilio fiscal'), 'Av. Arequipa 100, Lima');
    await userEvent.click(guardar());

    expect(await screen.findByDisplayValue('Creada por otro dueño SAC')).toBeInTheDocument();
    expect(s.lecturas).toBe(2);
  });

  it('Sin_locales_gestionar_no_entra', async () => {
    iniciarSesion(crearAuth({ permisos: permisosDeRol.administradorLocal }));
    renderizarApp('/administracion/empresa');

    expect(
      await screen.findByRole('heading', { name: 'No tienes permiso para ver esta sección' }),
    ).toBeInTheDocument();
  });

  it('Error_al_cargar_muestra_reintentar', async () => {
    duenio();
    enElServidor([HttpResponse.error(), empresa()]);
    renderizarApp('/administracion/empresa');

    const aviso = await screen.findByRole('alert');
    expect(aviso).toHaveTextContent('No hay conexión con el servidor');
    await userEvent.click(within(aviso).getByRole('button', { name: 'Reintentar' }));

    expect(await screen.findByDisplayValue('Restaurantes del Sur SAC')).toBeInTheDocument();
  });
});

describe('Administración', () => {
  it('Muestra_el_acceso_a_la_empresa_con_locales_gestionar', async () => {
    duenio();
    enElServidor([empresa()]);
    const router = renderizarApp('/administracion');

    await userEvent.click(await screen.findByRole('link', { name: /Empresa emisora/ }));

    await waitFor(() => expect(router.state.location.pathname).toBe('/administracion/empresa'));
  });

  it('Sin_locales_gestionar_no_muestra_el_acceso', async () => {
    iniciarSesion(crearAuth({ permisos: ['usuarios.gestionar'] }));
    renderizarApp('/administracion');

    expect(await screen.findByRole('heading', { name: 'Administración' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /Empresa emisora/ })).not.toBeInTheDocument();
  });
});
