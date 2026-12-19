"use client";

import {
  ArrowDownCircle,
  Banknote,
  Building2,
  CreditCard,
  Package,
  Receipt,
  ShieldCheck,
  Wallet,
  X,
  Zap,
} from "lucide-react";
import { useState, type FormEvent } from "react";
import { useStaffSession } from "@/components/admin/staff-session-context";
import { Button } from "@/components/ui/button";
import { PAYMENT_METHODS } from "@/domain/constants/store.constants";
import type { PaymentMethod } from "@/domain/types/order.types";
import type {
  CashMovement,
  CashMovementCategory,
} from "@/domain/types/pos.types";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { PosRepository } from "@/repositories/pos.repository";
import { financialCalculatorService } from "@/services/financial-calculator.service";

interface PosExpenseModalProps {
  readonly openShiftId: string | null;
  readonly onClose: () => void;
  readonly onExpenseCreated: (movement: CashMovement) => void;
}

const EXPENSE_CATEGORIES: readonly {
  readonly value: CashMovementCategory;
  readonly label: string;
  readonly icon: typeof Zap;
}[] = [
  { value: "pago_servicios", label: "Servicios", icon: Zap },
  { value: "insumos", label: "Insumos", icon: Package },
  { value: "proveedores", label: "Proveedores", icon: Receipt },
  { value: "renta", label: "Renta", icon: Building2 },
  { value: "retiro_efectivo", label: "Retiro", icon: Banknote },
  { value: "otro", label: "Otro", icon: Wallet },
];

export function PosExpenseModal({
  openShiftId,
  onClose,
  onExpenseCreated,
}: PosExpenseModalProps) {
  const { activeStaff, activeStaffName, activeBranch, requestAdminApproval } =
    useStaffSession();

  const [category, setCategory] =
    useState<CashMovementCategory>("pago_servicios");
  const [concept, setConcept] = useState("");
  const [amount, setAmount] = useState("");
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("efectivo");
  const [notes, setNotes] = useState("");
  const [isSaving, setIsSaving] = useState(false);

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const numericAmount = Number(amount) || 0;
    if (!concept.trim() || numericAmount <= 0) return;

    requestAdminApproval({
      title: "Autorizar salida de dinero",
      description: `Registrar gasto de ${financialCalculatorService.formatMXN(numericAmount)} (${concept.trim()}).`,
      requiredPermission: "can_manage_expenses",
      requireReason: false,
      onApproved: async (authorizedBy) => {
        setIsSaving(true);
        try {
          const supabase = createSupabaseBrowserClient();
          const posRepo = new PosRepository(supabase);
          const created = await posRepo.createCashMovement({
            branch_id: activeBranch?.id ?? null,
            shift_id: openShiftId,
            staff_id: activeStaff?.id ?? null,
            staff_name: activeStaffName,
            category,
            concept,
            amount: numericAmount,
            payment_method: paymentMethod,
            authorized_by: authorizedBy,
            notes,
          });
          onExpenseCreated(created);
          onClose();
        } finally {
          setIsSaving(false);
        }
      },
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-stretch justify-center bg-white sm:items-center sm:bg-[#18181B]/75 sm:p-4 sm:backdrop-blur-xs">
      <form
        onSubmit={handleSubmit}
        className="flex h-[100dvh] w-full flex-col bg-white sm:h-auto sm:max-h-[92dvh] sm:max-w-lg sm:overflow-hidden sm:rounded-2xl sm:shadow-2xl"
      >
        <div className="flex shrink-0 items-center justify-between border-b border-[#E4E4E7] bg-white px-5 pb-4 pt-[max(1rem,env(safe-area-inset-top))] sm:px-6 sm:pt-4">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#FFF0F4] text-[#E11D62]">
              <ArrowDownCircle className="h-5 w-5" />
            </span>
            <div>
              <p className="text-[10px] font-extrabold uppercase tracking-[0.2em] text-[#E11D62]">
                Control de Caja
              </p>
              <h2 className="text-fluid-section font-extrabold text-[#18181B]">
                Registrar Gasto / Salida
              </h2>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar ventana"
            className="rounded-xl p-2 text-zinc-400 hover:bg-zinc-100 hover:text-[#18181B]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto p-5 sm:p-6">
          {/* Categoría en botones táctiles */}
          <div>
            <label className="mb-2 block text-xs font-extrabold uppercase tracking-wider text-[#52525B]">
              1. ¿En qué se gastó?
            </label>
            <div className="grid grid-cols-3 gap-2">
              {EXPENSE_CATEGORIES.map((item) => {
                const Icon = item.icon;
                const active = category === item.value;
                return (
                  <button
                    key={item.value}
                    type="button"
                    onClick={() => setCategory(item.value)}
                    className={`flex flex-col items-center justify-center gap-1 rounded-xl border py-2.5 text-xs font-bold transition-all active:scale-95 ${
                      active
                        ? "border-[#E11D62] bg-[#FFF0F4] text-[#E11D62] shadow-xs"
                        : "border-[#E4E4E7] bg-white text-[#52525B] hover:border-zinc-300"
                    }`}
                  >
                    <Icon className="h-4 w-4" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Concepto y Monto */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-extrabold uppercase tracking-wider text-[#52525B]">
                2. Descripción corta *
              </label>
              <input
                type="text"
                required
                value={concept}
                onChange={(e) => setConcept(e.target.value)}
                placeholder="Ej. Bolsas, luz CFE, agua..."
                className="w-full rounded-xl border border-[#E4E4E7] bg-[#F8F9FA] px-3.5 py-2.5 text-sm text-[#18181B] focus:border-[#E11D62] focus:bg-white focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-extrabold uppercase tracking-wider text-[#52525B]">
                3. Monto ($) *
              </label>
              <input
                type="number"
                inputMode="decimal"
                step="0.01"
                min="1"
                required
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="0.00"
                className="tabular-nums w-full rounded-xl border border-[#E4E4E7] bg-[#F8F9FA] px-3.5 py-2.5 text-base font-extrabold text-[#18181B] focus:border-[#E11D62] focus:bg-white focus:outline-none"
              />
            </div>
          </div>

          {/* De dónde salió */}
          <div>
            <label className="mb-2 block text-xs font-extrabold uppercase tracking-wider text-[#52525B]">
              4. ¿De dónde salió el dinero?
            </label>
            <div className="grid grid-cols-3 gap-2">
              {PAYMENT_METHODS.map((pm) => (
                <button
                  key={pm.value}
                  type="button"
                  onClick={() => setPaymentMethod(pm.value)}
                  className={`flex flex-col items-center rounded-xl border py-2.5 text-xs font-bold transition-all ${
                    paymentMethod === pm.value
                      ? "border-[#18181B] bg-[#18181B] text-white"
                      : "border-[#E4E4E7] bg-white text-[#52525B]"
                  }`}
                >
                  <CreditCard className="mb-1 h-4 w-4" />
                  <span>{pm.label}</span>
                </button>
              ))}
            </div>
            {paymentMethod === "efectivo" && (
              <p className="mt-1.5 text-[11px] font-medium text-[#E11D62]">
                Se descontará automáticamente del efectivo esperado en tu corte
                de caja.
              </p>
            )}
          </div>

          {/* Notas opcionales */}
          <div>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Nota o número de recibo (opcional)"
              className="w-full rounded-xl border border-[#E4E4E7] bg-[#F8F9FA] px-3.5 py-2.5 text-sm text-[#18181B] focus:border-[#E11D62] focus:bg-white focus:outline-none"
            />
          </div>

          <div className="flex items-center gap-2 rounded-xl bg-[#F8F9FA] px-3.5 py-2 text-[11px] text-[#52525B]">
            <ShieldCheck className="h-4 w-4 shrink-0 text-[#E11D62]" />
            <span>
              Los gastos quedan registrados con autorización de perfil/PIN.
            </span>
          </div>
        </div>

        <div className="flex shrink-0 gap-2.5 border-t border-[#E4E4E7] bg-white px-5 pt-3.5 pb-[max(0.9rem,env(safe-area-inset-bottom))] sm:px-6 sm:py-4">
          <Button
            type="button"
            variant="outline"
            className="flex-1"
            onClick={onClose}
          >
            Cancelar
          </Button>
          <Button
            type="submit"
            variant="primary"
            size="lg"
            className="flex-[1.5]"
            isLoading={isSaving}
          >
            Guardar Salida
          </Button>
        </div>
      </form>
    </div>
  );
}
