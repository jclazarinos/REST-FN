import { useId } from 'react';

interface Props {
  locales: { id: string; nombre: string }[];
  elegidos: string[];
  onCambiar: (elegidos: string[]) => void;
  /** Al fallar la validación, el foco va al primer local. */
  refPrimero: (elemento: HTMLInputElement | null) => void;
  error: string | undefined;
}

/** En qué locales vale la promoción (al menos uno, RN-103). */
export function EleccionDeLocales({ locales, elegidos, onCambiar, refPrimero, error }: Props) {
  const id = useId();
  // Siempre en el orden de la lista: marcar y desmarcar deja el formulario como estaba.
  const alternar = (localId: string) =>
    onCambiar(
      locales
        .map((l) => l.id)
        .filter((l) => (l === localId ? !elegidos.includes(l) : elegidos.includes(l))),
    );
  return (
    <fieldset aria-describedby={error ? `${id}-error` : undefined} className="space-y-2">
      <legend className="text-sm font-medium">Locales donde vale</legend>
      <div className="divide-y border-y">
        {locales.map((l, i) => (
          <label
            key={l.id}
            className="flex min-h-12 cursor-pointer items-center gap-3 py-2 text-sm"
          >
            <input
              ref={i === 0 ? refPrimero : undefined}
              type="checkbox"
              className="size-5 shrink-0 accent-primary"
              checked={elegidos.includes(l.id)}
              onChange={() => alternar(l.id)}
            />
            <span className="min-w-0 break-words">{l.nombre}</span>
          </label>
        ))}
      </div>
      {error && (
        <p id={`${id}-error`} className="text-sm text-destructive">
          {error}
        </p>
      )}
    </fieldset>
  );
}
