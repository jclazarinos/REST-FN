import { zodResolver } from '@hookform/resolvers/zod';
import { Clock, UtensilsCrossed } from 'lucide-react';
import { useForm, type UseFormSetError } from 'react-hook-form';
import { Navigate, useLocation } from 'react-router';
import { z } from 'zod';
import { ErrorApi } from '@/api/error-api';
import { usePostApiAuthLogin } from '@/api/generado/endpoints/auth/auth';
import type { EstadoLogin } from '../ruta-protegida';
import { iniciarSesion, refreshToken, useSesion } from '../sesion';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

const esquema = z.object({
  email: z
    .string()
    .trim()
    .min(1, 'Escribe tu correo.')
    .pipe(z.email('El correo no tiene un formato válido.')),
  password: z.string().min(1, 'Escribe tu contraseña.'),
});

type Credenciales = z.infer<typeof esquema>;

/** PA-01 · Ruta /login. POST /api/auth/login (CU-01). */
export function LoginPagina() {
  const sesion = useSesion();
  const estado = useLocation().state as EstadoLogin | null;
  const desde = estado?.desde ?? '/';
  const form = useForm<Credenciales>({
    resolver: zodResolver(esquema),
    defaultValues: { email: '', password: '' },
  });
  const login = usePostApiAuthLogin({ mutation: { onSuccess: (auth) => iniciarSesion(auth) } });

  // Un solo camino de salida: al guardarse la sesión (o si ya había una), se redirige desde aquí.
  // Con un local vuelve a donde iba (o al inicio); con varios → elegir local (PA-02).
  if (sesion) {
    return <Navigate to={sesion.local ? desde : '/elegir-local'} replace />;
  }
  // Recargó /login con una sesión guardada: que la recupere el guard de la ruta (si falla, el token se borra y vuelve aquí).
  if (refreshToken()) {
    return <Navigate to={desde} replace />;
  }

  const enviar = form.handleSubmit((credenciales) =>
    login.mutate({ data: credenciales }, { onError: (e) => mostrarError(e, form.setError) }),
  );
  const { errors } = form.formState;

  return (
    <main className="flex min-h-dvh items-center justify-center p-6">
      <section className="w-full max-w-sm space-y-6 rounded-xl border bg-card p-8">
        <header className="space-y-2 text-center">
          <UtensilsCrossed className="mx-auto size-10 text-primary" aria-hidden />
          <h1 className="text-2xl font-semibold">RestSistem</h1>
          <p className="text-sm text-muted-foreground">Ingresa con tu cuenta del personal.</p>
        </header>

        {estado?.vencida && (
          <p
            role="status"
            className="flex items-center gap-2 rounded-md border bg-muted px-3 py-2 text-sm"
          >
            <Clock className="size-4 shrink-0 text-muted-foreground" aria-hidden />
            Tu sesión venció. Vuelve a ingresar.
          </p>
        )}

        <form onSubmit={enviar} noValidate className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="email">Correo</Label>
            <Input
              id="email"
              type="email"
              autoComplete="username"
              autoFocus
              aria-invalid={!!errors.email}
              aria-describedby={errors.email ? 'email-error' : undefined}
              {...form.register('email')}
            />
            {errors.email && (
              <p id="email-error" className="text-sm text-destructive">
                {errors.email.message}
              </p>
            )}
          </div>

          <div className="space-y-2">
            <Label htmlFor="password">Contraseña</Label>
            <Input
              id="password"
              type="password"
              autoComplete="current-password"
              aria-invalid={!!errors.password}
              aria-describedby={errors.password ? 'password-error' : undefined}
              {...form.register('password')}
            />
            {errors.password && (
              <p id="password-error" className="text-sm text-destructive">
                {errors.password.message}
              </p>
            )}
          </div>

          {errors.root && (
            <p
              role="alert"
              className="rounded-md border border-destructive bg-card px-3 py-2 text-sm text-destructive"
            >
              {errors.root.message}
            </p>
          )}

          <Button type="submit" className="w-full" disabled={login.isPending}>
            {login.isPending ? 'Ingresando…' : 'Ingresar'}
          </Button>
        </form>
      </section>
    </main>
  );
}

/**
 * Errores propios del login. RF-04 traerá el traductor general; aquí hay dos reglas específicas:
 * el 401 no dice qué dato falló (login ciego) y el 403 trae el motivo del backend (sin locales activos).
 */
function mostrarError(error: unknown, setError: UseFormSetError<Credenciales>) {
  if (!(error instanceof ErrorApi)) {
    console.error(error); // un fallo propio (no del backend): se registra y se muestra el genérico
    setError('root', { message: 'No se pudo iniciar sesión. Inténtalo de nuevo.' });
    return;
  }

  if (error.status === 400 && error.problema?.errors) {
    for (const [clave, mensajes] of Object.entries(error.problema.errors)) {
      const campo = clave.replace(/^\$\./, '').toLowerCase();
      if (campo === 'email' || campo === 'password') {
        setError(campo, { message: mensajes[0] });
      }
    }
    return;
  }

  const mensaje =
    error.status === 401
      ? 'Correo o contraseña incorrectos.'
      : error.status === 0
        ? 'No hay conexión con el servidor. Revisa tu red e inténtalo de nuevo.'
        : (error.problema?.detail ?? 'No se pudo iniciar sesión. Inténtalo de nuevo.');
  setError('root', { message: mensaje });
}
