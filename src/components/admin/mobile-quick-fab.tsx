"use client";

import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowDownCircle,
  Lock,
  PackagePlus,
  Plus,
  ReceiptText,
  ShoppingBag,
  Store,
  Unlock,
} from "lucide-react";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useStaffSession } from "@/components/admin/staff-session-context";

interface MobileQuickFabProps {
  readonly initialHasOpenShift: boolean;
}

interface QuickActionItem {
  readonly id: string;
  readonly label: string;
  readonly icon: typeof Store;
  readonly accentClass: string;
  readonly onClick: () => void;
}

export function MobileQuickFab({ initialHasOpenShift }: MobileQuickFabProps) {
  const pathname = usePathname();
  const router = useRouter();
  const { hasPermission } = useStaffSession();

  const [isOpen, setIsOpen] = useState(false);
  const [hasOpenShift, setHasOpenShift] = useState(initialHasOpenShift);
  const [posCartCount, setPosCartCount] = useState(0);
  const [isFormOpen, setIsFormOpen] = useState(false);

  useEffect(() => {
    const handlePosState = (event: Event) => {
      const customEvent = event as CustomEvent<{
        cartCount?: number;
        hasOpenShift?: boolean;
      }>;
      if (typeof customEvent.detail?.cartCount === "number") {
        setPosCartCount(customEvent.detail.cartCount);
      }
      if (typeof customEvent.detail?.hasOpenShift === "boolean") {
        setHasOpenShift(customEvent.detail.hasOpenShift);
      }
    };

    const handleFormOpen = (event: Event) => {
      const customEvent = event as CustomEvent<{ open?: boolean }>;
      const open = Boolean(customEvent.detail?.open);
      setIsFormOpen(open);
      if (open) {
        setIsOpen(false);
      }
    };

    window.addEventListener("ambar:pos-state", handlePosState);
    window.addEventListener("ambar:form-open", handleFormOpen);
    return () => {
      window.removeEventListener("ambar:pos-state", handlePosState);
      window.removeEventListener("ambar:form-open", handleFormOpen);
    };
  }, []);

  useEffect(() => {
    setIsOpen(false);
    setIsFormOpen(false);
    if (!pathname.startsWith("/admin/pos")) {
      setPosCartCount(0);
    }
  }, [pathname]);

  const triggerPosAction = (params: {
    tab?: "vender" | "apartados" | "historial" | "caja";
    action?: "corte" | "gasto";
  }) => {
    setIsOpen(false);
    if (pathname.startsWith("/admin/pos")) {
      window.dispatchEvent(
        new CustomEvent("ambar:pos-action", { detail: params })
      );
      return;
    }

    const query = new URLSearchParams();
    if (params.tab) query.set("tab", params.tab);
    if (params.action) query.set("action", params.action);
    const qs = query.toString();
    router.push(qs ? `/admin/pos?${qs}` : "/admin/pos");
  };

  const actions: QuickActionItem[] = [
    {
      id: "vender",
      label: "Nueva venta",
      icon: Store,
      accentClass: "bg-[#E11D62] text-white",
      onClick: () => triggerPosAction({ tab: "vender" }),
    },
    ...(hasPermission("can_manage_inventory")
      ? [
          {
            id: "nuevo-articulo",
            label: "Nuevo artículo",
            icon: PackagePlus,
            accentClass: "bg-[#FFF0F4] text-[#E11D62]",
            onClick: () => {
              setIsOpen(false);
              if (pathname.startsWith("/admin/inventario")) {
                window.dispatchEvent(new CustomEvent("ambar:inventory-new"));
              } else {
                router.push("/admin/inventario?action=nuevo");
              }
            },
          },
        ]
      : []),
    {
      id: "corte",
      label: hasOpenShift ? "Corte de caja" : "Abrir caja",
      icon: hasOpenShift ? Lock : Unlock,
      accentClass: "bg-[#18181B] text-[#FF6B8B]",
      onClick: () =>
        triggerPosAction(
          hasOpenShift ? { tab: "caja", action: "corte" } : { tab: "vender" }
        ),
    },
    {
      id: "gasto",
      label: "Registrar gasto",
      icon: ArrowDownCircle,
      accentClass: "bg-[#FFF0F4] text-[#E11D62]",
      onClick: () => triggerPosAction({ tab: "caja", action: "gasto" }),
    },
    {
      id: "apartados",
      label: "Apartados",
      icon: ReceiptText,
      accentClass: "bg-zinc-100 text-[#18181B]",
      onClick: () => triggerPosAction({ tab: "apartados" }),
    },
    {
      id: "pedidos",
      label: "Pedidos web",
      icon: ShoppingBag,
      accentClass: "bg-zinc-100 text-[#18181B]",
      onClick: () => {
        setIsOpen(false);
        router.push("/admin/pedidos");
      },
    },
  ];

  const isPosMode = pathname.startsWith("/admin/pos");
  const isCartBarVisible = isPosMode && posCartCount > 0;

  // Inteligente: se oculta automáticamente mientras hay una venta en curso,
  // carrito activo o formulario abierto para no estorbar nunca al cobrar.
  if (isFormOpen || isCartBarVisible) {
    return null;
  }

  return (
    <div className="lg:hidden">
      <AnimatePresence>
        {isOpen && (
          <motion.button
            type="button"
            aria-label="Cerrar accesos rápidos"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            onClick={() => setIsOpen(false)}
            className="fixed inset-0 z-30 bg-[#18181B]/45 backdrop-blur-[2px]"
          />
        )}
      </AnimatePresence>

      <div
        className={`fixed right-[max(1rem,env(safe-area-inset-right))] z-40 flex flex-col items-end gap-2.5 transition-all duration-200 ${
          isPosMode
            ? "bottom-[calc(1.25rem+env(safe-area-inset-bottom))]"
            : "bottom-[calc(5.1rem+env(safe-area-inset-bottom))]"
        }`}
      >
        <AnimatePresence>
          {isOpen && (
            <motion.div
              initial={{ opacity: 0, y: 10, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 8, scale: 0.96 }}
              transition={{ duration: 0.15 }}
              className="flex flex-col items-end gap-2"
            >
              {actions.map((item, idx) => {
                const Icon = item.icon;
                return (
                  <motion.button
                    key={item.id}
                    type="button"
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: 6 }}
                    transition={{ delay: idx * 0.02, duration: 0.14 }}
                    onClick={item.onClick}
                    className="flex items-center gap-2.5 rounded-full border border-zinc-200/90 bg-white/95 py-2 pl-4 pr-2 shadow-lg backdrop-blur-md active:scale-95"
                  >
                    <span className="text-sm font-bold text-[#18181B]">
                      {item.label}
                    </span>
                    <span
                      className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${item.accentClass}`}
                    >
                      <Icon className="h-4 w-4" />
                    </span>
                  </motion.button>
                );
              })}
            </motion.div>
          )}
        </AnimatePresence>

        {/* Botón flotante inteligente: respetuoso del área segura de iPhone y tamaño estilizado */}
        <motion.button
          type="button"
          whileTap={{ scale: 0.9 }}
          onClick={() => setIsOpen((prev) => !prev)}
          aria-expanded={isOpen}
          aria-label={
            isOpen ? "Cerrar accesos rápidos" : "Abrir accesos rápidos"
          }
          className={`flex h-12 w-12 items-center justify-center rounded-full shadow-lg shadow-[#E11D62]/30 ring-2 ring-white/95 transition-colors ${
            isOpen
              ? "bg-[#18181B] text-white shadow-black/25"
              : "bg-gradient-to-br from-[#FF2E5B] to-[#E11D62] text-white"
          }`}
        >
          <motion.span
            animate={{ rotate: isOpen ? 45 : 0 }}
            transition={{ type: "spring", stiffness: 360, damping: 24 }}
            className="flex items-center justify-center"
          >
            <Plus className="h-5 w-5 stroke-[2.4]" />
          </motion.span>
        </motion.button>
      </div>
    </div>
  );
}
