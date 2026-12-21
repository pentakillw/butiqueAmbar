"use client";

import { AnimatePresence, motion } from "framer-motion";
import { Heart, Lock, MapPin, Menu, ShoppingBag, X } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { PwaInstallButton } from "@/components/pwa-install-button";
import { useCart } from "@/components/storefront/cart-context";
import { STORE_COVERAGE_NOTICE } from "@/domain/constants/store.constants";

export function StorefrontNavbar() {
  const { totalItems, openCart } = useCart();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  return (
    <header className="sticky top-0 z-40 bg-white shadow-xs">
      {/* Barra superior carbón negro estilo fashion e-commerce (respeta Dynamic Island / notch en iPhone) */}
      <div className="bg-[#18181B] pt-[env(safe-area-inset-top)] text-white">
        <div className="mx-auto flex h-9 max-w-7xl items-center justify-between px-4 text-[11px] sm:px-6 lg:px-8">
          <div className="flex items-center gap-1.5 truncate text-zinc-200">
            <MapPin className="h-3.5 w-3.5 shrink-0 text-[#FF2E5B]" />
            <span className="truncate font-medium">{STORE_COVERAGE_NOTICE}</span>
          </div>

          <div className="flex items-center gap-3 sm:gap-5">
            <span className="hidden items-center gap-1 text-zinc-300 sm:inline-flex">
              <Heart className="h-3 w-3 fill-[#FF2E5B] text-[#FF2E5B]" />
              <span>Recoger en tienda $0</span>
            </span>
            <PwaInstallButton variant="dark" compact />
            <Link
              href="/admin"
              className="hidden items-center gap-1 font-semibold text-zinc-200 transition-colors hover:text-[#FF2E5B] sm:inline-flex"
            >
              <Lock className="h-3 w-3" />
              <span>Admin</span>
            </Link>
          </div>
        </div>
      </div>

      {/* Barra principal blanco puro */}
      <div className="border-b border-[#E4E4E7] bg-white/95 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:h-18 sm:px-6 lg:px-8">
          <Link
            href="/"
            className="group flex items-center gap-2.5 focus:outline-none"
          >
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#FF2E5B] text-white shadow-sm shadow-[#FF2E5B]/30 transition-transform group-hover:scale-105">
              <Heart className="h-4 w-4 fill-white" />
            </span>
            <div className="flex flex-col leading-none">
              <span className="text-xl font-extrabold tracking-tight text-[#18181B] sm:text-2xl">
                Boutique <span className="text-[#FF2E5B]">Ámbar</span>
              </span>
              <span className="text-[9px] font-bold uppercase tracking-[0.2em] text-[#71717A] sm:text-[10px]">
                Fashion · Joyería · Perfumes
              </span>
            </div>
          </Link>

          <nav
            aria-label="Navegación principal"
            className="hidden items-center gap-8 text-xs font-bold uppercase tracking-[0.14em] text-[#18181B] md:flex"
          >
            <a
              href="#colecciones"
              className="transition-colors hover:text-[#FF2E5B]"
            >
              Colecciones
            </a>
            <a
              href="#campanas"
              className="transition-colors hover:text-[#FF2E5B]"
            >
              Promociones
            </a>
            <a
              href="#catalogo"
              className="transition-colors hover:text-[#FF2E5B]"
            >
              Catálogo
            </a>
          </nav>

          <div className="flex items-center gap-2 sm:gap-3">
            <button
              type="button"
              onClick={openCart}
              aria-label="Abrir carrito de pedido"
              className="relative inline-flex items-center gap-2 rounded-lg bg-[#FF2E5B] px-3.5 py-2 text-xs font-bold uppercase tracking-[0.12em] text-white shadow-sm shadow-[#FF2E5B]/25 transition-all hover:bg-[#E11D48] sm:px-4 sm:py-2.5"
            >
              <ShoppingBag className="h-4 w-4" />
              <span className="hidden sm:inline">Mi Pedido</span>
              {totalItems > 0 && (
                <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-[#18181B] px-1.5 text-[11px] font-extrabold text-white">
                  {totalItems}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              aria-label={mobileMenuOpen ? "Cerrar menú" : "Abrir menú"}
              className="flex h-9 w-9 items-center justify-center rounded-lg border border-[#E4E4E7] bg-white text-[#18181B] md:hidden"
            >
              {mobileMenuOpen ? (
                <X className="h-4 w-4" />
              ) : (
                <Menu className="h-4 w-4" />
              )}
            </button>
          </div>
        </div>
      </div>

      {/* Menú móvil deslizable */}
      <AnimatePresence>
        {mobileMenuOpen && (
          <motion.nav
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
            aria-label="Navegación móvil"
            className="overflow-hidden border-b border-[#E4E4E7] bg-white md:hidden"
          >
            <div className="flex flex-col space-y-1 px-4 py-4 text-xs font-bold uppercase tracking-[0.14em] text-[#18181B]">
              <a
                href="#colecciones"
                onClick={() => setMobileMenuOpen(false)}
                className="rounded-lg px-3.5 py-3 transition-colors hover:bg-[#FFF0F4] hover:text-[#FF2E5B]"
              >
                Colecciones
              </a>
              <a
                href="#campanas"
                onClick={() => setMobileMenuOpen(false)}
                className="rounded-lg px-3.5 py-3 transition-colors hover:bg-[#FFF0F4] hover:text-[#FF2E5B]"
              >
                Promociones
              </a>
              <a
                href="#catalogo"
                onClick={() => setMobileMenuOpen(false)}
                className="rounded-lg px-3.5 py-3 transition-colors hover:bg-[#FFF0F4] hover:text-[#FF2E5B]"
              >
                Catálogo
              </a>
              <Link
                href="/admin"
                onClick={() => setMobileMenuOpen(false)}
                className="mt-1 flex items-center gap-2 rounded-lg bg-[#18181B] px-3.5 py-3 text-white"
              >
                <Lock className="h-3.5 w-3.5 text-[#FF2E5B]" />
                <span>Panel Administrativo</span>
              </Link>
            </div>
          </motion.nav>
        )}
      </AnimatePresence>
    </header>
  );
}
