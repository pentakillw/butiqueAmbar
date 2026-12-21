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
  XCircle,
} from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import type {
  ManualPaymentLegInput,
  PosOrderWithDetails,
} from "@/domain/types/pos-checkout.types";

interface PointWaitingModalProps {
  readonly order: PosOrderWithDetails;
  readonly intentId: string | null;
  readonly amountToCharge: number;
  readonly providerMode: "MOCK" | "SANDBOX" | "PRODUCTION";
  readonly staffName: string;
  readonly allowPartialPayment?: boolean;
  readonly onOrderPaid: (paidOrder: PosOrderWithDetails) => void;
  readonly onCancelledReturnToEdit: (
    updatedOrder: PosOrderWithDetails,
    warning?: string | null
  ) => void;
  readonly onOrderUpdated: (updatedOrder: PosOrderWithDetails) => void;
}

type FallbackMethod = "cash" | "transfer" | "manual_terminal";

function formatMxn(amount: number): string {
  return new Intl.NumberFormat("es-MX", {
    style: "currency",
    currency: "MXN",
  }).format(Number(amount) || 0);
}

export function PointWaitingModal({
  order,
  intentId,
  amountToCharge,
  providerMode,
  staffName,
  allowPartialPayment = false,
  onOrderPaid,
  onCancelledReturnToEdit,
  onOrderUpdated,
}: PointWaitingModalProps) {
  const [elapsedSec, setElapsedSec] = useState(0);
  const [statusLabel, setStatusLabel] = useState(
    "Esperando pago en terminal Point Smart 2..."
  );
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [isBusy, setIsBusy] = useState(false);
  const [lastIntentId, setLastIntentId] = useState<string | null>(intentId);

  // Panel de Contingencia Manual (Acción C)
  const [showFallbackForm, setShowFallbackForm] = useState(false);
  const [fallbackMethod, setFallbackMethod] =
    useState<FallbackMethod>("manual_terminal");
  const [cashReceived, setCashReceived] = useState(String(amountToCharge));
  const [transferRef, setTransferRef] = useState("");
  const [cardLast4, setCardLast4] = useState("");
  const [authCode, setAuthCode] = useState("");
  const [externalRef, setExternalRef] = useState("");

  useEffect(() => {
    setLastIntentId(intentId);
  }, [intentId]);

  // Contador de segundos en espera
  useEffect(() => {
    const timer = setInterval(() => {
      setElapsedSec((prev) => prev + 1);
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  // Polling en tiempo real del estado de la orden / terminal Point
  useEffect(() => {
    let active = true;
    const poll = async () => {
      try {
        const res = await fetch(`/api/pos/orders/${order.id}?sync=1`, {
          cache: "no-store",
        });
        if (!res.ok || !active) return;
        const data = (await res.json()) as {
          order?: PosOrderWithDetails;
        };
        if (!data.order || !active) return;

        onOrderUpdated(data.order);

        const latestPointPayment = data.order.payments.find(
          (p) =>
            p.method === "point_api" &&
            (!lastIntentId || p.external_intent_id === lastIntentId)
        );
        const isPartialApproved =
          allowPartialPayment &&
          data.order.status === "partially_paid" &&
          latestPointPayment?.status === "approved";

        if (data.order.status === "paid" || isPartialApproved) {
          setStatusLabel("¡Pago aprobado en Point Smart 2!");
          onOrderPaid(data.order);
          return;
        }

        if (latestPointPayment?.status === "rejected") {
          setErrorBanner(
            latestPointPayment.failure_reason ||
              "Tarjeta rechazada en terminal Point Smart 2."
          );
          setStatusLabel("Cobro rechazado en terminal");
        } else if (latestPointPayment?.status === "timeout") {
          setErrorBanner(
            latestPointPayment.failure_reason ||
              "Tiempo de espera agotado. Puedes reintentar o usar contingencia manual."
          );
          setStatusLabel("Timeout en terminal Point");
        } else if (latestPointPayment?.status === "processing") {
          setStatusLabel("Terminal lista: acerca, inserta o desliza tarjeta...");
        }
      } catch {
        // Silencioso: nunca trabar los controles de respaldo si hay microcorte de red
      }
    };

    const interval = setInterval(poll, 2500);
    return () => {
      active = false;
      clearInterval(interval);
    };
  }, [order.id, allowPartialPayment, lastIntentId, onOrderPaid, onOrderUpdated]);

  // Acción A: Cancelar intento en terminal
  const handleCancelPoint = async () => {
    setIsBusy(true);
    setErrorBanner(null);
    try {
      const res = await fetch(`/api/pos/orders/${order.id}/cancel-point`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          intent_id: lastIntentId,
          reason: "Cancelado por cajero desde pantalla de espera Point",
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "No se pudo cancelar el intento.");
      }
      onCancelledReturnToEdit(data.order, data.warning);
    } catch (err) {
      setErrorBanner(
        err instanceof Error ? err.message : "Error al cancelar intento Point."
      );
    } finally {
      setIsBusy(false);
    }
  };

  // Acción B: Reintentar envío a terminal (con idempotencia)
  const handleRetryPoint = async () => {
    setIsBusy(true);
    setErrorBanner(null);
    setElapsedSec(0);
    setStatusLabel("Reintentando envío a terminal Point Smart 2...");
    try {
      const res = await fetch(`/api/pos/orders/${order.id}/point-charge`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          amount: amountToCharge,
          retry: true,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Error al reintentar cobro en Point.");
      }
      if (data.order) {
        onOrderUpdated(data.order);
      }
      if (data.intent?.intentId) {
        setLastIntentId(data.intent.intentId);
      }
      setStatusLabel("Intento reenviado a terminal Point Smart 2.");
    } catch (err) {
      setErrorBanner(
        err instanceof Error ? err.message : "Error al reintentar envío."
      );
    } finally {
      setIsBusy(false);
    }
  };

  // Acción C: Cobrar por contingencia manual sin perder el carrito
  const handleConfirmFallback = async () => {
    setIsBusy(true);
    setErrorBanner(null);
    try {
      const leg: ManualPaymentLegInput =
        fallbackMethod === "cash"
          ? {
              method: "cash",
              amount: amountToCharge,
              cash_received: Number(cashReceived) || amountToCharge,
            }
          : fallbackMethod === "transfer"
            ? {
                method: "transfer",
                amount: amountToCharge,
                transfer_reference: transferRef.trim() || undefined,
              }
            : {
                method: "manual_terminal",
                amount: amountToCharge,
                card_last4: cardLast4.trim() || undefined,
                authorization_code: authCode.trim() || undefined,
                external_reference: externalRef.trim() || undefined,
              };

      const res = await fetch(`/api/pos/orders/${order.id}/fallback-manual`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          legs: [leg],
          staff_name: staffName,
          contingency_reason: "Respaldo de caja desde pantalla de espera Point",
          allow_partial: allowPartialPayment,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(
          data.error || "No se pudo completar el cobro de contingencia."
        );
      }
      onOrderPaid(data.order);
    } catch (err) {
      setErrorBanner(
        err instanceof Error ? err.message : "Error en contingencia manual."
      );
    } finally {
      setIsBusy(false);
    }
  };

  // Simulador rápido solo para modo MOCK
  const triggerMockWebhook = async (
    mockStatus: "approved" | "rejected" | "timeout"
  ) => {
    if (!lastIntentId) return;
    setIsBusy(true);
    setErrorBanner(null);
    try {
      const res = await fetch("/api/webhooks/mercadopago", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mock_intent_id: lastIntentId,
          mock_status: mockStatus,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Error al simular webhook MOCK.");
      }

      const orderRes = await fetch(`/api/pos/orders/${order.id}`, {
        cache: "no-store",
      });
      if (orderRes.ok) {
        const orderData = await orderRes.json();
        if (orderData.order) {
          onOrderUpdated(orderData.order);
          if (
            orderData.order.status === "paid" ||
            (allowPartialPayment && orderData.order.status === "partially_paid")
          ) {
            onOrderPaid(orderData.order);
          }
        }
      }
    } catch (err) {
      setErrorBanner(
        err instanceof Error ? err.message : "Error en simulación MOCK."
      );
    } finally {
      setIsBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-[max(1rem,env(safe-area-inset-top))] backdrop-blur-xs">
      <div className="max-h-[calc(100dvh-env(safe-area-inset-top)-env(safe-area-inset-bottom)-2rem)] w-full max-w-xl overflow-y-auto rounded-2xl border border-zinc-200 bg-white shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between bg-[#18181B] px-5 py-4 text-white">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#E11D62]">
              <Smartphone className="h-5 w-5" />
            </span>
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                Mercado Pago Point Smart 2 • {providerMode}
              </p>
              <h3 className="text-base font-extrabold">
                Cobro en Terminal — {order.folio}
              </h3>
            </div>
          </div>
          <div className="text-right tabular-nums">
            <p className="text-xs text-zinc-400">Monto a cobrar</p>
            <p className="text-xl font-extrabold text-[#FF2E5B]">
              {formatMxn(amountToCharge)}
            </p>
          </div>
        </div>

        {/* Estado en tiempo real */}
        <div className="space-y-4 p-5">
          <div className="flex items-center justify-between rounded-xl border border-zinc-200 bg-zinc-50 p-4">
            <div className="flex items-center gap-3">
              <Loader2 className="h-6 w-6 animate-spin text-[#E11D62]" />
              <div>
                <p className="text-sm font-bold text-zinc-900">{statusLabel}</p>
                <p className="text-xs text-zinc-500">
                  Intento: <span className="font-mono">{lastIntentId ?? "—"}</span>
                </p>
              </div>
            </div>
            <span className="rounded-full bg-zinc-200 px-3 py-1 font-mono text-xs font-bold text-zinc-800 tabular-nums">
              {elapsedSec}s
            </span>
          </div>

          {elapsedSec >= 45 && !errorBanner && (
            <div className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
              <p>
                La terminal está tardando más de lo normal. Puedes{" "}
                <strong>reintentar</strong> o usar{" "}
                <strong>contingencia manual</strong> para no detener la fila.
              </p>
            </div>
          )}

          {errorBanner && (
            <div className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-800">
              <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
              <p>{errorBanner}</p>
            </div>
          )}

          {/* Controles de simulación MOCK */}
          {providerMode === "MOCK" && lastIntentId && (
            <div className="rounded-xl border border-dashed border-indigo-300 bg-indigo-50/70 p-3">
              <p className="mb-2 text-[11px] font-bold uppercase tracking-wider text-indigo-800">
                Simulador MOCK de Point Smart 2
              </p>
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  size="sm"
                  disabled={isBusy}
                  onClick={() => triggerMockWebhook("approved")}
                  className="gap-1 bg-emerald-600 text-xs text-white hover:bg-emerald-700"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Simular Aprobado
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={isBusy}
                  onClick={() => triggerMockWebhook("rejected")}
                  className="gap-1 border-red-300 text-xs text-red-700 hover:bg-red-50"
                >
                  <XCircle className="h-3.5 w-3.5" />
                  Simular Rechazo
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={isBusy}
                  onClick={() => triggerMockWebhook("timeout")}
                  className="gap-1 border-amber-300 text-xs text-amber-800 hover:bg-amber-50"
                >
                  <AlertTriangle className="h-3.5 w-3.5" />
                  Simular Timeout
                </Button>
              </div>
            </div>
          )}

          {/* 3 ACCIONES SIEMPRE VISIBLES DE RESPALDO DE CAJA */}
          <div className="space-y-2.5 border-t border-zinc-200 pt-4">
            <p className="text-[11px] font-bold uppercase tracking-wider text-zinc-500">
              Respaldo de caja (siempre disponible)
            </p>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
              <Button
                type="button"
                variant="outline"
                disabled={isBusy}
                onClick={handleCancelPoint}
                className="justify-center gap-1.5 border-red-200 text-xs font-bold text-red-700 hover:bg-red-50"
              >
                <XCircle className="h-4 w-4" />
                Cancelar intento
              </Button>

              <Button
                type="button"
                variant="outline"
                disabled={isBusy}
                onClick={handleRetryPoint}
                className="justify-center gap-1.5 text-xs font-bold"
              >
                <RefreshCw className="h-4 w-4" />
                Reintentar envío
              </Button>

              <Button
                type="button"
                disabled={isBusy}
                onClick={() => setShowFallbackForm((prev) => !prev)}
                className="justify-center gap-1.5 bg-zinc-900 text-xs font-bold text-white hover:bg-zinc-800"
              >
                <ShieldAlert className="h-4 w-4" />
                Contingencia manual
              </Button>
            </div>
          </div>

          {/* Formulario expandible de Contingencia Manual */}
          {showFallbackForm && (
            <div className="space-y-3 rounded-xl border border-zinc-300 bg-zinc-50 p-4">
              <p className="text-xs font-bold text-zinc-800">
                Cobrar esta misma orden ({order.folio}) sin perder el carrito:
              </p>

              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => setFallbackMethod("cash")}
                  className={`flex flex-col items-center gap-1 rounded-xl border p-2.5 text-xs font-bold transition ${
                    fallbackMethod === "cash"
                      ? "border-[#E11D62] bg-[#FFF0F4] text-[#E11D62]"
                      : "border-zinc-200 bg-white text-zinc-700"
                  }`}
                >
                  <Banknote className="h-4 w-4" />
                  Efectivo
                </button>
                <button
                  type="button"
                  onClick={() => setFallbackMethod("transfer")}
                  className={`flex flex-col items-center gap-1 rounded-xl border p-2.5 text-xs font-bold transition ${
                    fallbackMethod === "transfer"
                      ? "border-[#E11D62] bg-[#FFF0F4] text-[#E11D62]"
                      : "border-zinc-200 bg-white text-zinc-700"
                  }`}
                >
                  <Building2 className="h-4 w-4" />
                  Transferencia
                </button>
                <button
                  type="button"
                  onClick={() => setFallbackMethod("manual_terminal")}
                  className={`flex flex-col items-center gap-1 rounded-xl border p-2.5 text-xs font-bold transition ${
                    fallbackMethod === "manual_terminal"
                      ? "border-[#E11D62] bg-[#FFF0F4] text-[#E11D62]"
                      : "border-zinc-200 bg-white text-zinc-700"
                  }`}
                >
                  <CreditCard className="h-4 w-4" />
                  Terminal manual
                </button>
              </div>

              {fallbackMethod === "cash" && (
                <div>
                  <label className="mb-1 block text-xs font-semibold text-zinc-700">
                    Efectivo recibido (MXN)
                  </label>
                  <input
                    type="number"
                    min={amountToCharge}
                    step="0.01"
                    value={cashReceived}
                    onChange={(e) => setCashReceived(e.target.value)}
                    className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm font-bold"
                  />
                  {Number(cashReceived) > amountToCharge && (
                    <p className="mt-1 text-xs font-semibold text-emerald-700">
                      Cambio a entregar:{" "}
                      {formatMxn(Number(cashReceived) - amountToCharge)}
                    </p>
                  )}
                </div>
              )}

              {fallbackMethod === "transfer" && (
                <div>
                  <label className="mb-1 block text-xs font-semibold text-zinc-700">
                    Folio / Referencia de transferencia (opcional)
                  </label>
                  <input
                    type="text"
                    placeholder="Ej. SPEI-984512"
                    value={transferRef}
                    onChange={(e) => setTransferRef(e.target.value)}
                    className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm"
                  />
                </div>
              )}

              {fallbackMethod === "manual_terminal" && (
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-zinc-700">
                      Últimos 4 dígitos
                    </label>
                    <input
                      type="text"
                      maxLength={4}
                      placeholder="4242"
                      value={cardLast4}
                      onChange={(e) => setCardLast4(e.target.value)}
                      className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-zinc-700">
                      Folio autorización
                    </label>
                    <input
                      type="text"
                      placeholder="AUTH123"
                      value={authCode}
                      onChange={(e) => setAuthCode(e.target.value)}
                      className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-zinc-700">
                      Ref. Mercado Pago
                    </label>
                    <input
                      type="text"
                      placeholder="Opcional"
                      value={externalRef}
                      onChange={(e) => setExternalRef(e.target.value)}
                      className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm"
                    />
                  </div>
                </div>
              )}

              <Button
                type="button"
                disabled={isBusy}
                onClick={handleConfirmFallback}
                className="w-full bg-[#E11D62] font-bold text-white hover:bg-[#BE124C]"
              >
                Confirmar cobro por contingencia y emitir ticket
              </Button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
