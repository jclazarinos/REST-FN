/**
 * RF-08 · Datos al día sin tiempo real: TanStack Query vuelve a pedir cada `intervalo` ms, solo con la pestaña visible,
 * y en el acto al volver a ella. Cada módulo elige su intervalo (salón 15 s, pedido 10 s, caja 15–30 s).
 */
export function alDia(intervalo: number) {
  return {
    refetchInterval: intervalo,
    refetchIntervalInBackground: false, // pestaña oculta = nadie mira: no se gasta red ni batería
    refetchOnWindowFocus: true,
  } as const;
}
