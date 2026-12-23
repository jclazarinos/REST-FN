import { useGetApiCocinaPlatos } from '@/api/generado/endpoints/cocina/cocina';
import { alDia } from '@/compartido/al-dia';

/**
 * RF-15 · Cocina al día: más seguido que Salón (15 s el plano, 10 s el pedido), porque un plato nuevo que tarda en verse
 * es tiempo perdido. La respuesta es pequeña: solo los platos vivos de un local.
 */
export const INTERVALO_COCINA = 5_000;

/**
 * staleTime 0: la app da los datos por frescos 30 s (query-client.ts) y, mientras lo son, ni volver a la pestaña ni
 * cambiar de vista los pide de nuevo. En Cocina se piden siempre en el acto.
 */
const query = { ...alDia(INTERVALO_COCINA), staleTime: 0 };

/** CU-23: la cola (Pendiente y EnPreparacion). Cada vista usa su hook: solo se consulta la que está montada. */
export const useCola = () => useGetApiCocinaPlatos(undefined, { query });

/** CU-23 con Estado=Listo: el pase, lo que falta llevar. */
export const usePase = () => useGetApiCocinaPlatos({ Estado: 'Listo' }, { query });
