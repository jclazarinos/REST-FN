import { Toaster as Sonner, type ToasterProps } from 'sonner';

/**
 * Toasts de sonner con la paleta oficial, solo por tokens (/diseno-ui). Sin `richColors`: su error es un tinte rojo
 * claro, que se confunde con el ciruela claro; el peligro va con borde (`border-destructive` sobre `bg-card`).
 * El color no es la única señal: sonner pone su icono de error o de éxito.
 */
export function Toaster(props: ToasterProps) {
  return (
    <Sonner
      position="top-right"
      expand // de pie y con prisa: cada aviso se lee completo, sin pasar el cursor para desplegar la pila
      toastOptions={{
        unstyled: true,
        classNames: {
          toast:
            'flex w-full items-start gap-3 rounded-lg border bg-card p-4 text-sm text-card-foreground',
          error: 'border-destructive text-destructive',
          success: 'border-exito [&_[data-icon]]:text-exito',
          icon: 'mt-0.5 shrink-0',
          title: 'font-medium',
          description: 'text-muted-foreground',
        },
      }}
      {...props}
    />
  );
}
