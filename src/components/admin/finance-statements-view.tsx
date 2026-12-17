"use client";

import {
  ArrowDownRight,
  ArrowUpRight,
  Landmark,
  Scale,
  TrendingUp,
} from "lucide-react";
import { useMemo, useState } from "react";
import { FinanceTooltip } from "@/components/admin/finance-tooltip";
import { Badge } from "@/components/ui/badge";
import type { Order } from "@/domain/types/order.types";
import type {
  CashMovement,
  CashMovementCategory,
  FinancePeriod,
  PosSale,
} from "@/domain/types/pos.types";
import type { Product } from "@/domain/types/product.types";
import {
  CASH_MOVEMENT_CATEGORY_LABELS,
  financeStatementService,
} from "@/services/finance-statement.service";
import { financialCalculatorService } from "@/services/financial-calculator.service";

interface FinanceStatementsViewProps {
  readonly products: readonly Product[];
  readonly orders: readonly Order[];
  readonly posSales: readonly PosSale[];
  readonly cashMovements: readonly CashMovement[];
}

const PERIOD_OPTIONS: readonly { id: FinancePeriod; label: string }[] = [
  { id: "today", label: "Hoy" },
  { id: "week", label: "7 días" },
  { id: "month", label: "Este mes" },
  { id: "year", label: "Este año" },
  { id: "all", label: "Todo" },
];

export function FinanceStatementsView({
  products,
  orders,
  posSales,
  cashMovements,
}: FinanceStatementsViewProps) {
  const [activeReport, setActiveReport] = useState<"resultados" | "balance">(
    "resultados"
  );
  const [period, setPeriod] = useState<FinancePeriod>("month");

  const incomeStatement = useMemo(
    () =>
      financeStatementService.buildIncomeStatement({
        orders,
        posSales,
        cashMovements,
        period,
      }),
    [orders, posSales, cashMovements, period]
  );

  const balanceSheet = useMemo(
    () =>
      financeStatementService.buildBalanceSheet({
        products,
        orders,
        posSales,
        cashMovements,
      }),
    [products, orders, posSales, cashMovements]
  );

  const fmt = (value: number) => financialCalculatorService.formatMXN(value);

  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#E11D62]">
          Finanzas Fáciles de Entender
        </p>
        <h1 className="mt-1 text-2xl font-extrabold text-[#18181B] sm:text-3xl">
          Balance y Estado de Resultados
        </h1>
        <p className="mt-1 text-xs text-[#52525B]">
          Toca cualquier ícono <strong>(?)</strong> en rosa para leer una
          explicación sencilla con ejemplo práctico.
        </p>
      </div>

      {/* Selector entre Estado de Resultados y Balance General */}
      <div className="grid grid-cols-2 gap-2 rounded-xl border border-[#E4E4E7] bg-white p-1.5">
        <button
          type="button"
          onClick={() => setActiveReport("resultados")}
          className={`flex items-center justify-center gap-2 rounded-lg py-3 text-xs font-extrabold transition-all ${
            activeReport === "resultados"
              ? "bg-[#E11D62] text-white shadow-xs"
              : "text-[#52525B] hover:bg-[#F8F9FA]"
          }`}
        >
          <TrendingUp className="h-4 w-4" />
          <span>Estado de Resultados</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveReport("balance")}
          className={`flex items-center justify-center gap-2 rounded-lg py-3 text-xs font-extrabold transition-all ${
            activeReport === "balance"
              ? "bg-[#E11D62] text-white shadow-xs"
              : "text-[#52525B] hover:bg-[#F8F9FA]"
          }`}
        >
          <Scale className="h-4 w-4" />
          <span>Balance General</span>
        </button>
      </div>

      {/* REPORTE 1: ESTADO DE RESULTADOS */}
      {activeReport === "resultados" && (
        <div className="space-y-5">
          {/* Filtro de periodo móvil */}
          <div className="no-scrollbar flex gap-1.5 overflow-x-auto pb-1">
            {PERIOD_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setPeriod(opt.id)}
                className={`shrink-0 rounded-lg px-4 py-2 text-xs font-bold transition-colors ${
                  period === opt.id
                    ? "bg-[#18181B] text-white"
                    : "border border-[#E4E4E7] bg-white text-[#52525B]"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {/* Tarjeta principal de Ganancia Neta Real */}
          <div
            className={`rounded-2xl border p-6 shadow-xs ${
              incomeStatement.netIncome >= 0
                ? "border-emerald-200 bg-emerald-50/70"
                : "border-red-200 bg-red-50/70"
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="text-xs font-extrabold uppercase tracking-wider text-[#18181B]">
                  Utilidad Neta Real (Tu ganancia libre)
                </span>
                <FinanceTooltip
                  title="¿Qué es la Utilidad Neta Real?"
                  explanation="Es el dinero que realmente ganaste y queda libre para ti después de restar lo que te costó la mercancía, los pagos de servicios/gastos y las comisiones de tus vendedoras."
                  example="Si vendiste $10,000, la ropa te costó $4,500, pagaste $1,500 de luz/renta y $500 de comisiones, tu Utilidad Neta Real es $3,500."
                />
              </div>
              <Badge
                variant={incomeStatement.netIncome >= 0 ? "success" : "danger"}
              >
                {incomeStatement.netMarginPercent}% margen
              </Badge>
            </div>

            <p
              className={`mt-3 text-3xl font-extrabold sm:text-4xl ${
                incomeStatement.netIncome >= 0
                  ? "text-emerald-700"
                  : "text-red-700"
              }`}
            >
              {fmt(incomeStatement.netIncome)}
            </p>
            <p className="mt-1 text-xs text-[#52525B]">
              {incomeStatement.netIncome >= 0
                ? "Tu boutique generó ganancias positivas en este periodo."
                : "Tus gastos y costos superaron las ventas cobradas en este periodo."}
            </p>
          </div>

          {/* Desglose paso a paso muy visual */}
          <div className="divide-y divide-[#F4F4F5] rounded-2xl border border-[#E4E4E7] bg-white p-5 shadow-xs sm:p-6">
            {/* 1. Ingresos */}
            <div className="flex items-center justify-between gap-3 py-4 first:pt-0">
              <div className="flex items-center gap-2">
                <ArrowUpRight className="h-4 w-4 text-emerald-600" />
                <div>
                  <div className="flex items-center gap-1.5">
                    <span className="text-sm font-bold text-[#18181B]">
                      (+) Ingresos Totales por Ventas
                    </span>
                    <FinanceTooltip
                      title="Ingresos por Ventas"
                      explanation="Es todo el dinero que entró por ventas confirmadas en tu tienda web más lo cobrado en tu Punto de Venta (contado y abonos de apartados)."
                      example="Si hoy cobraste $2,000 en mostrador y $800 de un pedido web, tus ingresos son $2,800."
                    />
                  </div>
                  <p className="text-[11px] text-[#52525B]">
                    Web: {fmt(incomeStatement.webSalesRevenue)} · POS:{" "}
                    {fmt(incomeStatement.posSalesRevenue)}
                  </p>
                </div>
              </div>
              <span className="text-base font-extrabold text-emerald-700">
                {fmt(incomeStatement.totalRevenue)}
              </span>
            </div>

            {/* 2. Costo de mercancía */}
            <div className="flex items-center justify-between gap-3 py-4">
              <div className="flex items-center gap-2">
                <ArrowDownRight className="h-4 w-4 text-red-500" />
                <div className="flex items-center gap-1.5">
                  <span className="text-sm font-semibold text-[#18181B]">
                    (-) Costo de Mercancía Vendida
                  </span>
                  <FinanceTooltip
                    title="Costo de Mercancía Vendida"
                    explanation="Es lo que tú pagaste a tus proveedores únicamente por las piezas que ya vendiste en este periodo (no cuenta lo que sigue guardado en bodega)."
                    example="Si vendiste 2 vestidos en $1,000 c/u y a ti te costaron $450 c/u, tu costo de venta es $900."
                  />
                </div>
              </div>
              <span className="text-sm font-bold text-red-600">
                -{fmt(incomeStatement.costOfGoodsSold)}
              </span>
            </div>

            {/* 3. Utilidad Bruta */}
            <div className="flex items-center justify-between gap-3 bg-[#F8F9FA] px-3 py-4">
              <div className="flex items-center gap-1.5">
                <span className="text-sm font-extrabold text-[#18181B]">
                  (=) Utilidad Bruta ({incomeStatement.grossMarginPercent}%)
                </span>
                <FinanceTooltip
                  title="Utilidad Bruta"
                  explanation="Es la ganancia directa que deja tu mercancía antes de pagar renta, luz, internet, insumos o comisiones. Te indica si tus precios de venta son buenos."
                  example="Un margen bruto arriba del 45% en boutique femenina se considera muy saludable."
                />
              </div>
              <span className="text-base font-extrabold text-[#18181B]">
                {fmt(incomeStatement.grossProfit)}
              </span>
            </div>

            {/* 4. Gastos operativos y servicios */}
            <div className="py-4">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <ArrowDownRight className="h-4 w-4 text-red-500" />
                  <div className="flex items-center gap-1.5">
                    <span className="text-sm font-semibold text-[#18181B]">
                      (-) Gastos y Pagos de Servicios
                    </span>
                    <FinanceTooltip
                      title="Gastos Operativos y Servicios"
                      explanation="Todo el dinero que salió de la caja o cuenta para mantener operando la boutique: luz, agua, internet, renta, bolsas, limpieza, etc."
                      example="Los retiros personales del dueño no se suman aquí como gasto del local."
                    />
                  </div>
                </div>
                <span className="text-sm font-bold text-red-600">
                  -{fmt(incomeStatement.operatingExpenses)}
                </span>
              </div>

              {/* Desglose por categoría de gasto */}
              <div className="mt-3 grid grid-cols-1 gap-1.5 pl-6 text-xs text-[#52525B] sm:grid-cols-2">
                {(
                  Object.keys(
                    CASH_MOVEMENT_CATEGORY_LABELS
                  ) as CashMovementCategory[]
                )
                  .filter(
                    (cat) =>
                      cat !== "retiro_efectivo" &&
                      incomeStatement.expensesByCategory[cat] > 0
                  )
                  .map((cat) => (
                    <div key={cat} className="flex justify-between pr-2">
                      <span>{CASH_MOVEMENT_CATEGORY_LABELS[cat]}</span>
                      <strong>
                        {fmt(incomeStatement.expensesByCategory[cat])}
                      </strong>
                    </div>
                  ))}
              </div>
            </div>

            {/* 5. Comisiones */}
            <div className="flex items-center justify-between gap-3 py-4 last:pb-0">
              <div className="flex items-center gap-2">
                <ArrowDownRight className="h-4 w-4 text-red-500" />
                <div className="flex items-center gap-1.5">
                  <span className="text-sm font-semibold text-[#18181B]">
                    (-) Comisiones de Vendedoras
                  </span>
                  <FinanceTooltip
                    title="Comisiones"
                    explanation="Es el porcentaje o monto fijo por prenda que corresponde pagar a tus vendedoras o colaboradoras por las ventas de este periodo."
                  />
                </div>
              </div>
              <span className="text-sm font-bold text-red-600">
                -{fmt(incomeStatement.commissionsExpense)}
              </span>
            </div>
          </div>
        </div>
      )}

      {/* REPORTE 2: BALANCE GENERAL SIMPLIFICADO */}
      {activeReport === "balance" && (
        <div className="space-y-5">
          {/* Patrimonio Neto */}
          <div className="rounded-2xl bg-[#18181B] p-6 text-white shadow-lg">
            <div className="flex items-center gap-2">
              <Landmark className="h-5 w-5 text-[#FF2E5B]" />
              <span className="text-xs font-extrabold uppercase tracking-wider text-zinc-300">
                Patrimonio Neto (Valor real de tu negocio hoy)
              </span>
              <FinanceTooltip
                title="¿Qué es el Patrimonio Neto?"
                explanation="Es el valor real que te pertenece hoy si juntaras todo tu dinero, toda tu mercancía y lo que te deben de apartados, menos lo que debes pagar."
                example="Patrimonio = Todo lo que tienes (Activos) menos todo lo que debes (Pasivos)."
              />
            </div>
            <p className="mt-3 text-3xl font-extrabold text-white sm:text-4xl">
              {fmt(balanceSheet.ownerEquity)}
            </p>
            <p className="mt-1 text-xs text-zinc-400">
              Activos totales ({fmt(balanceSheet.totalAssets)}) − Pasivos (
              {fmt(balanceSheet.totalLiabilities)})
            </p>
          </div>

          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            {/* ACTIVOS: LO QUE TIENES */}
            <section className="rounded-2xl border border-[#E4E4E7] bg-white p-5 shadow-xs sm:p-6">
              <div className="mb-4 flex items-center justify-between border-b border-[#F4F4F5] pb-3">
                <div className="flex items-center gap-2">
                  <h2 className="text-lg font-extrabold text-[#18181B]">
                    Activos (Lo que tienes)
                  </h2>
                  <FinanceTooltip
                    title="¿Qué son los Activos?"
                    explanation="Es todo lo de valor que tiene tu boutique hoy: dinero disponible, ropa/joyería en stock lista para venderse y dinero que tus clientas te deben por apartados."
                  />
                </div>
                <span className="text-base font-extrabold text-emerald-700">
                  {fmt(balanceSheet.totalAssets)}
                </span>
              </div>

              <div className="space-y-4 text-sm">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <span className="font-semibold text-[#18181B]">
                      Efectivo y Bancos (flujo acumulado)
                    </span>
                    <FinanceTooltip
                      title="Efectivo y Bancos"
                      explanation="Es el saldo estimado de dinero cobrado por ventas menos todas las salidas y gastos registrados en el sistema."
                    />
                  </div>
                  <strong className="text-[#18181B]">
                    {fmt(balanceSheet.cashAndBankBalance)}
                  </strong>
                </div>

                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <span className="font-semibold text-[#18181B]">
                      Mercancía en Inventario (al costo)
                    </span>
                    <FinanceTooltip
                      title="Valor de Inventario"
                      explanation="Es el dinero invertido que tienes hoy convertido en productos disponibles en tienda (stock actual multiplicado por su costo de compra)."
                    />
                  </div>
                  <strong className="text-[#18181B]">
                    {fmt(balanceSheet.inventoryAssetValue)}
                  </strong>
                </div>

                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <span className="font-semibold text-[#18181B]">
                      Cuentas por Cobrar (Apartados)
                    </span>
                    <FinanceTooltip
                      title="Cuentas por Cobrar"
                      explanation="Es el dinero que tus clientas aún te faltan por liquidar de sus apartados activos. Cuando abonen, pasa a Efectivo/Bancos."
                    />
                  </div>
                  <strong className="text-[#E11D62]">
                    {fmt(balanceSheet.accountsReceivableLayaways)}
                  </strong>
                </div>
              </div>
            </section>

            {/* PASIVOS: LO QUE DEBES */}
            <section className="rounded-2xl border border-[#E4E4E7] bg-white p-5 shadow-xs sm:p-6">
              <div className="mb-4 flex items-center justify-between border-b border-[#F4F4F5] pb-3">
                <div className="flex items-center gap-2">
                  <h2 className="text-lg font-extrabold text-[#18181B]">
                    Pasivos (Compromisos por pagar)
                  </h2>
                  <FinanceTooltip
                    title="¿Qué son los Pasivos?"
                    explanation="Es el dinero que el negocio tiene comprometido por pagar a otras personas, como comisiones generadas por vendedoras."
                  />
                </div>
                <span className="text-base font-extrabold text-red-600">
                  {fmt(balanceSheet.totalLiabilities)}
                </span>
              </div>

              <div className="space-y-4 text-sm">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <span className="font-semibold text-[#18181B]">
                      Comisiones generadas acumuladas
                    </span>
                    <FinanceTooltip
                      title="Comisiones acumuladas"
                      explanation="Total de comisiones correspondientes a las ventas confirmadas en web y punto de venta."
                    />
                  </div>
                  <strong className="text-red-600">
                    {fmt(balanceSheet.pendingCommissionsLiability)}
                  </strong>
                </div>
              </div>
            </section>
          </div>
        </div>
      )}
    </div>
  );
}
