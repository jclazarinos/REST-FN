import { describe, expect, it } from 'vitest';
import { crearAuth } from '@/test/datos';
import {
  accessToken,
  CLAVE_REFRESH,
  cerrarSesion,
  iniciarSesion,
  refreshToken,
  sesionActual,
} from './sesion';

/** Todo lo que el navegador guarda de forma legible por scripts (lo que un XSS podría leer). */
function almacenadoEnElNavegador(): string {
  const valores: string[] = [];
  for (const almacen of [localStorage, sessionStorage]) {
    for (let i = 0; i < almacen.length; i++) {
      const clave = almacen.key(i)!;
      valores.push(`${clave}=${almacen.getItem(clave)}`);
    }
  }
  return valores.join('\n') + document.cookie;
}

describe('RF-01 Dónde vive la sesión', () => {
  it('El_access_token_no_se_guarda_en_el_navegador', () => {
    iniciarSesion(crearAuth({ accessToken: 'ACCESS-SECRETO' }));

    expect(accessToken()).toBe('ACCESS-SECRETO'); // está en memoria…
    expect(almacenadoEnElNavegador()).not.toContain('ACCESS-SECRETO'); // …y en ningún almacén
  });

  it('El_refresh_token_es_lo_unico_persistido', () => {
    iniciarSesion(crearAuth({ refreshToken: 'REFRESH-1' }));

    expect(localStorage.length).toBe(1);
    expect(localStorage.getItem(CLAVE_REFRESH)).toBe('REFRESH-1');
    expect(sessionStorage.length).toBe(0);
    expect(refreshToken()).toBe('REFRESH-1');
    expect(sesionActual()).not.toHaveProperty('refreshToken');
  });

  it('Cerrar_sesion_borra_memoria_y_almacen', () => {
    iniciarSesion(crearAuth());

    cerrarSesion();

    expect(sesionActual()).toBeNull();
    expect(accessToken()).toBeNull();
    expect(refreshToken()).toBeNull();
  });
});
