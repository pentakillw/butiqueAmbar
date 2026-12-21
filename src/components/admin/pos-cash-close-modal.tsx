"use client";

import {
  AlertTriangle,
  ArrowLeft,
  Calculator,
  Check,
  CheckCircle2,
  ClipboardCopy,
  FileDown,
  Lock,
  Printer,
  ShieldCheck,
  Wallet,
} from "lucide-react";
import { useMemo, useState } from "react";
import {
  computeProfitSplit,
  ProfitSplitCard,
} from "@/components/admin/profit-split-card";
import { useStaffSession } from "@/components/admin/staff-session-context";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type {
  CashMovement,
  CashShift,
  PosSaleWithDetails,
} from "@/domain/types/pos.types";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { PosRepository } from "@/repositories/pos.repository";
import {
  buildCashCloseReportData,
  downloadCashClosePdf,
  printCashClosePdf,
} from "@/services/cash-close-pdf.service";
import { financialCalculatorService } from "@/services/financial-calculator.service";

export interface LiveShiftTotals {
  readonly cashSales: number;
  readonly transferSales: number;
  readonly cardSales: number;
  readonly cashExpenses: number;
  readonly operatingExpenses: number;
  readonly expectedCash: number;
  readonly salesCount: number;
  readonly totalSalesRevenue: number;
  readonly totalCostToReinvest: number;
  readonly unlinkedQuickItemsCount: number;
}

interface PosCashCloseModalProps {
  readonly openShift: CashShift;
  readonly totals: LiveShiftTotals;
  readonly sales?: readonly PosSaleWithDetails[];
  readonly movements?: readonly CashMovement[];
  readonly onClose: () => void;
  readonly onShiftClosed: (closedShift: CashShift) => void;
}

const MXN_DENOMINATIONS = [
  { value: 1000, label: "$1,000" },
  { value: 500, label: "$500" },
  { value: 200, label: "$200" },
  { value: 100, label: "$100" },
  { value: 50, label: "$50" },
  { value: 20, label: "$20" },
  { value: 10, label: "$10" },
  { value: 5, label: "$5" },
  { value: 2, label: "$2" },
  { value: 1, label: "$1" },
] as const;

export function PosCashCloseModal({
  openShift,
  totals,
  sales = [],
  movements = [],
  onClose,
  onShiftClosed,
}: PosCashCloseModalProps) {
  const { activeStaffName, activeBranch, requestAdminApproval } =
    useStaffSession();

  const [countedCashInput, setCountedCashInput] = useState("");
  const [useCounter, setUseCounter] = useState(false);
  const [billCounts, setBillCounts] = useState<Record<number, string>>({});
  const [closeNotes, setCloseNotes] = useState("");
  const [isClosing, setIsClosing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [closedReceipt, setClosedReceipt] = useState<CashShift | null>(null);
  const [copiedReceipt, setCopiedReceipt] = useState(false);

  const counterSum = useMemo(() => {
    let sum = 0;
    for (const denom of MXN_DENOMINATIONS) {
      const qty = Math.max(0, Number(billCounts[denom.value]) || 0);
      sum += denom.value * qty;
    }
    return financialCalculatorService.roundCurrency(sum);
  }, [billCounts]);

  const effectiveCountedCash = useCounter
    ? counterSum
    : countedCashInput.trim() === ""
      ? null
      : Math.max(0, Number(countedCashInput) || 0);

  const liveDifference = useMemo(() => {
    if (effectiveCountedCash === null) return null;
    return financialCalculatorService.roundCurrency(
      effectiveCountedCash - totals.expectedCash
    );
  }, [effectiveCountedCash, totals.expectedCash]);

  const shiftProfitSplit = useMemo(
    () =>
      computeProfitSplit({
        revenue: totals.totalSalesRevenue,
        costToReinvest: totals.totalCostToReinvest,
        expenses: totals.operatingExpenses,
      }),
    [
      totals.totalSalesRevenue,
      totals.totalCostToReinvest,
      totals.operatingExpenses,
    ]
  );

  const handleConfirmClose = () => {
    setErrorMsg(null);
    if (effectiveCountedCash === null) {
      setErrorMsg(
        "Ingresa cuánto efectivo contaste físicamente en la caja antes de cerrar."
      );
      return;
    }

    const diff = financialCalculatorService.roundCurrency(
      effectiveCountedCash - totals.expectedCash
    );
    const hasDiscrepancy = Math.abs(diff) > 0.009;

    requestAdminApproval({
      title: "Confirmar Corte y Cierre de Caja",
      description: hasDiscrepancy
        ? `Hay una diferencia de ${diff > 0 ? "+" : ""}${financialCalculatorService.formatMXN(diff)}. Por seguridad, indica el motivo para cerrar el turno.`
        : `Cuadre exacto por ${financialCalculatorService.formatMXN(effectiveCountedCash)}. Confirma para cerrar el turno de forma segura.`,
      requiredPermission: "can_close_shift",
      requireReason: hasDiscrepancy,
      onApproved: async (authorizedBy, reason) => {
        setIsClosing(true);
        try {
          const finalNotes = [
            closeNotes.trim(),
            hasDiscrepancy ? `Motivo diferencia: ${reason}` : "",
            `Cerrado/Autorizado por: ${authorizedBy}`,
          ]
            .filter(Boolean)
            .join(" | ");

          const supabase = createSupabaseBrowserClient();
          const posRepo = new PosRepository(supabase);
          const closed = await posRepo.closeShift(openShift.id, {
            expected_cash: totals.expectedCash,
            counted_cash: effectiveCountedCash,
            difference_amount: diff,
            total_cash_sales: totals.cashSales,
            total_transfer_sales: totals.transferSales,
            total_card_sales: totals.cardSales,
            total_cash_expenses: totals.cashExpenses,
            notes: finalNotes,
          });

          setClosedReceipt(closed);
          onShiftClosed(closed);
        } catch (err) {
          setErrorMsg(
            err instanceof Error
              ? err.message
              : "No se pudo cerrar el corte de caja."
          );
          throw err;
        } finally {
          setIsClosing(false);
        }
      },
    });
  };

  const handleCopySummary = async () => {
    if (!closedReceipt) return;
    const diff = Number(closedReceipt.difference_amount ?? 0);
    const diffLabel =
      diff === 0
        ? "CUADRADO ($0.00)"
        : diff > 0
          ? `SOBRANTE +${financialCalculatorService.formatMXN(diff)}`
          : `FALTANTE ${financialCalculatorService.formatMXN(diff)}`;

    const text = [
      `CORTE DE CAJA - Boutique Ámbar`,
      `Responsable: ${closedReceipt.staff_name}`,
      `Cerró: ${activeStaffName}`,
      `Fecha: ${new Date(closedReceipt.closed_at ?? Date.now()).toLocaleString("es-MX")}`,
      `-------------------------`,
      `Fondo inicial: ${financialCalculatorService.formatMXN(Number(closedReceipt.opening_cash))}`,
      `+ Ventas efectivo: ${financialCalculatorService.formatMXN(Number(closedReceipt.total_cash_sales))}`,
      `- Salidas efectivo: ${financialCalculatorService.formatMXN(Number(closedReceipt.total_cash_expenses))}`,
      `= Efectivo esperado: ${financialCalculatorService.formatMXN(Number(closedReceipt.expected_cash))}`,
      `Efectivo contado: ${financialCalculatorService.formatMXN(Number(closedReceipt.counted_cash ?? 0))}`,
      `Resultado: ${diffLabel}`,
      `-------------------------`,
      `Ventas tarjeta: ${financialCalculatorService.formatMXN(Number(closedReceipt.total_card_sales))}`,
      `Ventas transferencia: ${financialCalculatorService.formatMXN(Number(closedReceipt.total_transfer_sales))}`,
      `-------------------------`,
      `REPARTO DE GANANCIAS (÷ 3)`,
      `Total cobrado en turno: ${financialCalculatorService.formatMXN(shiftProfitSplit.revenue)}`,
      `- Inversión a reponer (Costo): ${financialCalculatorService.formatMXN(shiftProfitSplit.costToReinvest)}`,
      `- Gastos operativos: ${financialCalculatorService.formatMXN(shiftProfitSplit.expenses)}`,
      `= Ganancia neta a repartir: ${financialCalculatorService.formatMXN(shiftProfitSplit.netProfit)}`,
      `• Socia 1 (1/3): ${financialCalculatorService.formatMXN(shiftProfitSplit.sharePartner1)}`,
      `• Socia 2 (1/3): ${financialCalculatorService.formatMXN(shiftProfitSplit.sharePartner2)}`,
      `• Fondo Empresa (1/3): ${financialCalculatorService.formatMXN(shiftProfitSplit.shareCompanyFund)}`,
      `Total a guardar en boutique (Inversión + Fondo): ${financialCalculatorService.formatMXN(shiftProfitSplit.totalToReinvest)}`,
      closedReceipt.notes ? `Notas: ${closedReceipt.notes}` : "",
    ]
      .filter(Boolean)
      .join("\n");

    try {
      await navigator.clipboard.writeText(text);
      setCopiedReceipt(true);
      setTimeout(() => setCopiedReceipt(false), 2500);
    } catch {
      // Fallback silencioso si el navegador bloquea clipboard
    }
  };

  const buildClosedReport = () => {
    if (!closedReceipt) return null;
    const denominations = useCounter
      ? MXN_DENOMINATIONS.map((denom) => {
          const quantity = Math.max(0, Number(billCounts[denom.value]) || 0);
          return {
            value: denom.value,
            quantity,
            subtotal: financialCalculatorService.roundCurrency(
              denom.value * quantity
            ),
          };
        }).filter((d) => d.quantity > 0)
      : undefined;

    return buildCashCloseReportData({
      shift: closedReceipt,
      sales,
      movements,
      branch: activeBranch,
      denominations,
    });
  };

  const handleDownloadPdf = () => {
    const report = buildClosedReport();
    if (!report) return;
    downloadCashClosePdf(report);
  };

  const handlePrintPdf = () => {
    const report = buildClosedReport();
    if (!report) return;
    printCashClosePdf(report);
  };

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      {/* Encabezado de página con botón Volver */}
      <div className="flex flex-col gap-3">
        <button
          type="button"
          onClick={onClose}
          className="inline-flex w-fit items-center gap-2 rounded-full border border-[#E4E4E7] bg-white px-4 py-2 text-xs font-bold text-[#18181B] shadow-2xs transition-colors hover:border-[#E11D62] hover:text-[#E11D62] active:scale-95"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Volver al POS</span>
        </button>

        <div className="flex items-center gap-3">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#18181B] text-white">
            {closedReceipt ? (
              <CheckCircle2 className="h-5 w-5 text-emerald-400" />
            ) : (
              <Lock className="h-5 w-5 text-[#FF2E5B]" />
            )}
          </span>
          <div>
            <p className="text-fluid-eyebrow font-extrabold uppercase text-[#E11D62]">
              {closedReceipt ? "Turno finalizado" : "Cierre seguro de turno"}
            </p>
            <h1 className="text-fluid-title font-extrabold text-[#18181B]">
              {closedReceipt
                ? "Comprobante de Corte"
                : "Corte de Caja Profesional"}
            </h1>
          </div>
        </div>
      </div>

      <div className="rounded-2xl border border-[#E4E4E7] bg-white p-4 shadow-xs sm:p-6">
        {/* CONTENIDO: COMPROBANTE POST-CIERRE */}
        {closedReceipt ? (
          <div className="space-y-5">
            <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-center">
              <CheckCircle2 className="mx-auto h-9 w-9 text-emerald-600" />
              <h3 className="mt-2 text-lg font-extrabold text-emerald-950">
                ¡Caja cerrada correctamente!
              </h3>
              <p className="mt-0.5 text-xs text-emerald-800">
                El corte quedó guardado en el historial y protegido para
                auditoría.
              </p>
            </div>

            <div className="space-y-2.5 rounded-2xl border border-[#E4E4E7] bg-[#F8F9FA] p-4 text-xs">
              <div className="flex justify-between">
                <span className="text-[#52525B]">Responsable</span>
                <strong className="text-[#18181B]">
                  {closedReceipt.staff_name}
                </strong>
              </div>
              <div className="flex justify-between">
                <span className="text-[#52525B]">Fondo inicial</span>
                <strong className="tabular-nums text-[#18181B]">
                  {financialCalculatorService.formatMXN(
                    Number(closedReceipt.opening_cash)
                  )}
                </strong>
              </div>
              <div className="flex justify-between">
                <span className="text-[#52525B]">+ Ventas en efectivo</span>
                <strong className="tabular-nums text-emerald-700">
                  {financialCalculatorService.formatMXN(
                    Number(closedReceipt.total_cash_sales)
                  )}
                </strong>
              </div>
              <div className="flex justify-between">
                <span className="text-[#52525B]">- Salidas en efectivo</span>
                <strong className="tabular-nums text-red-600">
                  {financialCalculatorService.formatMXN(
                    Number(closedReceipt.total_cash_expenses)
                  )}
                </strong>
              </div>
              <div className="flex justify-between border-t border-[#E4E4E7] pt-2.5">
                <span className="font-bold text-[#18181B]">
                  Efectivo esperado
                </span>
                <strong className="tabular-nums text-sm text-[#18181B]">
                  {financialCalculatorService.formatMXN(
                    Number(closedReceipt.expected_cash)
                  )}
                </strong>
              </div>
              <div className="flex justify-between">
                <span className="font-bold text-[#18181B]">
                  Efectivo contado
                </span>
                <strong className="tabular-nums text-sm text-[#E11D62]">
                  {financialCalculatorService.formatMXN(
                    Number(closedReceipt.counted_cash ?? 0)
                  )}
                </strong>
              </div>
              <div className="flex items-center justify-between border-t border-[#E4E4E7] pt-2.5">
                <span className="font-bold text-[#18181B]">Resultado</span>
                <Badge
                  variant={
                    Number(closedReceipt.difference_amount ?? 0) === 0
                      ? "success"
                      : Number(closedReceipt.difference_amount ?? 0) > 0
                        ? "warning"
                        : "danger"
                  }
                >
                  {Number(closedReceipt.difference_amount ?? 0) === 0
                    ? "Cuadre exacto ($0.00)"
                    : `${Number(closedReceipt.difference_amount ?? 0) > 0 ? "+" : ""}${financialCalculatorService.formatMXN(Number(closedReceipt.difference_amount ?? 0))}`}
                </Badge>
              </div>
              <div className="flex justify-between pt-1 text-[11px] text-[#52525B]">
                <span>Tarjeta + Transferencia</span>
                <span className="tabular-nums font-bold text-[#18181B]">
                  {financialCalculatorService.formatMXN(
                    Number(closedReceipt.total_card_sales) +
                      Number(closedReceipt.total_transfer_sales)
                  )}
                </span>
              </div>
            </div>

            <ProfitSplitCard
              title="Inversión y reparto de ganancias del corte"
              subtitle="El costo se aparta para volver a invertir; la ganancia se divide en 3 partes."
              summary={shiftProfitSplit}
              unlinkedQuickItemsCount={totals.unlinkedQuickItemsCount}
            />

            <div className="flex flex-col-reverse gap-2.5 border-t border-[#E4E4E7] pt-4 sm:flex-row sm:flex-wrap sm:justify-end">
              <Button
                type="button"
                variant="outline"
                size="lg"
                className="w-full sm:w-auto"
                onClick={handleCopySummary}
              >
                {copiedReceipt ? (
                  <>
                    <Check className="h-4 w-4 text-emerald-600" />
                    <span>Copiado</span>
                  </>
                ) : (
                  <>
                    <ClipboardCopy className="h-4 w-4" />
                    <span>Copiar texto</span>
                  </>
                )}
              </Button>
              <Button
                type="button"
                variant="outline"
                size="lg"
                className="w-full border-[#FECDD8] bg-[#FFF0F4] text-[#E11D62] hover:bg-[#FFE4EC] sm:w-auto"
                onClick={handleDownloadPdf}
              >
                <FileDown className="h-4 w-4" />
                <span>Descargar PDF</span>
              </Button>
              <Button
                type="button"
                variant="secondary"
                size="lg"
                className="w-full sm:w-auto"
                onClick={handlePrintPdf}
              >
                <Printer className="h-4 w-4" />
                <span>Imprimir Corte</span>
              </Button>
              <Button
                type="button"
                variant="primary"
                size="lg"
                className="w-full sm:w-auto"
                onClick={onClose}
              >
                Finalizar
              </Button>
            </div>
          </div>
        ) : (
          /* CONTENIDO: FORMULARIO GUIADO DE CORTE */
          <div className="space-y-5">
            {/* Paso 1: Resumen claro */}
            <div>
              <div className="mb-2.5 flex items-center gap-2">
                <span className="flex h-5 w-5 items-center justify-center rounded-full bg-[#E11D62] text-[11px] font-extrabold text-white">
                  1
                </span>
                <p className="text-xs font-extrabold uppercase tracking-wider text-[#18181B]">
                  Revisa lo que debe haber en caja
                </p>
              </div>

              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                <div className="rounded-xl bg-[#F8F9FA] p-3">
                  <p className="text-[10px] font-bold uppercase text-[#52525B]">
                    Fondo inicial
                  </p>
                  <p className="tabular-nums mt-1 text-sm font-extrabold text-[#18181B]">
                    {financialCalculatorService.formatMXN(
                      Number(openShift.opening_cash)
                    )}
                  </p>
                </div>
                <div className="rounded-xl bg-emerald-50/70 p-3">
                  <p className="text-[10px] font-bold uppercase text-emerald-700">
                    + Efectivo
                  </p>
                  <p className="tabular-nums mt-1 text-sm font-extrabold text-emerald-700">
                    {financialCalculatorService.formatMXN(totals.cashSales)}
                  </p>
                </div>
                <div className="rounded-xl bg-red-50/70 p-3">
                  <p className="text-[10px] font-bold uppercase text-red-600">
                    - Salidas
                  </p>
                  <p className="tabular-nums mt-1 text-sm font-extrabold text-red-600">
                    {financialCalculatorService.formatMXN(totals.cashExpenses)}
                  </p>
                </div>
                <div className="rounded-xl border border-[#FECDD8] bg-[#FFF0F4] p-3">
                  <p className="text-[10px] font-bold uppercase text-[#E11D62]">
                    = Esperado
                  </p>
                  <p className="tabular-nums mt-1 text-base font-extrabold text-[#18181B]">
                    {financialCalculatorService.formatMXN(totals.expectedCash)}
                  </p>
                </div>
              </div>

              <div className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#F8F9FA] px-3.5 py-2 text-[11px] text-[#52525B]">
                <span>
                  Tarjeta:{" "}
                  <strong className="tabular-nums text-[#18181B]">
                    {financialCalculatorService.formatMXN(totals.cardSales)}
                  </strong>
                </span>
                <span>
                  Transferencia:{" "}
                  <strong className="tabular-nums text-[#18181B]">
                    {financialCalculatorService.formatMXN(totals.transferSales)}
                  </strong>
                </span>
                <span>
                  Operaciones: <strong>{totals.salesCount}</strong>
                </span>
              </div>
            </div>

            {/* Reparto de ganancias del turno en 3 partes + Inversión a reponer */}
            <ProfitSplitCard
              title="Inversión y reparto de ganancias del turno"
              subtitle="Ve exactamente cuánto se reinvierte en mercancía y cuánto corresponde a cada parte."
              summary={shiftProfitSplit}
              unlinkedQuickItemsCount={totals.unlinkedQuickItemsCount}
            />

            {/* Paso 2: Conteo físico */}
            <div>
              <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="flex h-5 w-5 items-center justify-center rounded-full bg-[#E11D62] text-[11px] font-extrabold text-white">
                    2
                  </span>
                  <p className="text-xs font-extrabold uppercase tracking-wider text-[#18181B]">
                    Cuenta el efectivo físico
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => setUseCounter((prev) => !prev)}
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-bold transition-colors ${
                    useCounter
                      ? "border-[#E11D62] bg-[#FFF0F4] text-[#E11D62]"
                      : "border-[#E4E4E7] bg-white text-[#52525B] hover:border-[#18181B]"
                  }`}
                >
                  <Calculator className="h-3.5 w-3.5" />
                  <span>
                    {useCounter ? "Escribir total directo" : "Contar billetes"}
                  </span>
                </button>
              </div>

              {!useCounter ? (
                <div className="relative">
                  <Wallet className="pointer-events-none absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-zinc-400" />
                  <input
                    type="number"
                    inputMode="decimal"
                    step="0.01"
                    min="0"
                    value={countedCashInput}
                    onChange={(e) => {
                      setCountedCashInput(e.target.value);
                      setErrorMsg(null);
                    }}
                    placeholder="Ej. 1500.00"
                    className="tabular-nums w-full rounded-2xl border-2 border-[#E4E4E7] bg-[#F8F9FA] py-3.5 pl-11 pr-4 text-center text-2xl font-extrabold text-[#18181B] focus:border-[#E11D62] focus:bg-white focus:outline-none"
                  />
                </div>
              ) : (
                <div className="space-y-3 rounded-2xl border border-[#E4E4E7] bg-[#F8F9FA] p-3.5">
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
                    {MXN_DENOMINATIONS.map((denom) => (
                      <div
                        key={denom.value}
                        className="flex flex-col rounded-xl border border-[#E4E4E7] bg-white p-2"
                      >
                        <span className="text-[11px] font-extrabold text-[#52525B]">
                          {denom.label}
                        </span>
                        <input
                          type="number"
                          inputMode="numeric"
                          min="0"
                          value={billCounts[denom.value] ?? ""}
                          onChange={(e) =>
                            setBillCounts((prev) => ({
                              ...prev,
                              [denom.value]: e.target.value,
                            }))
                          }
                          placeholder="0"
                          className="tabular-nums mt-1 w-full rounded-md bg-[#F8F9FA] px-2 py-1 text-center text-sm font-extrabold text-[#18181B] focus:bg-[#FFF0F4] focus:outline-none"
                        />
                      </div>
                    ))}
                  </div>
                  <div className="flex items-center justify-between rounded-xl bg-[#18181B] px-4 py-2.5 text-white">
                    <span className="text-xs font-semibold text-zinc-300">
                      Total contado en billetes y monedas:
                    </span>
                    <span className="tabular-nums text-lg font-extrabold text-[#FF6B8B]">
                      {financialCalculatorService.formatMXN(counterSum)}
                    </span>
                  </div>
                </div>
              )}

              {/* Banner de cuadre en vivo */}
              {liveDifference !== null && (
                <div
                  className={`mt-3 flex items-center gap-2.5 rounded-xl border px-3.5 py-3 text-xs font-bold ${
                    liveDifference === 0
                      ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                      : liveDifference > 0
                        ? "border-amber-200 bg-amber-50 text-amber-800"
                        : "border-red-200 bg-red-50 text-red-700"
                  }`}
                >
                  {liveDifference === 0 ? (
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                  ) : (
                    <AlertTriangle className="h-4 w-4 shrink-0" />
                  )}
                  <span>
                    {liveDifference === 0
                      ? "¡Cuadre exacto! El efectivo coincide al centavo."
                      : liveDifference > 0
                        ? `Sobrante en caja: +${financialCalculatorService.formatMXN(liveDifference)}. Se pedirá motivo al cerrar.`
                        : `Faltante en caja: ${financialCalculatorService.formatMXN(liveDifference)}. Se pedirá motivo al cerrar.`}
                  </span>
                </div>
              )}
            </div>

            {/* Paso 3: Notas y Cierre Seguro */}
            <div>
              <div className="mb-2 flex items-center gap-2">
                <span className="flex h-5 w-5 items-center justify-center rounded-full bg-[#E11D62] text-[11px] font-extrabold text-white">
                  3
                </span>
                <p className="text-xs font-extrabold uppercase tracking-wider text-[#18181B]">
                  Observaciones (opcional) y cierre
                </p>
              </div>

              <input
                type="text"
                value={closeNotes}
                onChange={(e) => setCloseNotes(e.target.value)}
                placeholder="Ej. Todo en orden, se dejó fondo de $500 para mañana..."
                className="w-full rounded-xl border border-[#E4E4E7] bg-[#F8F9FA] px-3.5 py-2.5 text-sm text-[#18181B] focus:border-[#E11D62] focus:bg-white focus:outline-none"
              />
            </div>

            {errorMsg && (
              <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-semibold text-red-700">
                {errorMsg}
              </div>
            )}

            <div className="flex items-center gap-2 rounded-xl bg-[#F8F9FA] px-3.5 py-2.5 text-[11px] text-[#52525B]">
              <ShieldCheck className="h-4 w-4 shrink-0 text-[#E11D62]" />
              <span>
                El cierre queda auditado bajo tu perfil (
                <strong>{activeStaffName}</strong>) y requiere permiso de corte.
              </span>
            </div>
            <div className="flex flex-col-reverse gap-2.5 border-t border-[#E4E4E7] pt-4 sm:flex-row sm:justify-end">
              <Button
                type="button"
                variant="outline"
                size="lg"
                className="w-full sm:w-auto"
                onClick={onClose}
              >
                Cancelar
              </Button>
              <Button
                type="button"
                variant="primary"
                size="lg"
                className="w-full sm:w-auto"
                isLoading={isClosing}
                disabled={effectiveCountedCash === null}
                onClick={handleConfirmClose}
              >
                <Lock className="h-4 w-4" />
                <span>Cerrar Caja</span>
              </Button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
