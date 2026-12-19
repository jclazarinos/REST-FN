import { describe, expect, it, vi } from 'vitest';
import { ErrorApi, type ProblemDetails } from '@/api/error-api';
import { esErrorTransitorio, mensajeDeError, mostrarEnFormulario } from './errores';

const error = (status: number, problema?: ProblemDetails) =>
  new ErrorApi(status, problema && { status, ...problema });

type Formulario = { email: string; password: string; items: { cantidad: number }[] };
const CAMPOS = ['email', 'password', 'items.0.cantidad'] as const;

describe('RF-04 mensajeDeError', () => {
  it('Error_422_muestra_el_mensaje', () => {
    const regla = 'No se puede anular un pedido con platos ya servidos.';
    expect(mensajeDeError(error(422, { title: 'Regla de negocio', detail: regla }))).toBe(regla);
  });

  it('Error_409_muestra_el_motivo_del_backend', () => {
    const motivo =
      'Otra persona modificó este pedido al mismo tiempo. Vuelve a cargarlo e intenta de nuevo.';
    expect(mensajeDeError(error(409, { detail: motivo }))).toBe(motivo);
  });

  it('Error_401_no_se_muestra', () => {
    expect(mensajeDeError(error(401, { detail: 'No autorizado' }))).toBeNull();
  });

  it('Una_pantalla_reemplaza_solo_sus_casos_propios', () => {
    const opciones = { porCodigo: { 401: 'Correo o contraseña incorrectos.', 404: null } };
    expect(mensajeDeError(error(401), opciones)).toBe('Correo o contraseña incorrectos.');
    expect(mensajeDeError(error(404, { detail: 'No existe.' }), opciones)).toBeNull();
    expect(mensajeDeError(error(422, { detail: 'La regla.' }), opciones)).toBe('La regla.');
  });

  it('Sin_conexion_avisa', () => {
    expect(mensajeDeError(new ErrorApi(0, undefined, 'No hay conexión con el servidor.'))).toBe(
      'No hay conexión con el servidor. Revisa tu red e inténtalo de nuevo.',
    );
  });

  it('Error_403_sin_detail_dice_sin_permiso', () => {
    expect(mensajeDeError(error(403))).toBe('No tienes permiso para esta acción.');
    expect(mensajeDeError(error(403, { detail: 'No tienes acceso a ese local.' }))).toBe(
      'No tienes acceso a ese local.',
    );
  });

  it('El_title_en_ingles_nunca_se_muestra', () => {
    // Así responden los 403/404 automáticos de ASP.NET y los 400 de validación: solo title, en inglés.
    expect(mensajeDeError(error(403, { title: 'Forbidden' }))).toBe(
      'No tienes permiso para esta acción.',
    );
    expect(mensajeDeError(error(404, { title: 'Not Found' }))).toMatch(/^No se encontró/);
    expect(mensajeDeError(error(500, { title: 'Internal Server Error' }))).toBe(
      'Ocurrió un error inesperado. Inténtalo de nuevo.',
    );
  });

  it('Error_503_sugiere_seguir_a_mano', () => {
    expect(mensajeDeError(error(503))).toMatch(/servicio externo no responde/);
  });

  it('Un_fallo_propio_se_registra_y_muestra_el_generico', () => {
    const consola = vi.spyOn(console, 'error').mockImplementation(() => {});
    const fallo = new TypeError('x is undefined');
    expect(mensajeDeError(fallo, { generico: 'No se pudo guardar.' })).toBe('No se pudo guardar.');
    expect(consola).toHaveBeenCalledWith(fallo);
    consola.mockRestore();
  });

  it('Solo_sin_red_o_con_5xx_vale_la_pena_reintentar', () => {
    expect(esErrorTransitorio(error(0))).toBe(true);
    expect(esErrorTransitorio(error(503))).toBe(true);
    expect(esErrorTransitorio(error(404))).toBe(false);
    expect(esErrorTransitorio(error(403))).toBe(false);
    expect(esErrorTransitorio(new Error('fallo propio'))).toBe(false);
  });
});

describe('RF-04 mostrarEnFormulario', () => {
  it('Error_400_marca_los_campos', () => {
    const setError = vi.fn();
    const validacion = error(400, {
      title: 'One or more validation errors occurred.',
      errors: {
        Email: ['El correo no es válido.'],
        '$.password': ['La contraseña es obligatoria.'],
        'Items[0].Cantidad': ['La cantidad debe ser mayor que 0.'],
      },
    });

    mostrarEnFormulario<Formulario>(validacion, setError, CAMPOS);

    expect(setError).toHaveBeenCalledWith('email', { message: 'El correo no es válido.' });
    expect(setError).toHaveBeenCalledWith('password', { message: 'La contraseña es obligatoria.' });
    expect(setError).toHaveBeenCalledWith('items.0.cantidad', {
      message: 'La cantidad debe ser mayor que 0.',
    });
    expect(setError).not.toHaveBeenCalledWith('root', expect.anything());
  });

  it('Un_error_400_que_no_es_de_un_campo_va_al_error_general', () => {
    const setError = vi.fn();
    const validacion = error(400, {
      errors: { Email: ['El correo no es válido.'], request: ['Falta el cuerpo de la petición.'] },
    });

    mostrarEnFormulario<Formulario>(validacion, setError, CAMPOS);

    expect(setError).toHaveBeenCalledWith('email', { message: 'El correo no es válido.' });
    expect(setError).toHaveBeenCalledWith('root', { message: 'Falta el cuerpo de la petición.' });
  });

  it('Un_error_400_sin_errores_por_campo_pide_revisar_los_datos', () => {
    const setError = vi.fn();
    mostrarEnFormulario<Formulario>(error(400, { title: 'Bad Request' }), setError, CAMPOS);
    expect(setError).toHaveBeenCalledExactlyOnceWith('root', {
      message: 'Revisa los datos ingresados.',
    });
  });

  it('Los_demas_errores_van_al_error_general', () => {
    const setError = vi.fn();
    mostrarEnFormulario<Formulario>(
      error(409, { detail: "Ya existe una categoría llamada 'Bebidas'." }),
      setError,
      CAMPOS,
    );
    expect(setError).toHaveBeenCalledExactlyOnceWith('root', {
      message: "Ya existe una categoría llamada 'Bebidas'.",
    });
  });

  it('Un_401_no_marca_nada', () => {
    const setError = vi.fn();
    mostrarEnFormulario<Formulario>(error(401), setError, CAMPOS);
    expect(setError).not.toHaveBeenCalled();
  });
});
