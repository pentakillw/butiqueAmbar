import { ArrowLeft, Database, Heart, KeyRound } from "lucide-react";
import Link from "next/link";
import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { AdminProfileMenu } from "@/components/admin/admin-profile-menu";
import { AdminSidebar } from "@/components/admin/admin-sidebar";
import { MobileQuickFab } from "@/components/admin/mobile-quick-fab";
import { StaffSessionProvider } from "@/components/admin/staff-session-context";
import { PwaInstallButton } from "@/components/pwa-install-button";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { PosRepository } from "@/repositories/pos.repository";

export const dynamic = "force-dynamic";

function MissingSupabaseSetupScreen() {
  return (
    <div className="flex min-h-[100dvh] flex-col bg-[#F8F9FA]">
      <div
        aria-hidden="true"
        className="sticky top-0 z-40 h-[env(safe-area-inset-top)] w-full shrink-0 bg-[#18181B]"
      />
      <div className="flex flex-1 flex-col items-center justify-center px-4 pb-[calc(3rem+env(safe-area-inset-bottom))] pt-8">
      <div className="w-full max-w-xl rounded-2xl border border-[#E4E4E7] bg-white p-8 shadow-lg sm:p-10">
        <div className="flex items-center gap-3">
          <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#FFF0F4] text-[#E11D62]">
            <Database className="h-5 w-5" />
          </span>
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-[#E11D62]">
              Configuración Inicial
            </p>
            <h1 className="text-2xl font-bold text-[#18181B]">
              Conecta Supabase para activar el Admin
            </h1>
          </div>
        </div>

        <p className="mt-5 text-sm leading-relaxed text-[#52525B]">
          El panel corporativo de <strong>Boutique Ámbar</strong> utiliza{" "}
          <strong>Supabase Auth</strong> y PostgreSQL. Crea el archivo{" "}
          <code className="rounded bg-[#F4F4F5] px-1.5 py-0.5 text-xs font-bold text-[#18181B]">
            .env.local
          </code>{" "}
          en la raíz del proyecto con tus credenciales.
        </p>

        <div className="mt-6 space-y-4 rounded-xl border border-[#E4E4E7] bg-[#F8F9FA] p-5 text-xs text-[#18181B]">
          <div className="flex items-center gap-2 font-bold uppercase tracking-wider text-[#E11D62]">
            <KeyRound className="h-4 w-4" />
            <span>Variables requeridas</span>
          </div>

          <pre className="overflow-x-auto rounded-lg bg-[#18181B] p-4 text-[11px] leading-relaxed text-white">
{`NEXT_PUBLIC_SUPABASE_URL=https://TU-PROYECTO.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=tu-anon-key-publica
NEXT_PUBLIC_WHATSAPP_STORE_NUMBER=525512345678
NEXT_PUBLIC_STORE_NAME="Boutique Ámbar"`}
          </pre>
        </div>

        <div className="mt-7 flex items-center justify-between">
          <Link
            href="/"
            className="inline-flex items-center gap-2 rounded-lg border border-[#E4E4E7] bg-white px-5 py-2.5 text-xs font-bold uppercase tracking-wider text-[#18181B] transition-colors hover:border-[#E11D62] hover:text-[#E11D62]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Volver a la tienda</span>
          </Link>

          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#52525B]">
            <Heart className="h-3.5 w-3.5 fill-[#E11D62] text-[#E11D62]" />
            <span>Boutique Ámbar</span>
          </span>
        </div>
      </div>
      </div>
    </div>
  );
}

export default async function ProtectedAdminLayout({
  children,
}: Readonly<{
  children: ReactNode;
}>) {
  if (
    !process.env.NEXT_PUBLIC_SUPABASE_URL ||
    !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  ) {
    return <MissingSupabaseSetupScreen />;
  }

  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/admin/login");
  }

  const posRepository = new PosRepository(supabase);
  const [staffMembers, branches, shifts] = await Promise.all([
    posRepository.findStaffMembers(),
    posRepository.findBranches(),
    posRepository.findShifts(),
  ]);

  const hasOpenShift = shifts.some((shift) => shift.status === "abierto");

  return (
    <StaffSessionProvider
      initialStaff={staffMembers}
      initialBranches={branches}
      ownerEmail={user.email ?? "Administrador"}
    >
      <div className="flex min-h-[100dvh] flex-col bg-[#F8F9FA] lg:flex-row">
        <AdminSidebar userEmail={user.email ?? "Administrador"} />
        <div className="flex flex-1 flex-col overflow-x-hidden">
          {/* Encabezado corporativo carbón negro en escritorio con perfil arriba a la derecha */}
          <header className="hidden h-16 items-center justify-between border-b border-zinc-800 bg-[#18181B] px-8 text-white lg:flex">
            <div className="flex items-center gap-2.5">
              <span className="h-2.5 w-2.5 rounded-full bg-[#FF2E5B]" />
              <span className="text-xs font-bold uppercase tracking-[0.18em] text-zinc-300">
                Punto de Venta y Gestión · Boutique Ámbar
              </span>
            </div>
            <div className="flex items-center gap-3">
              <PwaInstallButton variant="dark" />
              <AdminProfileMenu userEmail={user.email ?? "Administrador"} />
            </div>
          </header>

          <main className="flex-1 pb-[calc(9.5rem+env(safe-area-inset-bottom))] pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))] pt-4 sm:pl-[max(2rem,env(safe-area-inset-left))] sm:pr-[max(2rem,env(safe-area-inset-right))] sm:pt-8 lg:p-10 lg:pb-10">
            <div className="mx-auto max-w-6xl">{children}</div>
          </main>
        </div>
        <MobileQuickFab initialHasOpenShift={hasOpenShift} />
      </div>
    </StaffSessionProvider>
  );
}
