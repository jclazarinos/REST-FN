import { UtensilsCrossed } from 'lucide-react';

/** Provisional: el formulario real (React Hook Form + Zod → POST /api/auth/login) llega con PA-01. */
export function LoginPagina() {
  return (
    <main className="flex min-h-dvh items-center justify-center p-6">
      <section className="w-full max-w-sm space-y-4 rounded-xl border bg-card p-8 text-center shadow-sm">
        <UtensilsCrossed className="mx-auto size-10 text-primary" aria-hidden />
        <h1 className="text-2xl font-semibold">RestSistem</h1>
        <p className="text-sm text-muted-foreground">Inicio de sesión: en construcción.</p>
      </section>
    </main>
  );
}
