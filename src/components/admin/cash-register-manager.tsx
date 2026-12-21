"use client";

import {
  ArrowDownCircle,
  CheckCircle2,
  Clock,
  FileDown,
  Lock,
  Plus,
  Printer,
  Unlock,
  Wallet,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useMemo, useState, type FormEvent } from "react";
import { useStaffSession } from "@/components/admin/staff-session-context";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { PAYMENT_METHODS } from "@/domain/constants/store.constants";
import type { PaymentMethod } from "@/domain/types/order.types";
import type {
  CashMovement,
  CashMovementCategory,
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
import { CASH_MOVEMENT_CATEGORY_LABELS } from "@/services/finance-statement.service";
import { financialCalculatorService } from "@/services/financial-calculator.service";

interface CashRegisterManagerProps {
  readonly initialShifts: readonly CashShift[];
  readonly initialMovements: readonly CashMovement[];
  readonly initialSales: readonly PosSaleWithDetails[];
}

export function CashRegisterManager({
  initialShifts,
  initialMovements,
  initialSales,
}: CashRegisterManagerProps) {
  const router = useRouter();
  const { activeStaff, activeStaffName, activeBranch, requestAdminApproval } =
    useStaffSession();

  const [shifts, setShifts] = useState<CashShift[]>([...initialShifts]);
  const [movements, setMovements] = useState<CashMovement[]>([
    ...initialMovements,
  ]);

  // Abrir turno
  const [openingCash, setOpeningCash] = useState("500");
  const [isOpeningShift, setIsOpeningShift] = useState(false);

  // Cerrar turno (Corte de caja)
  const [countedCash, setCountedCash] = useState("");
  const [closeNotes, setCloseNotes] = useState("");
  const [isClosingShift, setIsClosingShift] = useState(false);

  // Salida de dinero / pago de servicios
  const [category, setCategory] =
    useState<CashMovementCategory>("pago_servicios");
  const [concept, setConcept] = useState("");
  const [amount, setAmount] = useState("");
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("efectivo");
  const [expenseNotes, setExpenseNotes] = useState("");
  const [isSavingExpense, setIsSavingExpense] = useState(false);

  const openShift = useMemo(
    () => shifts.find((s) => s.status === "abierto") ?? null,
    [shifts]
  );

  // Cálculo en tiempo real del turno actual
  const liveShiftTotals = useMemo(() => {
    if (!openShift) {
      return {
        cashSales: 0,
        transferSales: 0,
        cardSales: 0,
        cashExpenses: 0,
        expectedCash: 0,
      };
    }

    let cashSales = 0;
    let transferSales = 0;
    let cardSales = 0;

    for (const sale of initialSales) {
      if (sale.status === "Cancelada") continue;

      if (sale.sale_type === "contado" && sale.shift_id === openShift.id) {
        if (sale.payment_method === "efectivo") cashSales += Number(sale.amount_paid);
        if (sale.payment_method === "transferencia")
          transferSales += Number(sale.amount_paid);
        if (sale.payment_method === "tarjeta") cardSales += Number(sale.amount_paid);
      }

      if (sale.sale_type === "apartado") {
        for (const payment of sale.layaway_payments) {
          if (payment.shift_id !== openShift.id) continue;
          if (payment.payment_method === "efectivo")
            cashSales += Number(payment.amount);
          if (payment.payment_method === "transferencia")
            transferSales += Number(payment.amount);
          if (payment.payment_method === "tarjeta")
            cardSales += Number(payment.amount);
        }
      }
    }

    const cashExpenses = movements
      .filter(
        (m) =>
          m.shift_id === openShift.id &&
          m.movement_type === "salida" &&
          m.payment_method === "efectivo"
      )
      .reduce((acc, m) => acc + Number(m.amount), 0);

    const expectedCash = financialCalculatorService.roundCurrency(
      Number(openShift.opening_cash) + cashSales - cashExpenses
    );

    return {
      cashSales: financialCalculatorService.roundCurrency(cashSales),
      transferSales: financialCalculatorService.roundCurrency(transferSales),
      cardSales: financialCalculatorService.roundCurrency(cardSales),
      cashExpenses: financialCalculatorService.roundCurrency(cashExpenses),
      expectedCash,
    };
  }, [openShift, initialSales, movements]);

  const liveDifference = useMemo(() => {
    if (!countedCash) return null;
    return financialCalculatorService.roundCurrency(
      (Number(countedCash) || 0) - liveShiftTotals.expectedCash
    );
  }, [countedCash, liveShiftTotals.expectedCash]);

  const handleOpenShift = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setIsOpeningShift(true);
    try {
      const supabase = createSupabaseBrowserClient();
      const posRepo = new PosRepository(supabase);
      const created = await posRepo.openShift({
        branch_id: activeBranch?.id ?? null,
        staff_id: activeStaff?.id ?? null,
        staff_name: activeStaffName,
        opening_cash: Math.max(0, Number(openingCash) || 0),
      });
      setShifts((prev) => [created, ...prev]);
      router.refresh();
    } catch (error) {
      window.alert(
        error instanceof Error ? error.message : "No se pudo abrir el turno."
      );
    } finally {
      setIsOpeningShift(false);
    }
  };

  const handleCloseShift = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!openShift) return;
    setIsClosingShift(true);
    try {
      const counted = Math.max(0, Number(countedCash) || 0);
      const diff = financialCalculatorService.roundCurrency(
        counted - liveShiftTotals.expectedCash
      );

      const supabase = createSupabaseBrowserClient();
      const posRepo = new PosRepository(supabase);
      const closed = await posRepo.closeShift(openShift.id, {
        expected_cash: liveShiftTotals.expectedCash,
        counted_cash: counted,
        difference_amount: diff,
        total_cash_sales: liveShiftTotals.cashSales,
        total_transfer_sales: liveShiftTotals.transferSales,
        total_card_sales: liveShiftTotals.cardSales,
        total_cash_expenses: liveShiftTotals.cashExpenses,
        notes: closeNotes,
      });

      setShifts((prev) =>
        prev.map((s) => (s.id === closed.id ? closed : s))
      );
      setCountedCash("");
      setCloseNotes("");
      router.refresh();
    } catch (error) {
      window.alert(
        error instanceof Error ? error.message : "No se pudo cerrar la caja."
      );
    } finally {
      setIsClosingShift(false);
    }
  };

  const handleRegisterExpense = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const numericAmount = Number(amount) || 0;
    if (!concept.trim() || numericAmount <= 0) return;

    requestAdminApproval({
      title: "Autorizar salida de dinero",
      description: `Registrar salida por ${financialCalculatorService.formatMXN(numericAmount)} (${concept}).`,
      requiredPermission: "can_manage_expenses",
      requireReason: false,
      onApproved: async (authorizedBy) => {
        setIsSavingExpense(true);
        try {
          const supabase = createSupabaseBrowserClient();
          const posRepo = new PosRepository(supabase);
          const created = await posRepo.createCashMovement({
            branch_id: activeBranch?.id ?? null,
            shift_id: openShift?.id ?? null,
            staff_id: activeStaff?.id ?? null,
            staff_name: activeStaffName,
            category,
            concept,
            amount: numericAmount,
            payment_method: paymentMethod,
            authorized_by: authorizedBy,
            notes: expenseNotes,
          });
          setMovements((prev) => [created, ...prev]);
          setConcept("");
          setAmount("");
          setExpenseNotes("");
          router.refresh();
        } finally {
          setIsSavingExpense(false);
        }
      },
    });
  };

  const handleDownloadShiftPdf = (shift: CashShift) => {
    const report = buildCashCloseReportData({
      shift,
      sales: initialSales,
      movements,
      branch: activeBranch,
    });
    downloadCashClosePdf(report);
  };

  const handlePrintShiftPdf = (shift: CashShift) => {
    const report = buildCashCloseReportData({
      shift,
      sales: initialSales,
      movements,
      branch: activeBranch,
    });
    printCashClosePdf(report);
  };

  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#E11D62]">
          Control de Efectivo
        </p>
        <h1 className="mt-1 text-2xl font-extrabold text-[#18181B] sm:text-3xl">
          Turnos, Cortes de Caja y Gastos
        </h1>
      </div>

      {/* SECCIÓN 1: TURNO ACTIVO O APERTURA */}
      <section className="rounded-2xl border border-[#E4E4E7] bg-white p-5 shadow-xs sm:p-6">
        {!openShift ? (
          <form onSubmit={handleOpenShift} className="space-y-4">
            <div className="flex items-center gap-3">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#FFF0F4] text-[#E11D62]">
                <Unlock className="h-5 w-5" />
              </span>
              <div>
                <h2 className="text-lg font-extrabold text-[#18181B]">
                  Abrir Turno de Caja
                </h2>
                <p className="text-xs text-[#52525B]">
                  Indica con cuánto efectivo (cambio/fondo) inicias la caja hoy.
                </p>
              </div>
            </div>

            <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
              <div className="flex-1">
                <label className="mb-1 block text-xs font-bold uppercase tracking-wider text-[#52525B]">
                  Fondo inicial en caja ($)
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  required
                  value={openingCash}
                  onChange={(e) => setOpeningCash(e.target.value)}
                  className="w-full rounded-lg border border-[#E4E4E7] px-3.5 py-2.5 text-base font-extrabold text-[#18181B] focus:border-[#E11D62] focus:outline-none"
                />
              </div>
              <Button type="submit" isLoading={isOpeningShift} size="lg">
                <Unlock className="h-4 w-4" />
                <span>Abrir turno ahora</span>
              </Button>
            </div>
          </form>
        ) : (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <Badge variant="success">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  <span>Turno abierto</span>
                </Badge>
                <span className="text-xs font-semibold text-[#52525B]">
                  Responsable: <strong>{openShift.staff_name}</strong>
                </span>
              </div>
              <span className="inline-flex items-center gap-1 text-xs text-zinc-500">
                <Clock className="h-3.5 w-3.5" />
                <span>
                  {new Date(openShift.opened_at).toLocaleString("es-MX")}
                </span>
              </span>
            </div>

            {/* Tarjetas de cuadre en vivo */}
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
              <div className="rounded-xl bg-[#F8F9FA] p-3.5">
                <p className="text-[11px] font-bold text-[#52525B]">
                  Fondo Inicial
                </p>
                <p className="mt-1 text-base font-extrabold text-[#18181B]">
                  {financialCalculatorService.formatMXN(
                    Number(openShift.opening_cash)
                  )}
                </p>
              </div>
              <div className="rounded-xl bg-[#F8F9FA] p-3.5">
                <p className="text-[11px] font-bold text-[#52525B]">
                  + Ventas Efectivo
                </p>
                <p className="mt-1 text-base font-extrabold text-emerald-700">
                  {financialCalculatorService.formatMXN(
                    liveShiftTotals.cashSales
                  )}
                </p>
              </div>
              <div className="rounded-xl bg-[#F8F9FA] p-3.5">
                <p className="text-[11px] font-bold text-[#52525B]">
                  - Salidas Efectivo
                </p>
                <p className="mt-1 text-base font-extrabold text-red-600">
                  {financialCalculatorService.formatMXN(
                    liveShiftTotals.cashExpenses
                  )}
                </p>
              </div>
              <div className="rounded-xl border border-[#FECDD8] bg-[#FFF0F4] p-3.5">
                <p className="text-[11px] font-bold text-[#E11D62]">
                  Debe haber en Caja
                </p>
                <p className="mt-1 text-lg font-extrabold text-[#18181B]">
                  {financialCalculatorService.formatMXN(
                    liveShiftTotals.expectedCash
                  )}
                </p>
              </div>
              <div className="col-span-2 rounded-xl bg-[#F8F9FA] p-3.5 lg:col-span-1">
                <p className="text-[11px] font-bold text-[#52525B]">
                  Tarjeta / Transf.
                </p>
                <p className="mt-1 text-base font-extrabold text-[#18181B]">
                  {financialCalculatorService.formatMXN(
                    liveShiftTotals.cardSales + liveShiftTotals.transferSales
                  )}
                </p>
              </div>
            </div>

            {/* Formulario de Corte de Caja */}
            <form
              onSubmit={handleCloseShift}
              className="grid grid-cols-1 gap-3 border-t border-[#E4E4E7] pt-5 sm:grid-cols-3 sm:items-end"
            >
              <div>
                <label className="mb-1 block text-xs font-bold uppercase tracking-wider text-[#52525B]">
                  Efectivo contado físicamente ($) *
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  required
                  value={countedCash}
                  onChange={(e) => setCountedCash(e.target.value)}
                  placeholder={String(liveShiftTotals.expectedCash)}
                  className="w-full rounded-lg border border-[#E4E4E7] px-3.5 py-2.5 text-base font-extrabold text-[#18181B] focus:border-[#E11D62] focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold uppercase tracking-wider text-[#52525B]">
                  Notas del corte
                </label>
                <input
                  type="text"
                  value={closeNotes}
                  onChange={(e) => setCloseNotes(e.target.value)}
                  placeholder="Observaciones del turno..."
                  className="w-full rounded-lg border border-[#E4E4E7] px-3.5 py-2.5 text-sm text-[#18181B] focus:border-[#E11D62] focus:outline-none"
                />
              </div>

              <Button
                type="submit"
                variant="secondary"
                size="lg"
                isLoading={isClosingShift}
              >
                <Lock className="h-4 w-4" />
                <span>Realizar Corte de Caja</span>
              </Button>

              {liveDifference !== null && (
                <div className="sm:col-span-3">
                  <p
                    className={`text-xs font-extrabold ${
                      liveDifference === 0
                        ? "text-emerald-700"
                        : liveDifference > 0
                          ? "text-amber-700"
                          : "text-red-600"
                    }`}
                  >
                    {liveDifference === 0
                      ? "Cuadre exacto ($0.00 de diferencia)."
                      : liveDifference > 0
                        ? `Sobrante en caja: +${financialCalculatorService.formatMXN(liveDifference)}`
                        : `Faltante en caja: ${financialCalculatorService.formatMXN(liveDifference)}`}
                  </p>
                </div>
              )}
            </form>
          </div>
        )}
      </section>

      {/* SECCIÓN 2: SALIDAS DE DINERO Y PAGO DE SERVICIOS */}
      <section className="rounded-2xl border border-[#E4E4E7] bg-white p-5 shadow-xs sm:p-6">
        <div className="mb-4 flex items-center gap-2.5">
          <ArrowDownCircle className="h-5 w-5 text-[#E11D62]" />
          <div>
            <h2 className="text-lg font-extrabold text-[#18181B]">
              Registrar Salida de Dinero / Pago de Servicios
            </h2>
            <p className="text-xs text-[#52525B]">
              Luz, agua, internet, renta, bolsas, insumos o retiros. Si es en
              efectivo se descuenta del corte de caja.
            </p>
          </div>
        </div>

        <form onSubmit={handleRegisterExpense} className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label className="mb-1 block text-xs font-bold uppercase text-[#52525B]">
                Categoría *
              </label>
              <select
                value={category}
                onChange={(e) =>
                  setCategory(e.target.value as CashMovementCategory)
                }
                className="w-full rounded-lg border border-[#E4E4E7] bg-white px-3 py-2.5 text-sm font-medium focus:border-[#E11D62] focus:outline-none"
              >
                {(
                  Object.keys(
                    CASH_MOVEMENT_CATEGORY_LABELS
                  ) as CashMovementCategory[]
                ).map((cat) => (
                  <option key={cat} value={cat}>
                    {CASH_MOVEMENT_CATEGORY_LABELS[cat]}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold uppercase text-[#52525B]">
                Concepto *
              </label>
              <input
                type="text"
                required
                value={concept}
                onChange={(e) => setConcept(e.target.value)}
                placeholder="Ej. Recibo CFE, Bolsas boutique..."
                className="w-full rounded-lg border border-[#E4E4E7] px-3 py-2.5 text-sm focus:border-[#E11D62] focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold uppercase text-[#52525B]">
                Monto ($) *
              </label>
              <input
                type="number"
                step="0.01"
                min="1"
                required
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="0.00"
                className="w-full rounded-lg border border-[#E4E4E7] px-3 py-2.5 text-sm font-bold focus:border-[#E11D62] focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold uppercase text-[#52525B]">
                De dónde salió
              </label>
              <select
                value={paymentMethod}
                onChange={(e) =>
                  setPaymentMethod(e.target.value as PaymentMethod)
                }
                className="w-full rounded-lg border border-[#E4E4E7] bg-white px-3 py-2.5 text-sm font-medium focus:border-[#E11D62] focus:outline-none"
              >
                {PAYMENT_METHODS.map((pm) => (
                  <option key={pm.value} value={pm.value}>
                    {pm.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <input
              type="text"
              value={expenseNotes}
              onChange={(e) => setExpenseNotes(e.target.value)}
              placeholder="Notas o número de comprobante (opcional)"
              className="flex-1 rounded-lg border border-[#E4E4E7] px-3.5 py-2 text-sm focus:border-[#E11D62] focus:outline-none"
            />
            <Button type="submit" isLoading={isSavingExpense}>
              <Plus className="h-4 w-4" />
              <span>Registrar salida</span>
            </Button>
          </div>
        </form>

        {/* Últimas salidas */}
        {movements.length > 0 && (
          <div className="mt-6 space-y-2 border-t border-[#E4E4E7] pt-4">
            <h3 className="text-xs font-bold uppercase tracking-wider text-[#52525B]">
              Salidas recientes
            </h3>
            {movements.slice(0, 8).map((m) => (
              <div
                key={m.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#F8F9FA] px-3.5 py-2.5 text-xs"
              >
                <div>
                  <p className="font-bold text-[#18181B]">{m.concept}</p>
                  <p className="text-[#52525B]">
                    {CASH_MOVEMENT_CATEGORY_LABELS[m.category]} ·{" "}
                    <span className="capitalize">{m.payment_method}</span> ·{" "}
                    {m.staff_name}
                  </p>
                </div>
                <span className="text-sm font-extrabold text-red-600">
                  -{financialCalculatorService.formatMXN(Number(m.amount))}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* SECCIÓN 3: HISTORIAL DE CORTES DE CAJA */}
      <section className="rounded-2xl border border-[#E4E4E7] bg-white p-5 shadow-xs sm:p-6">
        <div className="mb-4 flex items-center gap-2">
          <Wallet className="h-4 w-4 text-[#E11D62]" />
          <h2 className="text-lg font-extrabold text-[#18181B]">
            Historial de Cortes de Caja
          </h2>
        </div>

        <div className="space-y-2.5">
          {shifts.filter((s) => s.status === "cerrado").length === 0 ? (
            <p className="py-6 text-center text-xs text-[#52525B]">
              Aún no se han cerrado cortes de caja.
            </p>
          ) : (
            shifts
              .filter((s) => s.status === "cerrado")
              .slice(0, 10)
              .map((shift) => {
                const diff = Number(shift.difference_amount ?? 0);
                return (
                  <div
                    key={shift.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#E4E4E7] p-3.5 text-xs"
                  >
                    <div>
                      <p className="font-bold text-[#18181B]">
                        Corte de {shift.staff_name}
                      </p>
                      <p className="text-[#52525B]">
                        Cerrado:{" "}
                        {shift.closed_at
                          ? new Date(shift.closed_at).toLocaleString("es-MX")
                          : "—"}
                      </p>
                    </div>
                    <div className="flex items-center gap-3">
                      <div className="text-right">
                        <p className="text-[#52525B]">
                          Esperado:{" "}
                          <strong>
                            {financialCalculatorService.formatMXN(
                              Number(shift.expected_cash)
                            )}
                          </strong>
                        </p>
                        <p className="text-[#52525B]">
                          Contado:{" "}
                          <strong>
                            {financialCalculatorService.formatMXN(
                              Number(shift.counted_cash ?? 0)
                            )}
                          </strong>
                        </p>
                      </div>
                      <Badge
                        variant={
                          diff === 0
                            ? "success"
                            : diff > 0
                              ? "warning"
                              : "danger"
                        }
                      >
                        {diff === 0
                          ? "Cuadrado"
                          : `${diff > 0 ? "+" : ""}${financialCalculatorService.formatMXN(diff)}`}
                      </Badge>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleDownloadShiftPdf(shift)}
                          title="Descargar PDF del corte"
                          className="inline-flex items-center gap-1 rounded-lg border border-[#FECDD8] bg-[#FFF0F4] px-2.5 py-1.5 text-[11px] font-bold text-[#E11D62] transition-colors hover:bg-[#FFE4EC] active:scale-95"
                        >
                          <FileDown className="h-3.5 w-3.5" />
                          <span>PDF</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handlePrintShiftPdf(shift)}
                          title="Imprimir corte de caja"
                          className="inline-flex items-center gap-1 rounded-lg border border-[#E4E4E7] bg-white px-2.5 py-1.5 text-[11px] font-bold text-[#18181B] transition-colors hover:border-[#18181B] active:scale-95"
                        >
                          <Printer className="h-3.5 w-3.5" />
                          <span>Imprimir</span>
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })
          )}
        </div>
      </section>
    </div>
  );
}
