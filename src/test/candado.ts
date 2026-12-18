/**
 * Simuladores de navigator.locks (Web Locks) para los tests de RF-02 y PA-02: jsdom no lo trae.
 * setup.ts lo borra después de cada test.
 */

/** `mientrasEspera` corre como si otra pestaña tuviera el candado antes que esta. */
export function candadoDeOtraPestana(mientrasEspera: () => Promise<void>) {
  Object.defineProperty(navigator, 'locks', {
    configurable: true,
    value: {
      request: async (_nombre: string, tarea: () => Promise<unknown>) => {
        await mientrasEspera();
        return tarea();
      },
    },
  });
}

/** navigator.locks exclusivo como el del navegador: una tarea a la vez; pedirlo anidado se bloquearía. */
export function candadoExclusivo() {
  let cola: Promise<unknown> = Promise.resolve();
  Object.defineProperty(navigator, 'locks', {
    configurable: true,
    value: {
      request: (_nombre: string, tarea: () => Promise<unknown>) => {
        const turno = cola.then(tarea);
        cola = turno.catch(() => undefined);
        return turno;
      },
    },
  });
}
