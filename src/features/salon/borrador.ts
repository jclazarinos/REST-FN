import { useCallback, useMemo, useRef, useState } from 'react';
import type { DetallePedidoRequest, ItemCartaDto } from '@/api/generado/modelos';

/** Un plato elegido y aún no enviado a cocina. */
export interface PlatoPorEnviar {
  clave: string;
  productoId: string;
  nombre: string;
  precio: number;
  cantidad: number;
  nota: string;
}

/** Límites del backend (CrearPedidoRequest / AgregarDetallesRequest). */
export const CANTIDAD_MAXIMA = 99;
export const NOTA_MAXIMA = 200;

/**
 * RF-07 · Borrador de la comanda. Los platos elegidos viven SOLO en la memoria de esta pantalla (RF-01: no se persiste
 * nada más que el refresh token). Una mesa libre no se ocupa hasta el primer "Enviar a cocina", que crea el pedido con
 * estos platos en una sola llamada: un toque equivocado no deja un pedido vacío ocupando la mesa. Un error al enviar
 * nunca vacía el borrador: solo `vaciar()`, al enviar con éxito.
 *
 * `hayPorEnviar()` lee una referencia, no el estado: el aviso de salida (useBlocker) la consulta en el momento de
 * navegar, así no bloquea la navegación que sigue a un envío exitoso (vaciado en el mismo evento).
 */
export function useBorrador() {
  const [platos, setPlatos] = useState<PlatoPorEnviar[]>([]);
  const actuales = useRef<PlatoPorEnviar[]>([]);
  const secuencia = useRef(0);

  const cambiar = useCallback((f: (antes: PlatoPorEnviar[]) => PlatoPorEnviar[]) => {
    actuales.current = f(actuales.current);
    setPlatos(actuales.current);
  }, []);

  /** Suma uno: a la línea del mismo producto sin nota, o una línea nueva. */
  const agregar = useCallback(
    (producto: ItemCartaDto) =>
      cambiar((antes) => {
        const igual = antes.find((p) => p.productoId === producto.productoId && !p.nota);
        if (igual) {
          return antes.map((p) =>
            p === igual ? { ...p, cantidad: Math.min(p.cantidad + 1, CANTIDAD_MAXIMA) } : p,
          );
        }
        const clave = `p${++secuencia.current}`;
        const { productoId, nombre, precio } = producto;
        return [...antes, { clave, productoId, nombre, precio, cantidad: 1, nota: '' }];
      }),
    [cambiar],
  );

  /** Cantidad entre 1 y 99; para quitar la línea se usa `quitar`. */
  const cambiarCantidad = useCallback(
    (clave: string, cantidad: number) =>
      cambiar((antes) =>
        antes.map((p) =>
          p.clave === clave
            ? { ...p, cantidad: Math.max(1, Math.min(cantidad, CANTIDAD_MAXIMA)) }
            : p,
        ),
      ),
    [cambiar],
  );

  const cambiarNota = useCallback(
    (clave: string, nota: string) =>
      cambiar((antes) =>
        antes.map((p) => (p.clave === clave ? { ...p, nota: nota.slice(0, NOTA_MAXIMA) } : p)),
      ),
    [cambiar],
  );

  const quitar = useCallback(
    (clave: string) => cambiar((antes) => antes.filter((p) => p.clave !== clave)),
    [cambiar],
  );

  const vaciar = useCallback(() => cambiar(() => []), [cambiar]);
  const hayPorEnviar = useCallback(() => actuales.current.length > 0, []);

  const resumen = useMemo(
    () => ({
      cantidad: platos.reduce((s, p) => s + p.cantidad, 0),
      estimado: platos.reduce((s, p) => s + p.cantidad * p.precio, 0),
    }),
    [platos],
  );

  return {
    platos,
    ...resumen,
    agregar,
    cambiarCantidad,
    cambiarNota,
    quitar,
    vaciar,
    hayPorEnviar,
  };
}

export type Borrador = ReturnType<typeof useBorrador>;

/** El cuerpo que esperan POST /api/pedidos y POST /api/pedidos/{id}/detalles. */
export function aDetalles(platos: PlatoPorEnviar[]): DetallePedidoRequest[] {
  return platos.map((p) => ({
    productoId: p.productoId,
    cantidad: p.cantidad,
    nota: p.nota.trim() || null,
  }));
}
