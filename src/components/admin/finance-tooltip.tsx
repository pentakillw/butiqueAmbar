"use client";

import { HelpCircle, X } from "lucide-react";
import { useState } from "react";

interface FinanceTooltipProps {
  readonly title: string;
  readonly explanation: string;
  readonly example?: string;
}

/**
 * Tooltip educativo táctil (móvil Android/iOS y escritorio) diseñado para
 * explicar términos financieros en lenguaje sencillo sin tecnicismos.
 */
export function FinanceTooltip({
  title,
  explanation,
  example,
}: FinanceTooltipProps) {
  const [open, setOpen] = useState(false);

  return (
    <span className="relative inline-flex items-center">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-label={`Explicación de ${title}`}
        className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-[#FFF0F4] text-[#E11D62] transition-colors hover:bg-[#E11D62] hover:text-white focus:outline-none focus:ring-2 focus:ring-[#E11D62]/40"
      >
        <HelpCircle className="h-3.5 w-3.5" />
      </button>

      {open && (
        <>
          {/* Backdrop invisible en móvil para cerrar al tocar fuera */}
          <span
            onClick={() => setOpen(false)}
            className="fixed inset-0 z-40 bg-black/25 backdrop-blur-[1px] sm:bg-transparent sm:backdrop-blur-none"
          />

          <div
            role="dialog"
            aria-label={title}
            className="fixed inset-x-4 bottom-20 z-50 rounded-2xl border border-[#E4E4E7] bg-white p-5 text-left shadow-2xl sm:absolute sm:inset-auto sm:bottom-full sm:left-1/2 sm:mb-2 sm:w-80 sm:-translate-x-1/2"
          >
            <div className="flex items-start justify-between gap-2">
              <p className="text-xs font-extrabold uppercase tracking-wider text-[#E11D62]">
                {title}
              </p>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Cerrar explicación"
                className="rounded-md p-1 text-zinc-400 hover:bg-zinc-100 hover:text-[#18181B]"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>

            <p className="mt-2 text-xs leading-relaxed text-[#18181B]">
              {explanation}
            </p>

            {example && (
              <div className="mt-3 rounded-xl bg-[#FFF0F4] p-3 text-[11px] leading-relaxed text-[#52525B]">
                <strong className="text-[#E11D62]">Ejemplo: </strong>
                {example}
              </div>
            )}
          </div>
        </>
      )}
    </span>
  );
}
