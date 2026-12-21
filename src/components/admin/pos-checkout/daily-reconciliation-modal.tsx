"use client";

import {
  AlertTriangle,
  Banknote,
  Building2,
  CheckCircle2,
  CreditCard,
  Loader2,
  RefreshCw,
  ShieldAlert,
  Smartphone,
  X,
} from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import type { DailyReconciliationBreakdown } from "@/domain/types/pos-checkout.types";

interface DailyReconciliationModalProps {
  readonly staffName: string;
  readonly onClose: () => void;
}

function formatMxn(amount: number): string {
  return new Intl.NumberFormat("es-MX", {
    style: "currency",
    currency: "MXN",
  }).format(Number(amount) || 0);
}

export function DailyReconciliationModal({
  staffName,
  onClose,
}: DailyReconciliationModalProps) {
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [summary, setSummary] = useState<DailyReconciliationBreakdown | null>(
    null
  );
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [updatingAlertId, setUpdatingAlertId] = useState<string | null>(null);

  const loadSummary = useCallback(async (targetDate: string) => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/pos/reconciliation?date=${targetDate}`, {
        cache: "no-store",
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "No se pudo cargar el corte diario.");
      }
      setSummary(data.summary);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Error al cargar conciliación."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadSummary(date);
  }, [date, loadSummary]);

  const handleResolveAlert = async (
    alertId: string,
    status: "resolved" | "refunded"
  ) => {
    setUpdatingAlertId(alertId);
    try {
      const res = await fetch("/api/pos/reconciliation", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          alert_id: alertId,
          status,
          resolved_by: staffName,
          resolution_notes:
            status === "refunded"
              ? "Reembolso verificado/aplicado en Mercado Pago."
              : "Revisado y conciliado en corte diario.",
        }),
      });
      if (res.ok) {
        await loadSummary(date);
      }
    } finally {
      setUpdatingAlertId(null);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-[max(1rem,env(safe-area-inset-top))] backdrop-blur-xs">
      <div className="flex max-h-[calc(100dvh-env(safe-area-inset-top)-env(safe-area-inset-bottom)-2rem)] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-zinc-200 bg-[#18181B] px-5 py-4 text-white">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">
              Conciliación Rápida de Caja
            </p>
            <h3 className="text-lg font-extrabold">
              Corte del Día por Canal de Cobro
            </h3>
          </div>
          <div className="flex items-center gap-2">
            <input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 py-1.5 text-xs font-semibold text-white"
            />
            <button
              type="button"
              onClick={() => loadSummary(date)}
              aria-label="Actualizar corte"
              className="rounded-lg border border-zinc-700 bg-zinc-900 p-2 text-zinc-300 hover:text-white"
            >
              <RefreshCw className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Cerrar corte"
              className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Contenido */}
        <div className="flex-1 space-y-5 overflow-y-auto p-5">
          {loading ? (
            <div className="flex items-center justify-center py-12 text-zinc-500">
              <Loader2 className="mr-2 h-5 w-5 animate-spin text-[#E11D62]" />
              Calculando corte del día...
            </div>
          ) : error ? (
            <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
              {error}
            </div>
          ) : summary ? (
            <>
              {/* 4 canales separados */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-4">
                  <div className="flex items-center justify-between text-emerald-800">
                    <span className="text-xs font-bold uppercase">Efectivo</span>
                    <Banknote className="h-4 w-4" />
                  </div>
                  <p className="mt-2 text-2xl font-extrabold text-zinc-900 tabular-nums">
                    {formatMxn(summary.cashTotal)}
                  </p>
                  <p className="text-xs text-zinc-600">
                    {summary.cashCount} pago(s) registrados
                  </p>
                </div>

                <div className="rounded-xl border border-blue-200 bg-blue-50/70 p-4">
                  <div className="flex items-center justify-between text-blue-800">
                    <span className="text-xs font-bold uppercase">
                      Transferencia
                    </span>
                    <Building2 className="h-4 w-4" />
                  </div>
                  <p className="mt-2 text-2xl font-extrabold text-zinc-900 tabular-nums">
                    {formatMxn(summary.transferTotal)}
                  </p>
                  <p className="text-xs text-zinc-600">
                    {summary.transferCount} pago(s) registrados
                  </p>
                </div>

                <div className="rounded-xl border border-fuchsia-200 bg-[#FFF0F4] p-4">
                  <div className="flex items-center justify-between text-[#E11D62]">
                    <span className="text-xs font-bold uppercase">
                      Point Smart 2 (API)
                    </span>
                    <Smartphone className="h-4 w-4" />
                  </div>
                  <p className="mt-2 text-2xl font-extrabold text-zinc-900 tabular-nums">
                    {formatMxn(summary.pointApiTotal)}
                  </p>
                  <p className="text-xs text-zinc-600">
                    {summary.pointApiCount} cobro(s) automáticos vía API
                  </p>
                </div>

                <div className="rounded-xl border border-amber-200 bg-amber-50/80 p-4">
                  <div className="flex items-center justify-between text-amber-800">
                    <span className="text-xs font-bold uppercase">
                      Contingencia / Manual
                    </span>
                    <CreditCard className="h-4 w-4" />
                  </div>
                  <p className="mt-2 text-2xl font-extrabold text-zinc-900 tabular-nums">
                    {formatMxn(summary.manualContingencyTotal)}
                  </p>
                  <p className="text-xs text-zinc-600">
                    {summary.manualContingencyCount} cobro(s) en terminal externa
                  </p>
                </div>
              </div>

              {/* Gran Total */}
              <div className="flex items-center justify-between rounded-xl bg-zinc-900 px-5 py-4 text-white">
                <div>
                  <p className="text-xs font-semibold uppercase text-zinc-400">
                    Total Recaudado ({summary.paidOrdersCount} ventas pagadas)
                  </p>
                  <p className="text-2xl font-extrabold tabular-nums">
                    {formatMxn(summary.grandTotal)}
                  </p>
                </div>
                {summary.openAlertsCount > 0 ? (
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-red-500/20 px-3 py-1 text-xs font-bold text-red-300">
                    <AlertTriangle className="h-3.5 w-3.5" />
                    {summary.openAlertsCount} alerta(s) pendiente(s)
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/20 px-3 py-1 text-xs font-bold text-emerald-300">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Sin alertas de doble cobro
                  </span>
                )}
              </div>

              {/* Alertas de conciliación (Late Approval / Doble Cobro) */}
              <div className="space-y-2.5">
                <h4 className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-zinc-600">
                  <ShieldAlert className="h-4 w-4 text-red-600" />
                  Alertas de Conciliación y Pagos Tardíos
                </h4>

                {summary.alerts.length === 0 ? (
                  <p className="rounded-xl border border-zinc-200 bg-zinc-50 p-4 text-center text-xs text-zinc-500">
                    No hay alertas de conciliación registradas.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {summary.alerts.map((alert) => (
                      <div
                        key={alert.id}
                        className={`rounded-xl border p-3.5 text-xs ${
                          alert.status === "open"
                            ? "border-red-300 bg-red-50/70"
                            : "border-zinc-200 bg-zinc-50"
                        }`}
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="space-y-1">
                            <div className="flex items-center gap-2">
                              <span className="rounded-full bg-red-100 px-2 py-0.5 text-[10px] font-bold uppercase text-red-800">
                                {alert.alert_type}
                              </span>
                              <span className="font-bold text-zinc-900 tabular-nums">
                                {formatMxn(alert.amount)}
                              </span>
                              <span className="text-[11px] uppercase text-zinc-500">
                                • {alert.status}
                              </span>
                            </div>
                            <p className="text-zinc-800">{alert.message}</p>
                            {alert.external_payment_id && (
                              <p className="font-mono text-[11px] text-zinc-500">
                                MP Payment ID: {alert.external_payment_id}
                              </p>
                            )}
                          </div>

                          {alert.status === "open" && (
                            <div className="flex shrink-0 flex-col gap-1.5">
                              <Button
                                type="button"
                                size="sm"
                                disabled={updatingAlertId === alert.id}
                                onClick={() =>
                                  handleResolveAlert(alert.id, "refunded")
                                }
                                className="h-7 bg-red-600 px-2.5 text-[11px] text-white hover:bg-red-700"
                              >
                                Marcar reembolsado
                              </Button>
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                disabled={updatingAlertId === alert.id}
                                onClick={() =>
                                  handleResolveAlert(alert.id, "resolved")
                                }
                                className="h-7 px-2.5 text-[11px]"
                              >
                                Resolver
                              </Button>
                            </div>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          ) : null}
        </div>
      </div>
    </div>
  );
}
