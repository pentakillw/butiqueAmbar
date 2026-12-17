"use client";

import {
  ChevronDown,
  ExternalLink,
  KeyRound,
  LogOut,
  Settings,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useStaffSession } from "@/components/admin/staff-session-context";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";

interface AdminProfileMenuProps {
  readonly userEmail: string;
  readonly compact?: boolean;
}

export function AdminProfileMenu({
  userEmail,
  compact = false,
}: AdminProfileMenuProps) {
  const router = useRouter();
  const { activeStaff, activeStaffName, staffList, hasPermission, lockSession } =
    useStaffSession();
  const [open, setOpen] = useState(false);
  const [isLoggingOut, setIsLoggingOut] = useState(false);

  const handleSignOut = async () => {
    setIsLoggingOut(true);
    try {
      const supabase = createSupabaseBrowserClient();
      await supabase.auth.signOut();
      router.replace("/admin/login");
      router.refresh();
    } finally {
      setIsLoggingOut(false);
    }
  };

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        aria-label="Menú de perfil"
        className="flex items-center gap-2.5 rounded-full border border-zinc-700/80 bg-zinc-900/80 py-1 pl-1 pr-2.5 text-left transition-colors hover:border-[#E11D62] focus:outline-none focus:ring-2 focus:ring-[#E11D62]/40"
      >
        <div className="h-8 w-8 shrink-0 overflow-hidden rounded-full border-2 border-[#FF2E5B] bg-zinc-800">
          {activeStaff?.avatar_url ? (
            <img
              src={activeStaff.avatar_url}
              alt={activeStaffName}
              className="h-full w-full object-cover"
            />
          ) : (
            <div className="flex h-full w-full items-center justify-center text-[11px] font-extrabold text-[#FF6B8B]">
              {activeStaffName.slice(0, 2).toUpperCase()}
            </div>
          )}
        </div>

        {!compact && (
          <div className="hidden leading-tight sm:block">
            <p className="max-w-28 truncate text-xs font-bold text-white">
              {activeStaffName}
            </p>
            <p className="text-[10px] font-bold uppercase tracking-wider text-[#FF6B8B]">
              {activeStaff ? activeStaff.role : "Propietario"}
            </p>
          </div>
        )}

        <ChevronDown
          className={`h-3.5 w-3.5 text-zinc-400 transition-transform ${
            open ? "rotate-180 text-[#FF2E5B]" : ""
          }`}
        />
      </button>

      {open && (
        <>
          <div
            onClick={() => setOpen(false)}
            className="fixed inset-0 z-40"
          />

          <div className="absolute right-0 top-full z-50 mt-2 w-64 overflow-hidden rounded-2xl border border-[#E4E4E7] bg-white text-[#18181B] shadow-2xl">
            {/* Cabecera del menú */}
            <div className="flex items-center gap-3 border-b border-[#F4F4F5] bg-[#F8F9FA] px-4 py-3.5">
              <div className="h-10 w-10 shrink-0 overflow-hidden rounded-full border-2 border-[#E11D62] bg-white">
                {activeStaff?.avatar_url ? (
                  <img
                    src={activeStaff.avatar_url}
                    alt={activeStaffName}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className="flex h-full w-full items-center justify-center bg-[#FFF0F4] text-xs font-extrabold text-[#E11D62]">
                    {activeStaffName.slice(0, 2).toUpperCase()}
                  </div>
                )}
              </div>
              <div className="min-w-0">
                <p className="truncate text-sm font-extrabold text-[#18181B]">
                  {activeStaffName}
                </p>
                <p className="truncate text-[11px] text-[#52525B]">
                  {activeStaff ? activeStaff.role.toUpperCase() : userEmail}
                </p>
              </div>
            </div>

            {/* Opciones */}
            <div className="p-2">
              {hasPermission("can_manage_staff") && (
                <Link
                  href="/admin/equipo"
                  onClick={() => setOpen(false)}
                  className="flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-xs font-bold text-[#18181B] transition-colors hover:bg-[#FFF0F4] hover:text-[#E11D62]"
                >
                  <Settings className="h-4 w-4 text-[#E11D62]" />
                  <span>Configuración y Equipo</span>
                </Link>
              )}

              {staffList.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setOpen(false);
                    lockSession();
                  }}
                  className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-xs font-bold text-[#18181B] transition-colors hover:bg-[#FFF0F4] hover:text-[#E11D62]"
                >
                  <KeyRound className="h-4 w-4 text-[#E11D62]" />
                  <span>Bloquear / Cambiar PIN</span>
                </button>
              )}

              <Link
                href="/"
                target="_blank"
                onClick={() => setOpen(false)}
                className="flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-xs font-bold text-[#52525B] transition-colors hover:bg-[#F8F9FA] hover:text-[#18181B]"
              >
                <ExternalLink className="h-4 w-4" />
                <span>Ver tienda pública</span>
              </Link>

              <div className="my-1.5 border-t border-[#F4F4F5]" />

              <button
                type="button"
                onClick={handleSignOut}
                disabled={isLoggingOut}
                className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-xs font-bold text-red-600 transition-colors hover:bg-red-50"
              >
                <LogOut className="h-4 w-4" />
                <span>{isLoggingOut ? "Cerrando sesión..." : "Cerrar sesión"}</span>
              </button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
