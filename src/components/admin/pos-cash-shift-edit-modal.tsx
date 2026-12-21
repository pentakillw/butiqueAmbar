"use client";

import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  History,
  Lock,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
} from "lucide-react";
import { useMemo, useState } from "react";
import { useStaffSession } from "@/components/admin/staff-session-context";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type {
  CashMovement,
  CashShift,
  PosAuditLog,
  PosSaleWithDetails,
} from "@/domain/types/pos.types";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { PosRepository } from "@/repositories/pos.repository";
import { financialCalculatorService } from "@/services/financial-calculator.service";
import {
  CASH_SHIFT_EDIT_CONFIRM_PHRASE,
  MAX_CASH_SHIFT_EDITS,
  MIN_SHIFT_EDIT_REASON_LENGTH,
  posSecurityService,
} from "@/services/pos-security.service";

interface PosCashShiftEditModalProps {
  readonly shift: CashShift;
  readonly sales: readonly PosSaleWithDetails[];
  readonly movements: readonly CashMovement[];
  readonly auditLogs: readonly PosAuditLog[];
  readonly onClose: () => void;
  readonly onShiftUpdated: (
    updatedShift: CashShift,
    auditLog: PosAuditLog
  ) => void;
}

const FIELD_LABELS: Record<string, string> = {
  opening_cash: "Fondo inicial",
  total_cash_sales: "Ventas en efectivo",
  total_cash_expenses: "Salidas en efectivo",
  total_card_sales: "Ventas con tarjeta",
  total_transfer_sales: "Ventas por transferencia",
  expected_cash: "Efectivo esperado",
  counted_cash: "Efectivo contado",
  difference_amount: "Diferencia",
  notes: "Notas",
};

function parseAmount(raw: string): number {
  const num = Number(raw);
  if (!Number.isFinite(num) || num < 0) return 0;
  return financialCalculatorService.roundCurrency(num);
}

function formatAuditValue(field: string, value: unknown): string {
  if (field === "notes") {
    const text = String(value ?? "").trim();
    return text ? `"${text.slice(0, 60)}${text.length > 60 ? "…" : ""}"` : "(vacío)";
  }
  const num = Number(value ?? 0);
  if (!Number.isFinite(num)) return String(value ?? "—");
  return financialCalculatorService.formatMXN(num);
}

export function PosCashShiftEditModal({
  shift,
  sales,
  movements,
  auditLogs,
  onClose,
  onShiftUpdated,
}: PosCashShiftEditModalProps) {
  const { activeStaffName, staffList } = useStaffSession();

  const shiftAuditLogs = useMemo(
    () => auditLogs.filter((log) => log.entity_id === shift.id),
    [auditLogs, shift.id]
  );

  const editsUsed = shiftAuditLogs.length;
  const editsRemaining = Math.max(0, MAX_CASH_SHIFT_EDITS - editsUsed);
  const isPermanentlyLocked = editsUsed >= MAX_CASH_SHIFT_EDITS;
  const hasAdminPinsConfigured = useMemo(
    () => staffList.some((member) => member.is_active && member.role === "admin"),
    [staffList]
  );

  // Campos editables del corte
  const [openingCash, setOpeningCash] = useState(
    String(Number(shift.opening_cash))
  );
  const [cashSales, setCashSales] = useState(
    String(Number(shift.total_cash_sales))
  );
  const [cashExpenses, setCashExpenses] = useState(
    String(Number(shift.total_cash_expenses))
  );
  const [cardSales, setCardSales] = useState(
    String(Number(shift.total_card_sales))
  );
  const [transferSales, setTransferSales] = useState(
    String(Number(shift.total_transfer_sales))
  );
  const [countedCash, setCountedCash] = useState(
    String(Number(shift.counted_cash ?? 0))
  );
  const [notes, setNotes] = useState(shift.notes ?? "");

  // Capa de seguridad obligatoria
  const [reason, setReason] = useState("");
  const [confirmPhrase, setConfirmPhrase] = useState("");
  const [adminPin, setAdminPin] = useState("");
  const [recalcNotice, setRecalcNotice] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const parsedValues = useMemo(() => {
    const opening = parseAmount(openingCash);
    const cash = parseAmount(cashSales);
    const expenses = parseAmount(cashExpenses);
    const card = parseAmount(cardSales);
    const transfer = parseAmount(transferSales);
    const counted = parseAmount(countedCash);
    const expected = financialCalculatorService.roundCurrency(
      opening + cash - expenses
    );
    const difference = financialCalculatorService.roundCurrency(
      counted - expected
    );

    return {
      opening_cash: opening,
      total_cash_sales: cash,
      total_cash_expenses: expenses,
      total_card_sales: card,
      total_transfer_sales: transfer,
      expected_cash: expected,
      counted_cash: counted,
      difference_amount: difference,
      notes: notes.trim(),
    };
  }, [
    openingCash,
    cashSales,
    cashExpenses,
    cardSales,
    transferSales,
    countedCash,
    notes,
  ]);

  const detectedChanges = useMemo(() => {
    const original = {
      opening_cash: Number(shift.opening_cash),
      total_cash_sales: Number(shift.total_cash_sales),
      total_cash_expenses: Number(shift.total_cash_expenses),
      total_card_sales: Number(shift.total_card_sales),
      total_transfer_sales: Number(shift.total_transfer_sales),
      expected_cash: Number(shift.expected_cash),
      counted_cash: Number(shift.counted_cash ?? 0),
      difference_amount: Number(shift.difference_amount ?? 0),
      notes: (shift.notes ?? "").trim(),
    };

    return (Object.keys(original) as Array<keyof typeof original>)
      .filter((key) => original[key] !== parsedValues[key])
      .map((key) => ({
        field: key,
        label: FIELD_LABELS[key] ?? key,
        before: formatAuditValue(key, original[key]),
        after: formatAuditValue(key, parsedValues[key]),
      }));
  }, [shift, parsedValues]);

  const handleRecalculateFromRecords = () => {
    let calcCash = 0;
    let calcTransfer = 0;
    let calcCard = 0;

    for (const sale of sales) {
      if (sale.status === "Cancelada") continue;

      if (sale.sale_type === "contado" && sale.shift_id === shift.id) {
        if (sale.payment_method === "efectivo") calcCash += Number(sale.amount_paid);
        if (sale.payment_method === "transferencia")
          calcTransfer += Number(sale.amount_paid);
        if (sale.payment_method === "tarjeta") calcCard += Number(sale.amount_paid);
      }

      if (sale.sale_type === "apartado") {
        for (const payment of sale.layaway_payments) {
          if (payment.shift_id !== shift.id) continue;
          if (payment.payment_method === "efectivo")
            calcCash += Number(payment.amount);
          if (payment.payment_method === "transferencia")
            calcTransfer += Number(payment.amount);
          if (payment.payment_method === "tarjeta")
            calcCard += Number(payment.amount);
        }
      }
    }

    const calcExpenses = movements
      .filter(
        (m) =>
          m.shift_id === shift.id &&
          m.movement_type === "salida" &&
          m.payment_method === "efectivo"
      )
      .reduce((acc, m) => acc + Number(m.amount), 0);

    setCashSales(String(financialCalculatorService.roundCurrency(calcCash)));
    setTransferSales(
      String(financialCalculatorService.roundCurrency(calcTransfer))
    );
    setCardSales(String(financialCalculatorService.roundCurrency(calcCard)));
    setCashExpenses(
      String(financialCalculatorService.roundCurrency(calcExpenses))
    );
    setRecalcNotice(
      "Cifras recalculadas con las ventas y salidas registradas en este turno. Revisa y ajusta el efectivo contado si es necesario."
    );
    setErrorMsg(null);
  };

  const isConfirmPhraseValid =
    confirmPhrase.trim().toUpperCase() === CASH_SHIFT_EDIT_CONFIRM_PHRASE;
  const isReasonValid = reason.trim().length >= MIN_SHIFT_EDIT_REASON_LENGTH;

  const handleSubmit = async () => {
    setErrorMsg(null);

    if (isPermanentlyLocked) {
      setErrorMsg(
        `Este corte ya alcanzó el límite de ${MAX_CASH_SHIFT_EDITS} modificaciones permitidas.`
      );
      return;
    }

    if (detectedChanges.length === 0) {
      setErrorMsg("Modifica al menos una cifra o nota antes de guardar.");
      return;
    }

    if (!isReasonValid) {
      setErrorMsg(
        `Escribe un motivo detallado (mínimo ${MIN_SHIFT_EDIT_REASON_LENGTH} caracteres).`
      );
      return;
    }

    if (!isConfirmPhraseValid) {
      setErrorMsg(
        `Debes escribir exactamente "${CASH_SHIFT_EDIT_CONFIRM_PHRASE}" para confirmar.`
      );
      return;
    }

    let authorizedBy = activeStaffName;

    if (staffList.length > 0) {
      if (!hasAdminPinsConfigured) {
        setErrorMsg(
          "No hay un Administrador activo con PIN configurado. Agrega un usuario con rol Administrador en Equipo."
        );
        return;
      }

      const adminAuthorizer = posSecurityService.findAdminAuthorizerByPin(
        staffList,
        adminPin
      );

      if (!adminAuthorizer) {
        setErrorMsg(
          "PIN inválido o sin rol de Administrador. Solo un Administrador puede autorizar la modificación de un corte."
        );
        return;
      }

      authorizedBy = `${adminAuthorizer.full_name} (ADMIN)`;
    }

    setIsSaving(true);
    try {
      const supabase = createSupabaseBrowserClient();
      const posRepo = new PosRepository(supabase);
      const result = await posRepo.updateClosedShiftWithAudit({
        shiftId: shift.id,
        opening_cash: parsedValues.opening_cash,
        expected_cash: parsedValues.expected_cash,
        counted_cash: parsedValues.counted_cash,
        difference_amount: parsedValues.difference_amount,
        total_cash_sales: parsedValues.total_cash_sales,
        total_transfer_sales: parsedValues.total_transfer_sales,
        total_card_sales: parsedValues.total_card_sales,
        total_cash_expenses: parsedValues.total_cash_expenses,
        notes: parsedValues.notes,
        requestedBy: activeStaffName,
        authorizedBy,
        reason: reason.trim(),
      });

      onShiftUpdated(result.shift, result.auditLog);
      onClose();
    } catch (error) {
      setErrorMsg(
        error instanceof Error
          ? error.message
          : "No se pudo guardar la modificación del corte."
      );
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      {/* Encabezado */}
      <div className="flex flex-col gap-3">
        <button
          type="button"
          onClick={onClose}
          className="inline-flex w-fit items-center gap-2 rounded-full border border-[#E4E4E7] bg-white px-4 py-2 text-xs font-bold text-[#18181B] shadow-2xs transition-colors hover:border-[#E11D62] hover:text-[#E11D62] active:scale-95"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Volver a Cortes</span>
        </button>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#18181B] text-white">
              {isPermanentlyLocked ? (
                <Lock className="h-5 w-5 text-red-400" />
              ) : (
                <ShieldAlert className="h-5 w-5 text-[#FF2E5B]" />
              )}
            </span>
            <div>
              <p className="text-fluid-eyebrow font-extrabold uppercase text-[#E11D62]">
                Modificación Protegida y Auditada
              </p>
              <h1 className="text-fluid-title font-extrabold text-[#18181B]">
                {isPermanentlyLocked
                  ? "Corte Bloqueado (Auditoría)"
                  : "Modificar Corte de Caja"}
              </h1>
            </div>
          </div>

          <Badge
            variant={
              isPermanentlyLocked
                ? "danger"
                : editsUsed > 0
                  ? "warning"
                  : "neutral"
            }
          >
            {isPermanentlyLocked
              ? `Bloqueado (${editsUsed}/${MAX_CASH_SHIFT_EDITS} ediciones)`
              : `Ediciones usadas: ${editsUsed} de ${MAX_CASH_SHIFT_EDITS}`}
          </Badge>
        </div>
      </div>

      {/* Información del corte seleccionado */}
      <div className="rounded-2xl border border-[#E4E4E7] bg-white p-4 shadow-xs sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <div>
            <p className="font-bold text-[#18181B]">
              Responsable del turno: {shift.staff_name}
            </p>
            <p className="mt-0.5 text-[#52525B]">
              Cerrado el{" "}
              <strong>
                {shift.closed_at
                  ? new Date(shift.closed_at).toLocaleString("es-MX")
                  : "—"}
              </strong>
            </p>
          </div>
          {!isPermanentlyLocked && (
            <button
              type="button"
              onClick={handleRecalculateFromRecords}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#FECDD8] bg-[#FFF0F4] px-3 py-2 text-[11px] font-bold text-[#E11D62] transition-colors hover:bg-[#FFE4EC] active:scale-95"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>Recalcular desde ventas/gastos</span>
            </button>
          )}
        </div>

        {/* Banner de política de seguridad */}
        <div
          className={`mt-4 flex items-start gap-2.5 rounded-xl border p-3 text-xs ${
            isPermanentlyLocked
              ? "border-red-200 bg-red-50 text-red-800"
              : "border-amber-200 bg-amber-50 text-amber-900"
          }`}
        >
          {isPermanentlyLocked ? (
            <Lock className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
          ) : (
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
          )}
          <div>
            {isPermanentlyLocked ? (
              <p className="font-semibold">
                Este corte alcanzó el máximo permitido de {MAX_CASH_SHIFT_EDITS}{" "}
                correcciones y quedó bloqueado permanentemente para proteger la
                integridad financiera.
              </p>
            ) : (
              <p className="font-medium">
                <strong>Control anti-modificación:</strong> Cada corte solo
                puede modificarse un máximo de{" "}
                <strong>{MAX_CASH_SHIFT_EDITS} veces</strong> (te{" "}
                {editsRemaining === 1 ? "queda 1 oportunidad" : `quedan ${editsRemaining} oportunidades`}
                ). Se exige <strong>PIN de Administrador</strong>,{" "}
                <strong>motivo detallado</strong> y{" "}
                <strong>confirmación escrita</strong>. Todos los cambios quedan
                grabados en la bitácora de auditoría y en el PDF.
              </p>
            )}
          </div>
        </div>

        {recalcNotice && (
          <div className="mt-3 flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs font-medium text-emerald-800">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
            <span>{recalcNotice}</span>
          </div>
        )}
      </div>

      {/* Formulario editable (solo si no está bloqueado) */}
      {!isPermanentlyLocked && (
        <div className="space-y-5 rounded-2xl border border-[#E4E4E7] bg-white p-4 shadow-xs sm:p-6">
          {/* Paso 1: Cifras */}
          <div className="space-y-4">
            <div className="flex items-center gap-2">
              <span className="flex h-5 w-5 items-center justify-center rounded-full bg-[#E11D62] text-[11px] font-extrabold text-white">
                1
              </span>
              <p className="text-xs font-extrabold uppercase tracking-wider text-[#18181B]">
                Corrige las cifras del corte
              </p>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-[11px] font-bold uppercase text-[#52525B]">
                  Fondo inicial ($)
                </label>
                <input
                  type="number"
                  inputMode="decimal"
                  step="0.01"
                  min="0"
                  value={openingCash}
                  onChange={(e) => setOpeningCash(e.target.value)}
                  className="tabular-nums w-full rounded-xl border border-[#E4E4E7] bg-[#F8F9FA] px-3.5 py-2.5 text-sm font-extrabold text-[#18181B] focus:border-[#E11D62] focus:bg-white focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-bold uppercase text-emerald-700">
                  + Ventas en efectivo ($)
                </label>
                <input
                  type="number"
                  inputMode="decimal"
                  step="0.01"
                  min="0"
                  value={cashSales}
                  onChange={(e) => setCashSales(e.target.value)}
                  className="tabular-nums w-full rounded-xl border border-[#E4E4E7] bg-[#F8F9FA] px-3.5 py-2.5 text-sm font-extrabold text-emerald-700 focus:border-[#E11D62] focus:bg-white focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-bold uppercase text-red-600">
                  - Salidas en efectivo ($)
                </label>
                <input
                  type="number"
                  inputMode="decimal"
                  step="0.01"
                  min="0"
                  value={cashExpenses}
                  onChange={(e) => setCashExpenses(e.target.value)}
                  className="tabular-nums w-full rounded-xl border border-[#E4E4E7] bg-[#F8F9FA] px-3.5 py-2.5 text-sm font-extrabold text-red-600 focus:border-[#E11D62] focus:bg-white focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-bold uppercase text-[#E11D62]">
                  Efectivo contado físicamente ($)
                </label>
                <input
                  type="number"
                  inputMode="decimal"
                  step="0.01"
                  min="0"
                  value={countedCash}
                  onChange={(e) => setCountedCash(e.target.value)}
                  className="tabular-nums w-full rounded-xl border-2 border-[#FECDD8] bg-[#FFF0F4]/50 px-3.5 py-2.5 text-sm font-extrabold text-[#18181B] focus:border-[#E11D62] focus:bg-white focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-bold uppercase text-[#52525B]">
                  Ventas con tarjeta ($)
                </label>
                <input
                  type="number"
                  inputMode="decimal"
                  step="0.01"
                  min="0"
                  value={cardSales}
                  onChange={(e) => setCardSales(e.target.value)}
                  className="tabular-nums w-full rounded-xl border border-[#E4E4E7] bg-[#F8F9FA] px-3.5 py-2.5 text-sm font-extrabold text-[#18181B] focus:border-[#E11D62] focus:bg-white focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-bold uppercase text-[#52525B]">
                  Ventas por transferencia ($)
                </label>
                <input
                  type="number"
                  inputMode="decimal"
                  step="0.01"
                  min="0"
                  value={transferSales}
                  onChange={(e) => setTransferSales(e.target.value)}
                  className="tabular-nums w-full rounded-xl border border-[#E4E4E7] bg-[#F8F9FA] px-3.5 py-2.5 text-sm font-extrabold text-[#18181B] focus:border-[#E11D62] focus:bg-white focus:outline-none"
                />
              </div>
            </div>

            {/* Cuadre recalculado automáticamente */}
            <div className="grid grid-cols-1 gap-2.5 rounded-xl border border-[#E4E4E7] bg-[#F8F9FA] p-3.5 sm:grid-cols-2">
              <div>
                <p className="text-[11px] font-bold uppercase text-[#52525B]">
                  Nuevo efectivo esperado
                </p>
                <p className="tabular-nums mt-0.5 text-lg font-extrabold text-[#18181B]">
                  {financialCalculatorService.formatMXN(
                    parsedValues.expected_cash
                  )}
                </p>
              </div>
              <div className="sm:text-right">
                <p className="text-[11px] font-bold uppercase text-[#52525B]">
                  Nueva diferencia
                </p>
                <div className="mt-1 flex sm:justify-end">
                  <Badge
                    variant={
                      parsedValues.difference_amount === 0
                        ? "success"
                        : parsedValues.difference_amount > 0
                          ? "warning"
                          : "danger"
                    }
                  >
                    {parsedValues.difference_amount === 0
                      ? "Cuadre exacto ($0.00)"
                      : `${parsedValues.difference_amount > 0 ? "+" : ""}${financialCalculatorService.formatMXN(parsedValues.difference_amount)}`}
                  </Badge>
                </div>
              </div>
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-bold uppercase text-[#52525B]">
                Notas del corte
              </label>
              <textarea
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Observaciones del corte..."
                className="w-full rounded-xl border border-[#E4E4E7] bg-[#F8F9FA] px-3.5 py-2.5 text-xs text-[#18181B] focus:border-[#E11D62] focus:bg-white focus:outline-none"
              />
            </div>

            {/* Resumen en vivo de cambios */}
            {detectedChanges.length > 0 && (
              <div className="rounded-xl border border-[#FECDD8] bg-[#FFF0F4]/60 p-3.5">
                <p className="text-[11px] font-extrabold uppercase tracking-wider text-[#E11D62]">
                  Cambios que quedarán auditados ({detectedChanges.length})
                </p>
                <ul className="mt-2 space-y-1 text-xs text-[#18181B]">
                  {detectedChanges.map((change) => (
                    <li
                      key={change.field}
                      className="flex flex-wrap items-center justify-between gap-2"
                    >
                      <span className="font-semibold text-[#52525B]">
                        {change.label}:
                      </span>
                      <span className="tabular-nums font-bold">
                        <span className="text-zinc-500 line-through">
                          {change.before}
                        </span>{" "}
                        → <span className="text-[#E11D62]">{change.after}</span>
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>

          {/* Paso 2: Verificación de Seguridad Obligatoria */}
          <div className="space-y-4 border-t border-[#E4E4E7] pt-5">
            <div className="flex items-center gap-2">
              <span className="flex h-5 w-5 items-center justify-center rounded-full bg-[#18181B] text-[11px] font-extrabold text-white">
                2
              </span>
              <p className="text-xs font-extrabold uppercase tracking-wider text-[#18181B]">
                Autorización de seguridad obligatoria
              </p>
            </div>

            <div>
              <div className="mb-1 flex items-center justify-between">
                <label className="text-xs font-bold uppercase tracking-wider text-[#52525B]">
                  Motivo de la corrección *
                </label>
                <span
                  className={`text-[11px] font-bold ${
                    isReasonValid ? "text-emerald-600" : "text-zinc-400"
                  }`}
                >
                  {reason.trim().length}/{MIN_SHIFT_EDIT_REASON_LENGTH} mín.
                </span>
              </div>
              <input
                type="text"
                value={reason}
                onChange={(e) => {
                  setReason(e.target.value);
                  setErrorMsg(null);
                }}
                placeholder="Ej. Error al contar billetes de $500 / se omitió gasto de bolsas"
                className="w-full rounded-xl border border-[#E4E4E7] bg-[#F8F9FA] px-3.5 py-2.5 text-sm text-[#18181B] focus:border-[#E11D62] focus:bg-white focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold uppercase tracking-wider text-[#52525B]">
                Escribe{" "}
                <span className="rounded bg-zinc-100 px-1.5 py-0.5 font-extrabold text-[#18181B]">
                  {CASH_SHIFT_EDIT_CONFIRM_PHRASE}
                </span>{" "}
                para desbloquear *
              </label>
              <input
                type="text"
                value={confirmPhrase}
                onChange={(e) => {
                  setConfirmPhrase(e.target.value);
                  setErrorMsg(null);
                }}
                placeholder={CASH_SHIFT_EDIT_CONFIRM_PHRASE}
                className="w-full rounded-xl border border-[#E4E4E7] bg-[#F8F9FA] px-3.5 py-2.5 text-sm font-bold uppercase tracking-wider text-[#18181B] focus:border-[#E11D62] focus:bg-white focus:outline-none"
              />
            </div>

            {staffList.length > 0 ? (
              <div>
                <label className="mb-1 block text-xs font-bold uppercase tracking-wider text-[#E11D62]">
                  PIN de Administrador (siempre obligatorio) *
                </label>
                <input
                  type="password"
                  inputMode="numeric"
                  maxLength={6}
                  value={adminPin}
                  onChange={(e) => {
                    setAdminPin(e.target.value.replace(/\D/g, ""));
                    setErrorMsg(null);
                  }}
                  placeholder="••••"
                  className="w-full rounded-xl border border-[#FECDD8] bg-[#FFF0F4]/60 px-3.5 py-3 text-center text-xl font-extrabold tracking-[0.4em] text-[#18181B] focus:border-[#E11D62] focus:bg-white focus:outline-none"
                />
                <p className="mt-1 text-[11px] text-[#52525B]">
                  Por seguridad, aunque ya estés en sesión de Administrador,
                  debes reingresar tu PIN para autorizar este cambio.
                </p>
              </div>
            ) : (
              <div className="flex items-start gap-2 rounded-xl border border-zinc-200 bg-[#F8F9FA] p-3 text-[11px] text-[#52525B]">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                <span>
                  Aún no hay empleados con PIN configurados en{" "}
                  <strong>Equipo</strong>. Te recomendamos crear tu perfil de
                  Administrador con PIN para añadir validación por clave.
                </span>
              </div>
            )}

            {errorMsg && (
              <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-xs font-semibold text-red-700">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{errorMsg}</span>
              </div>
            )}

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
                isLoading={isSaving}
                disabled={
                  detectedChanges.length === 0 ||
                  !isReasonValid ||
                  !isConfirmPhraseValid ||
                  (staffList.length > 0 && adminPin.length < 4)
                }
                onClick={handleSubmit}
              >
                <ShieldCheck className="h-4 w-4" />
                <span>Autorizar y guardar corrección</span>
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Historial de auditoría de este corte */}
      <div className="rounded-2xl border border-[#E4E4E7] bg-white p-4 shadow-xs sm:p-5">
        <div className="mb-3 flex items-center gap-2">
          <History className="h-4 w-4 text-[#E11D62]" />
          <h2 className="text-sm font-extrabold text-[#18181B]">
            Bitácora de Modificaciones de este Corte ({shiftAuditLogs.length})
          </h2>
        </div>

        {shiftAuditLogs.length === 0 ? (
          <p className="rounded-xl border border-dashed border-[#E4E4E7] py-4 text-center text-xs text-[#52525B]">
            Este corte no ha sido modificado desde su cierre original.
          </p>
        ) : (
          <div className="space-y-3">
            {shiftAuditLogs.map((log) => {
              const meta = log.metadata as {
                edit_number?: number;
                changed_fields?: string[];
                before?: Record<string, unknown>;
                after?: Record<string, unknown>;
              };
              const fields = Array.isArray(meta.changed_fields)
                ? meta.changed_fields
                : [];

              return (
                <div
                  key={log.id}
                  className="rounded-xl border border-[#E4E4E7] bg-[#F8F9FA] p-3.5 text-xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-extrabold text-[#18181B]">
                      Modificación #{meta.edit_number ?? "—"} · Autorizó:{" "}
                      <span className="text-[#E11D62]">{log.authorized_by}</span>
                    </span>
                    <span className="text-[11px] text-[#52525B]">
                      {new Date(log.created_at).toLocaleString("es-MX")}
                    </span>
                  </div>
                  <p className="mt-1 text-[#52525B]">
                    <strong>Motivo:</strong> {log.reason}
                  </p>
                  {fields.length > 0 && meta.before && meta.after && (
                    <div className="mt-2 space-y-1 border-t border-[#E4E4E7] pt-2 text-[11px]">
                      {fields
                        .filter((field) => field !== "notes")
                        .map((field) => (
                          <div
                            key={field}
                            className="flex flex-wrap items-center justify-between gap-2"
                          >
                            <span className="font-semibold text-[#52525B]">
                              {FIELD_LABELS[field] ?? field}:
                            </span>
                            <span className="tabular-nums font-bold text-[#18181B]">
                              <span className="text-zinc-500 line-through">
                                {formatAuditValue(field, meta.before?.[field])}
                              </span>{" "}
                              →{" "}
                              <span className="text-[#E11D62]">
                                {formatAuditValue(field, meta.after?.[field])}
                              </span>
                            </span>
                          </div>
                        ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
