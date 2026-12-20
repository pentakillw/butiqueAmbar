"use client";

import { Calculator } from "lucide-react";
import type { ProductFinancialBreakdown } from "@/domain/types/product.types";
import { financialCalculatorService } from "@/services/financial-calculator.service";

interface ProductProfitChartProps {
  readonly breakdown: ProductFinancialBreakdown;
  readonly variant?: "compact" | "detailed";
  readonly showLegend?: boolean;
}

export function ProductProfitLegend() {
  return (
    <div
      aria-label="Referencia de colores de rentabilidad"
      className="inline-flex flex-wrap items-center gap-3 rounded-full border border-[#E4E4E7] bg-white px-3.5 py-1.5 text-xs font-semibold text-[#52525B]"
    >
      <span className="inline-flex items-center gap-1.5">
        <span className="h-2.5 w-2.5 rounded-full bg-[#27272A]" />
        <span>Costo</span>
      </span>
      <span className="inline-flex items-center gap-1.5">
        <span className="h-2.5 w-2.5 rounded-full bg-amber-400" />
        <span>Comisión</span>
      </span>
      <span className="inline-flex items-center gap-1.5">
        <span className="h-2.5 w-2.5 rounded-full bg-emerald-600" />
        <span>Ganancia</span>
      </span>
    </div>
  );
}

function clampPercent(value: number): number {
  if (!Number.isFinite(value) || value <= 0) return 0;
  return Math.min(100, Math.round(value * 100) / 100);
}

function formatCompactMoney(amount: number): string {
  const rounded = Math.round(amount * 100) / 100;
  const hasCents = Math.abs(rounded % 1) > 0.001;
  return new Intl.NumberFormat("es-MX", {
    style: "currency",
    currency: "MXN",
    minimumFractionDigits: hasCents ? 2 : 0,
    maximumFractionDigits: hasCents ? 2 : 0,
  }).format(rounded);
}

function formatCompactPercent(pct: number): string {
  const rounded = Math.round(pct * 10) / 10;
  return `${Number.isInteger(rounded) ? rounded : rounded.toFixed(1)}%`;
}

/**
 * Gráfica de UNA sola barra horizontal apilada con los valores ($ y %)
 * directamente dentro de cada segmento de color y una micro-leyenda minimalista.
 */
export function ProductProfitChart({
  breakdown,
  variant = "compact",
  showLegend = true,
}: ProductProfitChartProps) {
  const salePrice = Math.max(0, Number(breakdown.salePrice) || 0);
  const costPrice = Math.max(0, Number(breakdown.costPrice) || 0);
  const commission = Math.max(0, Number(breakdown.commissionAmount) || 0);
  const netProfit = Number(breakdown.netProfit) || 0;

  const base = salePrice > 0 ? salePrice : costPrice + commission;

  const costPct = base > 0 ? clampPercent((costPrice / base) * 100) : 0;
  const commissionPct = base > 0 ? clampPercent((commission / base) * 100) : 0;
  const isLoss = netProfit < 0;

  const segments = [
    {
      id: "cost",
      label: "Costo",
      amount: costPrice,
      percent: costPct,
      bgClass: "bg-[#27272A] text-white",
      subTextClass: "text-zinc-300",
      dotClass: "bg-[#27272A]",
      visible: costPrice > 0,
    },
    {
      id: "commission",
      label: "Comisión",
      amount: commission,
      percent: commissionPct,
      bgClass: "bg-amber-400 text-[#18181B]",
      subTextClass: "text-[#18181B]/75",
      dotClass: "bg-amber-400",
      visible: commission > 0,
    },
    {
      id: "profit",
      label: isLoss ? "Pérdida" : "Ganancia",
      amount: netProfit,
      percent:
        salePrice > 0 ? Math.round((netProfit / salePrice) * 10000) / 100 : 0,
      bgClass: isLoss
        ? "bg-red-600 text-white"
        : "bg-emerald-600 text-white",
      subTextClass: isLoss ? "text-red-100" : "text-emerald-100",
      dotClass: isLoss ? "bg-red-600" : "bg-emerald-600",
      visible: netProfit !== 0,
    },
  ];

  const activeSegments = segments.filter((s) => s.visible);
  const totalWeight = activeSegments.reduce(
    (acc, s) => acc + Math.max(1, Math.abs(s.percent)),
    0
  );

  const renderSingleStackedBar = (isDetailed: boolean) => (
    <div className="space-y-1.5">
      <div
        role="img"
        aria-label={`Distribución del precio: Costo ${financialCalculatorService.formatMXN(costPrice)} (${costPct}%), Comisión ${financialCalculatorService.formatMXN(commission)} (${commissionPct}%), ${isLoss ? "Pérdida" : "Ganancia"} ${financialCalculatorService.formatMXN(netProfit)} (${breakdown.netMarginPercent}%)`}
        className={`flex w-full overflow-hidden rounded-xl bg-zinc-200 ${
          isDetailed ? "h-12" : "h-11"
        }`}
      >
        {activeSegments.length === 0 ? (
          <div className="flex h-full w-full items-center justify-center text-xs font-semibold text-[#52525B]">
            Ingresa costo y precio de venta
          </div>
        ) : (
          activeSegments.map((seg) => {
            const weight =
              totalWeight > 0
                ? (Math.max(1, Math.abs(seg.percent)) / totalWeight) * 100
                : 100 / activeSegments.length;

            return (
              <div
                key={seg.id}
                title={`${seg.label}: ${financialCalculatorService.formatMXN(seg.amount)} (${seg.percent}%)`}
                style={{
                  flexGrow: Math.max(1, Math.round(weight)),
                  flexBasis: `${weight}%`,
                }}
                className={`flex h-full min-w-[56px] flex-col items-center justify-center px-1.5 leading-tight transition-all duration-300 ${seg.bgClass}`}
              >
                <span className="tabular-nums truncate text-xs font-extrabold">
                  {formatCompactMoney(seg.amount)}
                </span>
                <span
                  className={`tabular-nums truncate text-[10px] font-bold ${seg.subTextClass}`}
                >
                  {formatCompactPercent(seg.percent)}
                </span>
              </div>
            );
          })
        )}
      </div>

      {/* Micro-leyenda limpia de 1 sola línea (opcional) */}
      {showLegend && (
        <div className="flex flex-wrap items-center justify-between gap-2 px-0.5 text-[11px] font-semibold text-[#52525B]">
          <div className="flex flex-wrap items-center gap-3">
            {segments.map((seg) => (
              <span key={seg.id} className="inline-flex items-center gap-1.5">
                <span
                  className={`h-2 w-2 shrink-0 rounded-full ${seg.dotClass}`}
                />
                <span>{seg.label}</span>
              </span>
            ))}
          </div>
          {isDetailed && (
            <span className="tabular-nums font-bold text-[#18181B]">
              Margen: {breakdown.netMarginPercent}%
            </span>
          )}
        </div>
      )}
    </div>
  );

  if (variant === "compact") {
    return <div className="mt-3">{renderSingleStackedBar(false)}</div>;
  }

  return (
    <div className="rounded-2xl border border-[#FECDD8] bg-[#FFF9FA] p-3.5 sm:p-4">
      <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-[#E11D62]">
          <Calculator className="h-4 w-4 shrink-0" />
          <span>Rentabilidad por prenda</span>
        </div>

        <div className="flex items-center gap-2 text-xs">
          <span className="tabular-nums rounded-full bg-white px-2.5 py-0.5 font-bold text-[#18181B] ring-1 ring-[#E4E4E7]">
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
          <span className="tabular-nums rounded-full bg-[#18181B] px-2.5 py-0.5 font-extrabold text-white">
            {financialCalculatorService.formatMXN(salePrice)}
          </span>
        </div>
      </div>

      {renderSingleStackedBar(true)}
    </div>
  );
}
