"use client";

import {
  BarChart3,
  Heart,
  LayoutDashboard,
  Megaphone,
  Menu,
  Package,
  ReceiptText,
  ShoppingBag,
  Store,
  Users,
  X,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { AdminProfileMenu } from "@/components/admin/admin-profile-menu";
import { useStaffSession } from "@/components/admin/staff-session-context";
import { PwaInstallButton } from "@/components/pwa-install-button";
import type { RolePermissionPreset } from "@/services/pos-security.service";

interface AdminSidebarProps {
  readonly userEmail: string;
}

interface NavItem {
  readonly href: string;
  readonly label: string;
  readonly shortLabel: string;
  readonly description: string;
  readonly icon: typeof LayoutDashboard;
  readonly permission?: keyof RolePermissionPreset;
}

interface NavSection {
  readonly title: string;
  readonly items: readonly NavItem[];
}

const NAV_SECTIONS: readonly NavSection[] = [
  {
    title: "Operación Diaria",
    items: [
      {
        href: "/admin/pos",
        label: "Punto de Venta y Caja",
        shortLabel: "POS / Caja",
        description: "Cobrar, apartados, gastos y corte de caja",
        icon: Store,
      },
      {
        href: "/admin/pedidos",
        label: "Pedidos Web",
        shortLabel: "Pedidos",
        description: "Pedidos de la tienda en línea y WhatsApp",
        icon: ShoppingBag,
      },
    ],
  },
  {
    title: "Catálogo y Marketing",
    items: [
      {
        href: "/admin/inventario",
        label: "Inventario y Costos",
        shortLabel: "Stock",
        description: "Productos, precios, fotos y existencias",
        icon: Package,
        permission: "can_manage_inventory",
      },
      {
        href: "/admin/compras",
        label: "Compras / Inversión",
        shortLabel: "Compras",
        description: "Mercancía comprada a proveedores",
        icon: ReceiptText,
        permission: "can_manage_inventory",
      },
      {
        href: "/admin/campanas",
        label: "Campañas y Carrusel",
        shortLabel: "Campañas",
        description: "Banners y promociones de portada",
        icon: Megaphone,
        permission: "can_manage_inventory",
      },
    ],
  },
  {
    title: "Finanzas y Dirección",
    items: [
      {
        href: "/admin",
        label: "Dashboard Ejecutivo",
        shortLabel: "Inicio",
        description: "Resumen de ventas, stock y ganancias",
        icon: LayoutDashboard,
        permission: "can_view_finances",
      },
      {
        href: "/admin/finanzas",
        label: "Balance y Resultados",
        shortLabel: "Finanzas",
        description: "Ingresos, gastos y utilidad neta",
        icon: BarChart3,
        permission: "can_view_finances",
      },
    ],
  },
  {
    title: "Configuración",
    items: [
      {
        href: "/admin/equipo",
        label: "Sucursales, Equipo y PIN",
        shortLabel: "Equipo",
        description: "Permisos, cajeros y sucursales",
        icon: Users,
        permission: "can_manage_staff",
      },
    ],
  },
];

export function AdminSidebar({ userEmail }: AdminSidebarProps) {
  const pathname = usePathname();
  const { hasPermission } = useStaffSession();
  const [mobileOpen, setMobileOpen] = useState(false);

  const isPosMode = pathname.startsWith("/admin/pos");

  useEffect(() => {
    const handleOpenMenu = () => setMobileOpen(true);
    window.addEventListener("ambar:open-admin-menu", handleOpenMenu);
    return () =>
      window.removeEventListener("ambar:open-admin-menu", handleOpenMenu);
  }, []);

  useEffect(() => {
    setMobileOpen(false);
  }, [pathname]);

  const visibleSections = NAV_SECTIONS.map((section) => ({
    ...section,
    items: section.items.filter(
      (item) => !item.permission || hasPermission(item.permission)
    ),
  })).filter((section) => section.items.length > 0);

  const allVisibleItems = visibleSections.flatMap((s) => s.items);
  const mobileBottomItems = allVisibleItems.slice(0, 4);

  const renderSections = (showDescriptions = false) => (
    <nav className="flex-1 space-y-5 overflow-y-auto px-3 py-5">
      {visibleSections.map((section) => (
        <div key={section.title}>
          <p className="mb-2 px-3 text-[10px] font-extrabold uppercase tracking-[0.2em] text-zinc-500">
            {section.title}
          </p>
          <div className="space-y-1">
            {section.items.map((item) => {
              const Icon = item.icon;
              const isActive =
                item.href === "/admin" || item.href === "/admin/pos"
                  ? pathname === item.href
                  : pathname.startsWith(item.href);

              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setMobileOpen(false)}
                  className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold transition-all ${
                    isActive
                      ? "bg-[#E11D62] text-white shadow-md shadow-[#E11D62]/25"
                      : "text-zinc-300 hover:bg-zinc-800 hover:text-white"
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <div className="min-w-0">
                    <span className="block truncate">{item.label}</span>
                    {showDescriptions && (
                      <span
                        className={`block truncate text-[11px] font-normal ${
                          isActive ? "text-white/85" : "text-zinc-400"
                        }`}
                      >
                        {item.description}
                      </span>
                    )}
                  </div>
                </Link>
              );
            })}
          </div>
        </div>
      ))}
    </nav>
  );

  return (
    <>
      {/* Encabezado carbón negro móvil (en modo POS mantiene la franja de área segura para Dynamic Island / barra de estado) */}
      {isPosMode ? (
        <div
          aria-hidden="true"
          className="sticky top-0 z-40 h-[env(safe-area-inset-top)] w-full shrink-0 bg-[#18181B] lg:hidden"
        />
      ) : (
        <div className="sticky top-0 z-30 flex items-center justify-between border-b border-zinc-800 bg-[#18181B] pb-2.5 pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))] pt-[calc(0.625rem+env(safe-area-inset-top))] text-white lg:hidden">
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#E11D62] text-white">
              <Heart className="h-4 w-4 fill-white" />
            </span>
            <span className="text-base font-extrabold tracking-tight">
              Boutique <span className="text-[#FF2E5B]">Ámbar</span>
            </span>
          </div>

          <div className="flex items-center gap-2">
            <PwaInstallButton variant="dark" compact />
            <AdminProfileMenu userEmail={userEmail} compact />
          </div>
        </div>
      )}

      {/* Menú móvil unificado a pantalla completa (sin duplicar accesos rápidos ni botón hamburguesa arriba) */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex flex-col bg-[#18181B] text-white lg:hidden">
          <div className="flex items-center justify-between border-b border-zinc-800 pb-3 pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))] pt-[calc(0.75rem+env(safe-area-inset-top))]">
            <div className="flex items-center gap-2.5">
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#E11D62] text-white">
                <Heart className="h-4 w-4 fill-white" />
              </span>
              <span className="text-base font-extrabold tracking-tight">
                Boutique <span className="text-[#FF2E5B]">Ámbar</span>
              </span>
            </div>
            <div className="flex items-center gap-2">
              <AdminProfileMenu userEmail={userEmail} compact />
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                aria-label="Cerrar menú"
                className="rounded-xl border border-zinc-700 bg-zinc-900 p-2 text-white hover:border-[#E11D62]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
          </div>
          <div className="flex-1 overflow-y-auto pb-[env(safe-area-inset-bottom)]">
            {renderSections(true)}
          </div>
        </div>
      )}

      {/* Sidebar escritorio limpio sin bloque de perfil abajo */}
      <aside className="hidden w-72 shrink-0 flex-col border-r border-zinc-800 bg-[#18181B] text-white lg:flex">
        <div className="flex h-16 items-center gap-3 border-b border-zinc-800 px-6">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#E11D62] text-white shadow-sm shadow-[#E11D62]/40">
            <Heart className="h-4 w-4 fill-white" />
          </span>
          <div>
            <p className="text-lg font-extrabold leading-none tracking-tight text-white">
              Boutique <span className="text-[#FF2E5B]">Ámbar</span>
            </p>
            <p className="mt-1 text-[10px] font-bold uppercase tracking-[0.2em] text-zinc-400">
              POS & Corporativo
            </p>
          </div>
        </div>

        {renderSections()}
      </aside>

      {/* Barra inferior táctil fija para Android / iOS (oculta en modo Punto de Venta para pantalla completa) */}
      {!isPosMode && (
        <nav
          aria-label="Accesos rápidos móvil"
          className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 border-t border-zinc-800 bg-[#18181B]/95 pb-[calc(0.45rem+env(safe-area-inset-bottom))] pl-[env(safe-area-inset-left)] pr-[env(safe-area-inset-right)] pt-1.5 text-zinc-300 backdrop-blur-md lg:hidden"
        >
          {mobileBottomItems.map((item) => {
            const Icon = item.icon;
            const isActive =
              item.href === "/admin"
                ? pathname === "/admin"
                : pathname.startsWith(item.href);

            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex flex-col items-center justify-center gap-1 py-1.5 text-[11px] font-bold transition-colors ${
                  isActive ? "text-[#FF2E5B]" : "text-zinc-300 hover:text-white"
                }`}
              >
                <Icon className="h-5 w-5" />
                <span className="truncate">{item.shortLabel}</span>
              </Link>
            );
          })}

          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            className={`flex flex-col items-center justify-center gap-1 py-1.5 text-[11px] font-bold transition-colors ${
              mobileOpen ? "text-[#FF2E5B]" : "text-zinc-300 hover:text-white"
            }`}
          >
            {mobileOpen ? (
              <X className="h-5 w-5" />
            ) : (
              <Menu className="h-5 w-5" />
            )}
            <span>Más</span>
          </button>
        </nav>
      )}
    </>
  );
}
