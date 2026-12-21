"use client";

import { AlertCircle, ArrowLeft, Heart, Lock, Mail } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";

function AdminLoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const redirectTo = searchParams.get("redirectTo") || "/admin";

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setErrorMessage(null);
    setIsLoading(true);

    try {
      const supabase = createSupabaseBrowserClient();
      const { error } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });

      if (error) {
        setErrorMessage(
          "Credenciales inválidas. Verifica tu correo y contraseña de administrador."
        );
        return;
      }

      router.replace(redirectTo);
      router.refresh();
    } catch (error) {
      setErrorMessage(
        error instanceof Error
          ? error.message
          : "Ocurrió un error al iniciar sesión."
      );
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="flex min-h-[100dvh] flex-col bg-[#F8F9FA]">
      <div
        aria-hidden="true"
        className="sticky top-0 z-40 h-[env(safe-area-inset-top)] w-full shrink-0 bg-[#18181B]"
      />
      <div className="flex flex-1 flex-col items-center justify-center px-4 pb-[calc(3rem+env(safe-area-inset-bottom))] pt-8">
      <Link
        href="/"
        className="mb-8 inline-flex items-center gap-2 text-xs font-bold uppercase tracking-[0.16em] text-[#52525B] transition-colors hover:text-[#E11D62]"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        <span>Volver a la tienda</span>
      </Link>

      <div className="w-full max-w-md overflow-hidden rounded-2xl border border-[#E4E4E7] bg-white shadow-xl">
        {/* Encabezado carbón negro */}
        <div className="flex flex-col items-center bg-[#18181B] px-8 py-8 text-center text-white">
          <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-[#E11D62] text-white shadow-md shadow-[#E11D62]/30">
            <Heart className="h-5 w-5 fill-white" />
          </span>
          <h1 className="mt-4 text-2xl font-extrabold tracking-tight">
            Boutique <span className="text-[#FF2E5B]">Ámbar</span>
          </h1>
          <p className="mt-1 text-[11px] font-bold uppercase tracking-[0.22em] text-zinc-400">
            Acceso Administrativo
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-5 p-8">
          {errorMessage && (
            <div className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 p-3.5 text-xs font-medium text-red-700">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{errorMessage}</span>
            </div>
          )}

          <div>
            <label
              htmlFor="admin-email"
              className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-[#52525B]"
            >
              Correo electrónico
            </label>
            <div className="relative">
              <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
              <input
                id="admin-email"
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                placeholder="admin@boutiqueambar.com"
                className="w-full rounded-lg border border-[#E4E4E7] bg-[#F8F9FA] py-2.5 pl-10 pr-4 text-sm text-[#18181B] focus:border-[#E11D62] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#E11D62]/20"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="admin-password"
              className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-[#52525B]"
            >
              Contraseña
            </label>
            <div className="relative">
              <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
              <input
                id="admin-password"
                type="password"
                required
                autoComplete="current-password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                placeholder="••••••••••••"
                className="w-full rounded-lg border border-[#E4E4E7] bg-[#F8F9FA] py-2.5 pl-10 pr-4 text-sm text-[#18181B] focus:border-[#E11D62] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#E11D62]/20"
              />
            </div>
          </div>

          <Button
            type="submit"
            size="lg"
            isLoading={isLoading}
            className="w-full"
          >
            Iniciar sesión
          </Button>
        </form>
      </div>
      </div>
    </div>
  );
}

export default function AdminLoginPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-[#F8F9FA] text-sm text-[#52525B]">
          Cargando acceso administrativo...
        </div>
      }
    >
      <AdminLoginForm />
    </Suspense>
  );
}
