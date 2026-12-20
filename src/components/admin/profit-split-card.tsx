"use client";

import { PiggyBank, RefreshCcw, Users } from "lucide-react";
import { financialCalculatorService } from "@/services/financial-calculator.service";

export interface ProfitSplitSummary {
  readonly revenue: number;
  readonly costToReinvest: number;
  readonly expenses: number;
  readonly netProfit: number;
  readonly sharePartner1: number;
  readonly sharePartner2: number;
  readonly shareCompanyFund: number;
  readonly totalToReinvest: number;
}

export function computeProfitSplit(params: {
  readonly revenue: number;
  readonly costToReinvest: number;
  readonly expenses?: number;
}): ProfitSplitSummary {
  const round2 = (n: number) => financialCalculatorService.roundCurrency(n);
  const revenue = round2(Math.max(0, params.revenue));
  const costToReinvest = round2(Math.max(0, params.costToReinvest));
  const expenses = round2(Math.max(0, params.expenses ?? 0));

  const rawNet = round2(revenue - costToReinvest - expenses);
  const netProfit = rawNet;

  if (rawNet <= 0) {
    return {
      revenue,
      costToReinvest,
      expenses,
      netProfit,
      sharePartner1: 0,
      sharePartner2: 0,
      shareCompanyFund: 0,
      totalToReinvest: costToReinvest,
    };
  }

  const oneThird = round2(rawNet / 3);
  const sharePartner1 = oneThird;
  const sharePartner2 = oneThird;
  // Ajuste exacto al centavo en el Fondo Empresa para que la suma de las 3 partes sea 100% exacta
  const shareCompanyFund = round2(rawNet - sharePartner1 - sharePartner2);
  const totalToReinvest = round2(costToReinvest + shareCompanyFund);

  return {
    revenue,
    costToReinvest,
    expenses,
    netProfit,
    sharePartner1,
    sharePartner2,
    shareCompanyFund,
    totalToReinvest,
  };
}

interface ProfitSplitCardProps {
  readonly title: string;
  readonly subtitle?: string;
  readonly summary: ProfitSplitSummary;
  readonly unlinkedQuickItemsCount?: number;
}

export function ProfitSplitCard({
  title,
  subtitle,
  summary,
  unlinkedQuickItemsCount = 0,
}: ProfitSplitCardProps) {
  const fmt = (n: number) => financialCalculatorService.formatMXN(n);

  const base = summary.revenue > 0 ? summary.revenue : 1;
  const costPct =
    summary.revenue > 0
      ? Math.min(100, Math.round((summary.costToReinvest / base) * 100))
      : 0;
  const profitPct =
    summary.revenue > 0 && summary.netProfit > 0
      ? Math.min(100, Math.round((summary.netProfit / base) * 100))
      : 0;

  return (
    <section
      aria-label={title}
      className="rounded-2xl border border-[#E4E4E7] bg-white p-4 shadow-xs sm:p-5"
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="flex items-center gap-2 text-sm font-extrabold text-[#18181B] sm:text-base">
            <Users className="h-4 w-4 text-[#E11D62]" />
            <span>{title}</span>
          </h3>
          {subtitle && (
            <p className="mt-0.5 text-xs text-[#52525B]">{subtitle}</p>
          )}
        </div>

        <span className="tabular-nums rounded-full bg-[#FFF0F4] px-3 py-1 text-xs font-extrabold text-[#E11D62]">
          Cobrado: {fmt(summary.revenue)}
        </span>
      </div>

      {/* Recuperación de inversión vs Ganancia libre */}
      <div className="mt-3.5 grid grid-cols-2 gap-2.5">
        <div className="rounded-xl bg-[#27272A] p-3 text-white">
          <div className="flex items-center gap-1.5 text-[11px] font-bold text-zinc-300">
            <RefreshCcw className="h-3.5 w-3.5 text-zinc-300" />
            <span>Inversión a reponer</span>
          </div>
          <p className="tabular-nums mt-1 text-lg font-extrabold">
            {fmt(summary.costToReinvest)}
          </p>
          <p className="text-[11px] text-zinc-400">
            {costPct}% · Para resurtir mercancía
          </p>
        </div>

        <div
          className={`rounded-xl p-3 ${
            summary.netProfit >= 0
              ? "bg-emerald-600 text-white"
              : "bg-red-600 text-white"
          }`}
        >
          <div className="flex items-center gap-1.5 text-[11px] font-bold text-white/90">
            <PiggyBank className="h-3.5 w-3.5" />
            <span>Ganancia a repartir (÷ 3)</span>
          </div>
          <p className="tabular-nums mt-1 text-lg font-extrabold">
            {fmt(summary.netProfit)}
          </p>
          <p className="text-[11px] text-white/85">
            {summary.expenses > 0
              ? `Ya descontando ${fmt(summary.expenses)} de gastos`
              : `${profitPct}% utilidad neta`}
          </p>
        </div>
      </div>

      {/* 3 Partes iguales */}
      <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-3">
        <div className="flex items-center justify-between rounded-xl border border-[#E4E4E7] bg-[#F8F9FA] px-3.5 py-2.5 sm:flex-col sm:items-start">
          <span className="text-xs font-bold text-[#52525B]">
            1. Socia 1 (1/3)
          </span>
          <strong className="tabular-nums text-base font-extrabold text-emerald-700 sm:mt-0.5">
            {fmt(summary.sharePartner1)}
          </strong>
        </div>

        <div className="flex items-center justify-between rounded-xl border border-[#E4E4E7] bg-[#F8F9FA] px-3.5 py-2.5 sm:flex-col sm:items-start">
          <span className="text-xs font-bold text-[#52525B]">
            2. Socia 2 (1/3)
          </span>
          <strong className="tabular-nums text-base font-extrabold text-emerald-700 sm:mt-0.5">
            {fmt(summary.sharePartner2)}
          </strong>
        </div>

        <div className="flex items-center justify-between rounded-xl border border-[#FECDD8] bg-[#FFF0F4]/70 px-3.5 py-2.5 sm:flex-col sm:items-start">
          <span className="text-xs font-bold text-[#E11D62]">
            3. Fondo Empresa (1/3)
          </span>
          <strong className="tabular-nums text-base font-extrabold text-[#18181B] sm:mt-0.5">
            {fmt(summary.shareCompanyFund)}
          </strong>
        </div>
      </div>

      {/* Total que se queda en la boutique para crecer */}
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-zinc-100 px-3.5 py-2 text-xs text-[#52525B]">
        <span>
          Total para guardar en boutique{" "}
          <strong className="text-[#18181B]">(Inversión + Fondo)</strong>:
        </span>
        <strong className="tabular-nums text-sm font-extrabold text-[#18181B]">
          {fmt(summary.totalToReinvest)}
        </strong>
      </div>

      {unlinkedQuickItemsCount > 0 && (
        <p className="mt-2 text-[11px] font-medium text-amber-800">
          * Hay {unlinkedQuickItemsCount}{" "}
          {unlinkedQuickItemsCount === 1
            ? "cobro rápido sin artículo asociado"
            : "cobros rápidos sin artículo asociado"}
          ; su inversión se ajustará al asociarlos.
        </p>
      )}
    </section>
  );
}
