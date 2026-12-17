import { Link } from 'react-router';
import { useSesion } from '@/features/auth';
import { useSeccionesVisibles } from './secciones';

/** Inicio: saludo y accesos directos a las secciones que la persona puede usar (botones grandes para tablet). */
export function InicioPagina() {
  const sesion = useSesion();
  const secciones = useSeccionesVisibles().filter((s) => s.ruta !== '/');
  if (!sesion?.local) return null; // fuera del guard no se muestra nada

  return (
    <main className="mx-auto max-w-5xl space-y-6 p-6">
      <div className="space-y-1">
        <h1 className="text-2xl font-semibold">Hola, {sesion.usuario.nombre}</h1>
        <p className="text-muted-foreground">
          {sesion.local.nombre}
          {sesion.local.rol ? ` · ${sesion.local.rol}` : ''}
        </p>
      </div>
      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
        {secciones.map((s) => (
          <li key={s.ruta}>
            <Link
              to={s.ruta}
              className="flex h-24 flex-col items-center justify-center gap-2 rounded-lg border bg-card text-sm font-medium transition-colors hover:bg-accent hover:text-accent-foreground"
            >
              <s.icono className="size-6 text-primary" aria-hidden />
              {s.etiqueta}
            </Link>
          </li>
        ))}
      </ul>
    </main>
  );
}
