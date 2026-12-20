"use client";

import { PiggyBank, Receipt, RefreshCcw, Users } from "lucide-react";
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

/**
 * Ecuación contable exacta (cuadra siempre al centavo):
 *   Ganancia Neta = Cobrado - Inversión (Costo) - Gastos Operativos
 *   Si Ganancia Neta > 0:
 *     Socia 1 + Socia 2 + Fondo Empresa = Ganancia Neta
 *     Inversión + Gastos + Socia 1 + Socia 2 + Fondo Empresa = Cobrado
 */
export function computeProfitSplit(params: {
  readonly revenue: number;
  readonly costToReinvest: number;
  readonly expenses?: number;
}): ProfitSplitSummary {
  const round2 = (n: number) => financialCalculatorService.roundCurrency(n);
  const revenue = round2(Math.max(0, params.revenue));
  const costToReinvest = round2(Math.max(0, params.costToReinvest));
  const expenses = round2(Math.max(0, params.expenses ?? 0));

  const netProfit = round2(revenue - costToReinvest - expenses);

  if (netProfit <= 0) {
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

  // División exacta en centavos (sin errores de punto flotante)
  const totalCents = Math.round(netProfit * 100);
  const baseShareCents = Math.floor(totalCents / 3);
  const remainderCents = totalCents - baseShareCents * 3;

  const sharePartner1 = baseShareCents / 100;
  const sharePartner2 = baseShareCents / 100;
  // Si sobran 1 o 2 centavos, se quedan en el Fondo Empresa para que la suma sea 100% exacta
  const shareCompanyFund = (baseShareCents + remainderCents) / 100;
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
      ? Math.round((summary.costToReinvest / base) * 1000) / 10
      : 0;
  const expensesPct =
    summary.revenue > 0
      ? Math.round((summary.expenses / base) * 1000) / 10
      : 0;
  const profitPct =
    summary.revenue > 0
      ? Math.round((summary.netProfit / base) * 1000) / 10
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

      {/* Ecuación completa visible: Inversión + Gastos + Ganancia = Cobrado */}
      <div className="mt-3.5 grid grid-cols-1 gap-2 sm:grid-cols-3">
        <div className="rounded-xl bg-[#27272A] p-3 text-white">
          <div className="flex items-center justify-between gap-1 text-[11px] font-bold text-zinc-300">
            <span className="inline-flex items-center gap-1.5">
              <RefreshCcw className="h-3.5 w-3.5" />
              <span>Inversión (Costo)</span>
            </span>
            <span className="tabular-nums text-zinc-400">{costPct}%</span>
          </div>
          <p className="tabular-nums mt-1 text-lg font-extrabold">
            {fmt(summary.costToReinvest)}
          </p>
          <p className="text-[11px] text-zinc-400">Se aparta para resurtir</p>
        </div>

        <div className="rounded-xl border border-red-200 bg-red-50/80 p-3 text-red-900">
          <div className="flex items-center justify-between gap-1 text-[11px] font-bold text-red-700">
            <span className="inline-flex items-center gap-1.5">
              <Receipt className="h-3.5 w-3.5" />
              <span>Gastos</span>
            </span>
            <span className="tabular-nums text-red-600">{expensesPct}%</span>
          </div>
          <p className="tabular-nums mt-1 text-lg font-extrabold text-red-700">
            {fmt(summary.expenses)}
          </p>
          <p className="text-[11px] text-red-700/80">
            Servicios, insumos y pagos
          </p>
        </div>

        <div
          className={`rounded-xl p-3 text-white ${
            summary.netProfit >= 0 ? "bg-emerald-600" : "bg-red-600"
          }`}
        >
          <div className="flex items-center justify-between gap-1 text-[11px] font-bold text-white/90">
            <span className="inline-flex items-center gap-1.5">
              <PiggyBank className="h-3.5 w-3.5" />
              <span>Ganancia (÷ 3)</span>
            </span>
            <span className="tabular-nums text-white/85">{profitPct}%</span>
          </div>
          <p className="tabular-nums mt-1 text-lg font-extrabold">
            {fmt(summary.netProfit)}
          </p>
          <p className="text-[11px] text-white/85">
            {summary.netProfit >= 0
              ? "Utilidad neta a repartir"
              : "Gastos y costo superan cobro"}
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

      {/* Comprobación exacta de cuadre + Total a guardar en boutique */}
      <div className="mt-3 space-y-1.5 rounded-xl bg-zinc-100 px-3.5 py-2.5 text-xs text-[#52525B]">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span>
            Guardar en boutique{" "}
            <strong className="text-[#18181B]">(Inversión + Fondo)</strong>:
          </span>
          <strong className="tabular-nums text-sm font-extrabold text-[#18181B]">
            {fmt(summary.totalToReinvest)}
          </strong>
        </div>
        <p className="tabular-nums text-[11px] text-[#71717A]">
          Comprobación: {fmt(summary.costToReinvest)} (Inversión) +{" "}
          {fmt(summary.expenses)} (Gastos) + {fmt(summary.netProfit)}{" "}
          (Ganancia) = <strong>{fmt(summary.revenue)}</strong>
        </p>
      </div>

      {unlinkedQuickItemsCount > 0 && (
        <p className="mt-2 text-[11px] font-medium text-amber-800">
          * Hay {unlinkedQuickItemsCount}{" "}
          {unlinkedQuickItemsCount === 1
            ? "cobro rápido sin artículo asociado"
            : "cobros rápidos sin artículo asociado"}
          ; su inversión se actualizará al asociarlos.
        </p>
      )}
    </section>
  );
}
