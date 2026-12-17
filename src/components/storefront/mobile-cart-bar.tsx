"use client";

import { AnimatePresence, motion } from "framer-motion";
import { ArrowRight, ShoppingBag } from "lucide-react";
import { useCart } from "@/components/storefront/cart-context";
import { financialCalculatorService } from "@/services/financial-calculator.service";

export function MobileCartBar() {
  const { totalItems, subtotal, isOpen, openCart } = useCart();

  return (
    <AnimatePresence>
      {totalItems > 0 && !isOpen && (
        <motion.div
          initial={{ y: 100, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: 100, opacity: 0 }}
          transition={{ type: "spring", stiffness: 320, damping: 28 }}
          className="fixed inset-x-4 bottom-4 z-40 pb-[env(safe-area-inset-bottom)] md:hidden"
        >
          <button
            type="button"
            onClick={openCart}
            className="flex w-full items-center justify-between rounded-2xl bg-[#18181B] px-4 py-3.5 text-[#FFFFFF] shadow-2xl ring-1 ring-[#FF2E5B]/30 active:scale-[0.98]"
          >
            <div className="flex items-center gap-3">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#FF2E5B] text-white">
                <ShoppingBag className="h-4 w-4" />
              </span>
              <div className="text-left">
                <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-[#FF2E5B]">
                  {totalItems} {totalItems === 1 ? "pieza" : "piezas"} en tu
                  pedido
                </p>
                <p className="font-extrabold text-lg font-semibold leading-tight">
                  {financialCalculatorService.formatMXN(subtotal)}
                </p>
              </div>
            </div>

            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#FFFFFF] px-3.5 py-2 text-[11px] font-semibold uppercase tracking-wider text-[#18181B]">
              <span>Ver pedido</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </span>
          </button>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
