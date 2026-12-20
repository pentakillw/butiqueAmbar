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
 * Gráfica de columna / barra horizontal compacta y profesional que desglosa
 * el precio de venta por porcentaje (%) y monto ($) en Costo, Comisión y Ganancia Neta.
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
    base > 0 && netProfit > 0 ? clampPercent((netProfit / base) * 100) : 0;

  const totalPositive = costPct + commissionPct + profitPct;
  const costWidth =
    totalPositive > 0 ? (costPct / totalPositive) * 100 : 0;
  const commissionWidth =
    totalPositive > 0 ? (commissionPct / totalPositive) * 100 : 0;
  const profitWidth =
    totalPositive > 0 ? (profitPct / totalPositive) * 100 : 0;

  const rows = [
    {
      id: "cost",
      label: "Costo",
      amount: costPrice,
      percent: costPct,
      dotClass: "bg-zinc-700",
      barClass: "bg-zinc-700",
      valueClass: "text-[#18181B]",
    },
    {
      id: "commission",
      label: "Comisión",
      amount: commission,
      percent: commissionPct,
      dotClass: "bg-amber-400",
      barClass: "bg-amber-400",
      valueClass: "text-[#18181B]",
    },
    {
      id: "profit",
      label: netProfit < 0 ? "Pérdida" : "Ganancia",
      amount: netProfit,
      percent:
        salePrice > 0
          ? Math.round((netProfit / salePrice) * 10000) / 100
          : 0,
      dotClass: breakdown.isProfitable ? "bg-emerald-500" : "bg-red-500",
      barClass: breakdown.isProfitable ? "bg-emerald-500" : "bg-red-500",
      valueClass: breakdown.isProfitable
        ? "text-emerald-700"
        : "text-red-600",
    },
  ] as const;

  if (variant === "compact") {
    return (
      <div className="mt-3.5 space-y-2 rounded-xl bg-[#F8F9FA] p-3">
        {/* Barra horizontal apilada (100% del precio de venta) */}
        <div
          role="img"
          aria-label={`Distribución del precio: Costo ${costPct}%, Comisión ${commissionPct}%, Ganancia ${breakdown.netMarginPercent}%`}
          className="flex h-2.5 w-full overflow-hidden rounded-full bg-zinc-200"
        >
          {costWidth > 0 && (
            <div
              className="h-full bg-zinc-700 transition-all duration-300"
              style={{ width: `${costWidth}%` }}
            />
          )}
          {commissionWidth > 0 && (
            <div
              className="h-full bg-amber-400 transition-all duration-300"
              style={{ width: `${commissionWidth}%` }}
            />
          )}
          {profitWidth > 0 && (
            <div
              className="h-full bg-emerald-500 transition-all duration-300"
              style={{ width: `${profitWidth}%` }}
            />
          )}
          {netProfit < 0 && (
            <div className="h-full w-full bg-red-500/80 transition-all duration-300" />
          )}
        </div>

        {/* Leyenda compacta con monto ($) y porcentaje (%) */}
        <div className="grid grid-cols-3 gap-1.5 text-xs">
          {rows.map((row) => (
            <div key={row.id} className="min-w-0">
              <div className="flex items-center gap-1 text-[#52525B]">
                <span
                  className={`h-2 w-2 shrink-0 rounded-full ${row.dotClass}`}
                />
                <span className="truncate font-semibold">{row.label}</span>
              </div>
              <p className={`tabular-nums mt-0.5 font-extrabold ${row.valueClass}`}>
                {financialCalculatorService.formatMXN(row.amount)}
              </p>
              <p className="tabular-nums text-[11px] font-bold text-[#71717A]">
                {row.percent}%
              </p>
            </div>
          ))}
        </div>
      </div>
    );
  }

  // Modo detallado para el formulario de creación / edición de producto
  return (
    <div className="rounded-2xl border border-[#FECDD8] bg-[#FFF9FA] p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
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

      {/* Barra horizontal apilada general */}
      <div
        role="img"
        aria-label={`Distribución del precio: Costo ${costPct}%, Comisión ${commissionPct}%, Ganancia ${breakdown.netMarginPercent}%`}
        className="mt-3 flex h-3 w-full overflow-hidden rounded-full bg-zinc-200/90"
      >
        {costWidth > 0 && (
          <div
            className="h-full bg-zinc-700 transition-all duration-300"
            style={{ width: `${costWidth}%` }}
          />
        )}
        {commissionWidth > 0 && (
          <div
            className="h-full bg-amber-400 transition-all duration-300"
            style={{ width: `${commissionWidth}%` }}
          />
        )}
        {profitWidth > 0 && (
          <div
            className="h-full bg-emerald-500 transition-all duration-300"
            style={{ width: `${profitWidth}%` }}
          />
        )}
        {netProfit < 0 && (
          <div className="h-full w-full bg-red-500/80 transition-all duration-300" />
        )}
      </div>

      {/* Columnas horizontales individuales con precio ($) y porcentaje (%) */}
      <div className="mt-3.5 space-y-2.5">
        {rows.map((row) => {
          const fillWidth = Math.min(100, Math.max(0, Math.abs(row.percent)));
          return (
            <div key={row.id} className="space-y-1">
              <div className="flex items-center justify-between gap-2 text-xs sm:text-sm">
                <span className="inline-flex items-center gap-2 font-bold text-[#18181B]">
                  <span className={`h-2.5 w-2.5 rounded-full ${row.dotClass}`} />
                  {row.label}
                </span>
                <span className="tabular-nums flex items-center gap-1.5">
                  <strong className={`font-extrabold ${row.valueClass}`}>
                    {financialCalculatorService.formatMXN(row.amount)}
                  </strong>
                  <span className="rounded-md bg-white px-1.5 py-0.5 text-xs font-bold text-[#52525B] ring-1 ring-[#E4E4E7]">
                    {row.percent}%
                  </span>
                </span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-white ring-1 ring-[#E4E4E7]/80">
                <div
                  className={`h-full rounded-full transition-all duration-300 ${row.barClass}`}
                  style={{ width: `${fillWidth}%` }}
                />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
