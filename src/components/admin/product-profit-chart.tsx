"use client";

import { Calculator } from "lucide-react";
import type { ProductFinancialBreakdown } from "@/domain/types/product.types";
import { financialCalculatorService } from "@/services/financial-calculator.service";

interface ProductProfitChartProps {
  readonly breakdown: ProductFinancialBreakdown;
  readonly variant?: "compact" | "detailed";
}

function clampPercent(value: number): number {
  if (!Number.isFinite(value) || value <= 0) return 0;
  return Math.min(100, Math.round(value * 100) / 100);
}

/**
 * Gráfica de columnas horizontales limpias con la información ($ y %)
 * directamente sobre cada barra, garantizando contraste y lectura clara en móvil.
 */
export function ProductProfitChart({
  breakdown,
  variant = "compact",
}: ProductProfitChartProps) {
  const salePrice = Math.max(0, Number(breakdown.salePrice) || 0);
  const costPrice = Math.max(0, Number(breakdown.costPrice) || 0);
  const commission = Math.max(0, Number(breakdown.commissionAmount) || 0);
  const netProfit = Number(breakdown.netProfit) || 0;

  const base = salePrice > 0 ? salePrice : costPrice + commission;

  const costPct = base > 0 ? clampPercent((costPrice / base) * 100) : 0;
  const commissionPct = base > 0 ? clampPercent((commission / base) * 100) : 0;
  const profitPct =
    salePrice > 0 ? Math.round((netProfit / salePrice) * 10000) / 100 : 0;

  const rows = [
    {
      id: "cost",
      label: "Costo",
      amount: costPrice,
      percent: costPct,
      fillWidth: Math.min(100, Math.max(0, costPct)),
      trackClass: "bg-[#F4F4F5]",
      fillClass: "bg-zinc-300/80",
      dotClass: "bg-zinc-700",
      valueClass: "text-[#18181B]",
    },
    {
      id: "commission",
      label: "Comisión",
      amount: commission,
      percent: commissionPct,
      fillWidth: Math.min(100, Math.max(0, commissionPct)),
      trackClass: "bg-[#F4F4F5]",
      fillClass: "bg-amber-200/90",
      dotClass: "bg-amber-500",
      valueClass: "text-[#18181B]",
    },
    {
      id: "profit",
      label: netProfit < 0 ? "Pérdida" : "Ganancia",
      amount: netProfit,
      percent: profitPct,
      fillWidth: Math.min(100, Math.max(0, Math.abs(profitPct))),
      trackClass: breakdown.isProfitable ? "bg-[#F4F4F5]" : "bg-red-50",
      fillClass: breakdown.isProfitable ? "bg-emerald-200/85" : "bg-red-200/90",
      dotClass: breakdown.isProfitable ? "bg-emerald-600" : "bg-red-600",
      valueClass: breakdown.isProfitable
        ? "text-emerald-800"
        : "text-red-700",
    },
  ] as const;

  const renderBars = (compact: boolean) => (
    <div
      role="img"
      aria-label={`Distribución del precio: Costo ${costPct}%, Comisión ${commissionPct}%, Ganancia ${profitPct}%`}
      className={compact ? "space-y-1.5" : "space-y-2"}
    >
      {rows.map((row) => (
        <div
          key={row.id}
          className={`relative flex items-center justify-between overflow-hidden rounded-xl px-3 ${
            compact ? "h-8" : "h-9"
          } ${row.trackClass}`}
        >
          {/* Barra de relleno proporcional detrás del texto */}
          <div
            aria-hidden="true"
            className={`pointer-events-none absolute inset-y-0 left-0 rounded-xl transition-all duration-300 ${row.fillClass}`}
            style={{ width: `${row.fillWidth}%` }}
          />

          {/* Etiqueta a la izquierda */}
          <span className="relative z-10 inline-flex items-center gap-1.5 text-xs font-bold text-[#18181B] sm:text-[13px]">
            <span className={`h-2 w-2 shrink-0 rounded-full ${row.dotClass}`} />
            <span>{row.label}</span>
          </span>

          {/* Precio ($) y porcentaje (%) a la derecha, directamente sobre la barra */}
          <span className="tabular-nums relative z-10 flex items-center gap-2 text-xs sm:text-[13px]">
            <strong className={`font-extrabold ${row.valueClass}`}>
              {financialCalculatorService.formatMXN(row.amount)}
            </strong>
            <span className="font-bold text-[#3F3F46]">{row.percent}%</span>
          </span>
        </div>
      ))}
    </div>
  );

  if (variant === "compact") {
    return <div className="mt-3">{renderBars(true)}</div>;
  }

  return (
    <div className="rounded-2xl border border-[#FECDD8] bg-[#FFF9FA] p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-[#E11D62]">
          <Calculator className="h-4 w-4 shrink-0" />
          <span>Desglose por prenda</span>
        </div>

        <div className="flex items-center gap-2 text-xs">
          <span className="tabular-nums rounded-full bg-white px-2.5 py-1 font-bold text-[#18181B] ring-1 ring-[#E4E4E7]">
            ROI:{" "}
            <strong
              className={
                breakdown.roiPercent >= 0
                  ? "text-emerald-700"
                  : "text-red-600"
              }
            >
              {breakdown.roiPercent}%
            </strong>
          </span>
          <span className="tabular-nums rounded-full bg-[#18181B] px-2.5 py-1 font-extrabold text-white">
            {financialCalculatorService.formatMXN(salePrice)}
          </span>
        </div>
      </div>

      {renderBars(false)}
    </div>
  );
}
