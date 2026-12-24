/** El error general de un formulario (`errors.root`): lo que el backend rechazó y no es de un campo. */
export function ErrorDeFormulario({ mensaje }: { mensaje: string | undefined }) {
  if (!mensaje) return null;
  return (
    <p
      role="alert"
      className="rounded-md border border-destructive bg-card px-3 py-2 text-sm text-destructive"
    >
      {mensaje}
    </p>
  );
}
