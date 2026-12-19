"use client";

import {
  Activity,
  Banknote,
  Building2,
  Calculator,
  CheckCircle2,
  CreditCard,
  Loader2,
  Minus,
  Plus,
  ReceiptText,
  Search,
  ShoppingBag,
  Smartphone,
  Split,
  Trash2,
} from "lucide-react";
import { useMemo, useState } from "react";
import { DailyReconciliationModal } from "@/components/admin/pos-checkout/daily-reconciliation-modal";
import { PointHealthModal } from "@/components/admin/pos-checkout/point-health-modal";
import { PointWaitingModal } from "@/components/admin/pos-checkout/point-waiting-modal";
import { PosTicketModal } from "@/components/admin/pos-checkout/pos-ticket-modal";
import { useStaffSession } from "@/components/admin/staff-session-context";
import { Button } from "@/components/ui/button";
import type {
  ManualPaymentLegInput,
  PosOrder,
  PosOrderWithDetails,
  PosPaymentMode,
} from "@/domain/types/pos-checkout.types";
import type { Product } from "@/domain/types/product.types";

interface UnifiedPosCheckoutProps {
  readonly initialProducts: readonly Product[];
  readonly initialRecentOrders: readonly PosOrder[];
  readonly paymentRuntimeMode: "MOCK" | "SANDBOX" | "PRODUCTION";
}

interface CheckoutCartItem {
  readonly product: Product;
  readonly quantity: number;
  readonly discountAmount: number;
  readonly size: string;
  readonly color: string;
}

function formatMxn(amount: number): string {
  return new Intl.NumberFormat("es-MX", {
    style: "currency",
    currency: "MXN",
  }).format(Number(amount) || 0);
}

export function UnifiedPosCheckout({
  initialProducts,
  initialRecentOrders,
  paymentRuntimeMode,
}: UnifiedPosCheckoutProps) {
  const { activeStaff, activeStaffName, activeBranch } = useStaffSession();

  const [products, setProducts] = useState<Product[]>([...initialProducts]);
  const [recentOrders, setRecentOrders] = useState<PosOrder[]>([
    ...initialRecentOrders,
  ]);
  const [search, setSearch] = useState("");
  const [cart, setCart] = useState<CheckoutCartItem[]>([]);

  // Datos de cliente y descuento global
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [globalDiscount, setGlobalDiscount] = useState("0");
  const [notes, setNotes] = useState("");

  // Selector multipago
  const [paymentMode, setPaymentMode] = useState<PosPaymentMode>("cash");
  const [cashReceived, setCashReceived] = useState("");
  const [transferRef, setTransferRef] = useState("");

  // Pago mixto (efectivo + transferencia + Point Smart 2 o terminal manual)
  const [mixedCash, setMixedCash] = useState("0");
  const [mixedTransfer, setMixedTransfer] = useState("0");
  const [mixedTransferRef, setMixedTransferRef] = useState("");
  const [mixedCardViaPoint, setMixedCardViaPoint] = useState(true);

  // Estado de orden activa / modales
  const [pendingOrder, setPendingOrder] = useState<PosOrderWithDetails | null>(
    null
  );
  const [waitingPointState, setWaitingPointState] = useState<{
    order: PosOrderWithDetails;
    intentId: string | null;
    amountToCharge: number;
  } | null>(null);
  const [ticketOrder, setTicketOrder] = useState<PosOrderWithDetails | null>(
    null
  );
  const [isReconciliationOpen, setIsReconciliationOpen] = useState(false);
  const [isHealthOpen, setIsHealthOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error" | "warning";
    text: string;
  } | null>(null);

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter((p) => {
      if (!p.is_active) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        (p.size ?? "").toLowerCase().includes(q) ||
        (p.color ?? "").toLowerCase().includes(q)
      );
    });
  }, [products, search]);

  const subtotal = useMemo(
    () =>
      cart.reduce(
        (acc, item) => acc + Number(item.product.sale_price) * item.quantity,
        0
      ),
    [cart]
  );

  const itemDiscounts = useMemo(
    () => cart.reduce((acc, item) => acc + Number(item.discountAmount), 0),
    [cart]
  );

  const numericGlobalDiscount = Math.max(0, Number(globalDiscount) || 0);
  const totalDiscount = Math.min(subtotal, itemDiscounts + numericGlobalDiscount);
  const grandTotal = Math.max(0, Math.round((subtotal - totalDiscount) * 100) / 100);

  const mixedCardRemaining = useMemo(() => {
    const cashPart = Math.max(0, Number(mixedCash) || 0);
    const transferPart = Math.max(0, Number(mixedTransfer) || 0);
    return Math.max(
      0,
      Math.round((grandTotal - cashPart - transferPart) * 100) / 100
    );
  }, [grandTotal, mixedCash, mixedTransfer]);

  const addToCart = (product: Product) => {
    setFeedback(null);
    setCart((prev) => {
      const existing = prev.find((i) => i.product.id === product.id);
      if (existing) {
        if (existing.quantity >= product.stock) {
          setFeedback({
            type: "warning",
            text: `Stock máximo alcanzado para ${product.name} (${product.stock}).`,
          });
          return prev;
        }
        return prev.map((i) =>
          i.product.id === product.id ? { ...i, quantity: i.quantity + 1 } : i
        );
      }
      if (product.stock <= 0) {
        setFeedback({
          type: "error",
          text: `${product.name} no tiene stock disponible.`,
        });
        return prev;
      }
      return [
        ...prev,
        {
          product,
          quantity: 1,
          discountAmount: 0,
          size: product.size ?? "",
          color: product.color ?? "",
        },
      ];
    });
  };

  const updateCartItem = (
    productId: string,
    patch: Partial<Omit<CheckoutCartItem, "product">>
  ) => {
    setCart((prev) =>
      prev
        .map((item) => {
          if (item.product.id !== productId) return item;
          const nextQty =
            patch.quantity !== undefined
              ? Math.min(item.product.stock, Math.max(0, patch.quantity))
              : item.quantity;
          return { ...item, ...patch, quantity: nextQty };
        })
        .filter((item) => item.quantity > 0)
    );
  };

  const resetAfterPaidOrder = (paidOrder: PosOrderWithDetails) => {
    // Descontar stock localmente para reflejo inmediato en UI
    setProducts((prev) =>
      prev.map((prod) => {
        const soldItem = paidOrder.items.find((i) => i.product_id === prod.id);
        if (!soldItem) return prod;
        return {
          ...prod,
          stock: Math.max(0, prod.stock - soldItem.quantity),
        };
      })
    );
    setRecentOrders((prev) => [
      paidOrder,
      ...prev.filter((o) => o.id !== paidOrder.id),
    ]);
    setCart([]);
    setCustomerName("");
    setCustomerPhone("");
    setGlobalDiscount("0");
    setNotes("");
    setCashReceived("");
    setTransferRef("");
    setMixedCash("0");
    setMixedTransfer("0");
    setMixedTransferRef("");
    setPendingOrder(null);
    setWaitingPointState(null);
    setTicketOrder(paidOrder);
    setFeedback({
      type: "success",
      text: `Venta ${paidOrder.folio} confirmada. Ticket unificado generado.`,
    });
  };

  const ensurePendingOrder = async (): Promise<PosOrderWithDetails> => {
    if (
      pendingOrder &&
      (pendingOrder.status === "pending_payment" ||
        pendingOrder.status === "partially_paid")
    ) {
      return pendingOrder;
    }

    const res = await fetch("/api/pos/orders", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        branch_id: activeBranch?.id ?? null,
        staff_id: activeStaff?.id ?? null,
        staff_name: activeStaffName || "Cajero",
        customer_name: customerName.trim() || "Público General",
        customer_phone: customerPhone.trim(),
        payment_mode: paymentMode,
        global_discount: numericGlobalDiscount,
        notes: notes.trim(),
        items: cart.map((item) => ({
          product_id: item.product.id,
          quantity: item.quantity,
          discount_amount: item.discountAmount,
          size: item.size.trim() || null,
          color: item.color.trim() || null,
        })),
      }),
    });

    const data = await res.json();
    if (!res.ok || !data.order) {
      throw new Error(data.error || "No se pudo crear la orden pendiente.");
    }
    setPendingOrder(data.order);
    return data.order as PosOrderWithDetails;
  };

  const handleCheckoutSubmit = async () => {
    if (cart.length === 0) {
      setFeedback({
        type: "error",
        text: "Agrega al menos una prenda o producto al carrito.",
      });
      return;
    }

    setIsSubmitting(true);
    setFeedback(null);

    try {
      const order = await ensurePendingOrder();

      // 1. EFECTIVO o TRANSFERENCIA directo (nunca depende de Point Smart 2)
      if (paymentMode === "cash" || paymentMode === "transfer") {
        const leg: ManualPaymentLegInput =
          paymentMode === "cash"
            ? {
                method: "cash",
                amount: Number(order.total_amount),
                cash_received:
                  Number(cashReceived) >= Number(order.total_amount)
                    ? Number(cashReceived)
                    : Number(order.total_amount),
              }
            : {
                method: "transfer",
                amount: Number(order.total_amount),
                transfer_reference: transferRef.trim() || undefined,
              };

        const confirmRes = await fetch(
          `/api/pos/orders/${order.id}/confirm-manual`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              legs: [leg],
              staff_name: activeStaffName || "Cajero",
            }),
          }
        );

        const confirmData = await confirmRes.json();
        if (!confirmRes.ok) {
          throw new Error(
            confirmData.error || "Error al confirmar el pago en caja."
          );
        }

        resetAfterPaidOrder(confirmData.order);
        return;
      }

      // 2. TARJETA VÍA POINT SMART 2
      if (paymentMode === "point_api") {
        const chargeRes = await fetch(
          `/api/pos/orders/${order.id}/point-charge`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              amount: Number(order.total_amount),
              print_on_terminal: false,
            }),
          }
        );

        const chargeData = await chargeRes.json();
        if (!chargeRes.ok) {
          // Incluso si falla el envío inicial, abrir modal de espera con contingencia lista
          setWaitingPointState({
            order,
            intentId: null,
            amountToCharge: Number(order.total_amount),
          });
          setFeedback({
            type: "error",
            text:
              chargeData.error ||
              "Error al conectar con Point Smart 2. Usa reintento o contingencia manual.",
          });
          return;
        }

        setWaitingPointState({
          order: chargeData.order,
          intentId:
            chargeData.intent?.intentId ??
            chargeData.payment?.external_intent_id ??
            null,
          amountToCharge: Number(order.total_amount),
        });
        return;
      }

      // 3. PAGO MIXTO
      if (paymentMode === "mixed") {
        const cashPart = Math.max(0, Number(mixedCash) || 0);
        const transferPart = Math.max(0, Number(mixedTransfer) || 0);
        const manualLegs: ManualPaymentLegInput[] = [];

        if (cashPart > 0) {
          manualLegs.push({
            method: "cash",
            amount: cashPart,
            cash_received: cashPart,
          });
        }
        if (transferPart > 0) {
          manualLegs.push({
            method: "transfer",
            amount: transferPart,
            transfer_reference: mixedTransferRef.trim() || undefined,
          });
        }

        if (mixedCardRemaining > 0 && !mixedCardViaPoint) {
          manualLegs.push({
            method: "manual_terminal",
            amount: mixedCardRemaining,
          });
        }

        let currentOrder = order;

        if (manualLegs.length > 0) {
          const manualRes = await fetch(
            `/api/pos/orders/${order.id}/confirm-manual`,
            {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                legs: manualLegs,
                staff_name: activeStaffName || "Cajero",
                allow_partial: mixedCardRemaining > 0 && mixedCardViaPoint,
              }),
            }
          );

          const manualData = await manualRes.json();
          if (!manualRes.ok) {
            throw new Error(
              manualData.error || "Error al registrar tramos de pago mixto."
            );
          }

          currentOrder = manualData.order;
          if (manualData.fullyPaid) {
            resetAfterPaidOrder(currentOrder);
            return;
          }
        }

        // Enviar el saldo restante a Point Smart 2
        if (mixedCardRemaining > 0 && mixedCardViaPoint) {
          const chargeRes = await fetch(
            `/api/pos/orders/${currentOrder.id}/point-charge`,
            {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                amount: mixedCardRemaining,
                print_on_terminal: false,
              }),
            }
          );

          const chargeData = await chargeRes.json();
          if (!chargeRes.ok) {
            setWaitingPointState({
              order: currentOrder,
              intentId: null,
              amountToCharge: mixedCardRemaining,
            });
            setFeedback({
              type: "error",
              text:
                chargeData.error ||
                "Error al enviar el saldo a Point Smart 2. Usa contingencia manual.",
            });
            return;
          }

          setWaitingPointState({
            order: chargeData.order,
            intentId:
              chargeData.intent?.intentId ??
              chargeData.payment?.external_intent_id ??
              null,
            amountToCharge: mixedCardRemaining,
          });
        }
      }
    } catch (err) {
      setFeedback({
        type: "error",
        text: err instanceof Error ? err.message : "Error al cobrar la orden.",
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleOpenRecentTicket = async (orderId: string) => {
    try {
      const res = await fetch(`/api/pos/orders/${orderId}`, {
        cache: "no-store",
      });
      if (!res.ok) return;
      const data = await res.json();
      if (data.order) {
        setTicketOrder(data.order);
      }
    } catch {
      // Silencioso
    }
  };

  return (
    <div className="space-y-5">
      {/* Encabezado operativo */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-zinc-200 bg-white p-4 shadow-xs">
        <div>
          <div className="flex items-center gap-2">
            <span className="rounded-full bg-[#FFF0F4] px-2.5 py-0.5 text-[11px] font-extrabold uppercase tracking-wider text-[#E11D62]">
              POS Unificado
            </span>
            <span className="rounded-full bg-zinc-900 px-2.5 py-0.5 text-[11px] font-bold text-white">
              Point: {paymentRuntimeMode}
            </span>
          </div>
          <h1 className="mt-1 text-xl font-extrabold text-zinc-900">
            Checkout Multipago &amp; Mercado Pago Point Smart 2
          </h1>
          <p className="text-xs text-zinc-500">
            Catálogo, stock y tickets emitidos 100% desde la app. Terminal Point
            desacoplada con respaldo de caja.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setIsHealthOpen(true)}
            className="gap-1.5 text-xs font-bold"
          >
            <Activity className="h-4 w-4 text-[#E11D62]" />
            Diagnóstico Point
          </Button>
          <Button
            type="button"
            size="sm"
            onClick={() => setIsReconciliationOpen(true)}
            className="gap-1.5 bg-zinc-900 text-xs font-bold text-white hover:bg-zinc-800"
          >
            <Calculator className="h-4 w-4" />
            Corte del Día
          </Button>
        </div>
      </div>

      {feedback && (
        <div
          className={`flex items-center justify-between rounded-xl border px-4 py-3 text-xs font-semibold ${
            feedback.type === "success"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
              : feedback.type === "warning"
                ? "border-amber-200 bg-amber-50 text-amber-900"
                : "border-red-200 bg-red-50 text-red-800"
          }`}
        >
          <span>{feedback.text}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="ml-3 font-bold underline"
          >
            Cerrar
          </button>
        </div>
      )}

      {/* Grid principal: Catálogo izquierda + Carrito & Multipago derecha */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        {/* Catálogo fuente única de verdad */}
        <div className="space-y-4 xl:col-span-7">
          <div className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-xs">
            <div className="relative mb-4">
              <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-zinc-400" />
              <input
                type="text"
                placeholder="Buscar por nombre, SKU, talla o color..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full rounded-xl border border-zinc-200 bg-zinc-50 py-2.5 pr-4 pl-10 text-sm focus:border-[#E11D62] focus:bg-white focus:outline-none"
              />
            </div>

            <div className="grid max-h-[560px] grid-cols-1 gap-2.5 overflow-y-auto pr-1 sm:grid-cols-2">
              {filteredProducts.map((product) => {
                const inCart = cart.find((i) => i.product.id === product.id);
                return (
                  <button
                    key={product.id}
                    type="button"
                    disabled={product.stock <= 0}
                    onClick={() => addToCart(product)}
                    className={`flex items-center justify-between gap-3 rounded-xl border p-3 text-left transition ${
                      product.stock <= 0
                        ? "cursor-not-allowed border-zinc-200 bg-zinc-50 opacity-50"
                        : inCart
                          ? "border-[#E11D62] bg-[#FFF0F4]/60"
                          : "border-zinc-200 bg-white hover:border-zinc-400"
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-bold text-zinc-900">
                        {product.name}
                      </p>
                      <p className="text-[11px] font-mono text-zinc-500">
                        {product.sku}
                        {product.size ? ` • T:${product.size}` : ""}
                        {product.color ? ` • ${product.color}` : ""}
                      </p>
                      <p className="mt-1 text-xs font-semibold text-zinc-600">
                        Stock:{" "}
                        <span
                          className={
                            product.stock <= 2
                              ? "font-bold text-red-600"
                              : "text-zinc-900"
                          }
                        >
                          {product.stock}
                        </span>
                      </p>
                    </div>
                    <div className="shrink-0 text-right tabular-nums">
                      <p className="text-sm font-extrabold text-[#E11D62]">
                        {formatMxn(product.sale_price)}
                      </p>
                      {inCart && (
                        <span className="mt-1 inline-block rounded-full bg-[#E11D62] px-2 py-0.5 text-[10px] font-bold text-white">
                          {inCart.quantity} en carrito
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Últimos tickets emitidos */}
          <div className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-xs">
            <h2 className="mb-3 flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-zinc-500">
              <ReceiptText className="h-4 w-4 text-[#E11D62]" />
              Últimos Tickets Emitidos
            </h2>
            {recentOrders.length === 0 ? (
              <p className="text-xs text-zinc-500">
                Aún no hay tickets emitidos en este módulo.
              </p>
            ) : (
              <div className="divide-y divide-zinc-100">
                {recentOrders.slice(0, 6).map((ord) => (
                  <div
                    key={ord.id}
                    className="flex items-center justify-between py-2 text-xs"
                  >
                    <div>
                      <span className="font-mono font-bold text-zinc-900">
                        {ord.folio}
                      </span>
                      <span className="ml-2 text-zinc-500">
                        {ord.customer_name} • {ord.payment_mode}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-zinc-900 tabular-nums">
                        {formatMxn(ord.total_amount)}
                      </span>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => handleOpenRecentTicket(ord.id)}
                        className="h-7 px-2 text-[11px]"
                      >
                        Ver Ticket
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Panel derecho: Carrito + Multipago */}
        <div className="space-y-4 xl:col-span-5">
          <div className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-xs">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="flex items-center gap-2 text-sm font-extrabold text-zinc-900">
                <ShoppingBag className="h-4 w-4 text-[#E11D62]" />
                Carrito ({cart.reduce((a, b) => a + b.quantity, 0)})
              </h2>
              {pendingOrder && (
                <span className="rounded-full bg-amber-100 px-2.5 py-0.5 font-mono text-[11px] font-bold text-amber-900">
                  Orden abierta: {pendingOrder.folio}
                </span>
              )}
            </div>

            {cart.length === 0 ? (
              <div className="rounded-xl border border-dashed border-zinc-300 bg-zinc-50 p-6 text-center text-xs text-zinc-500">
                Selecciona prendas del catálogo para iniciar el cobro.
              </div>
            ) : (
              <div className="max-h-60 space-y-2.5 overflow-y-auto pr-1">
                {cart.map((item) => (
                  <div
                    key={item.product.id}
                    className="rounded-xl border border-zinc-200 bg-zinc-50/70 p-2.5 text-xs"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="font-bold text-zinc-900">
                          {item.product.name}
                        </p>
                        <p className="font-mono text-[10px] text-zinc-500">
                          {item.product.sku} •{" "}
                          {formatMxn(item.product.sale_price)} c/u
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          updateCartItem(item.product.id, { quantity: 0 })
                        }
                        className="text-zinc-400 hover:text-red-600"
                        aria-label="Quitar artículo"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>

                    <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() =>
                            updateCartItem(item.product.id, {
                              quantity: item.quantity - 1,
                            })
                          }
                          className="rounded border border-zinc-300 bg-white p-1"
                        >
                          <Minus className="h-3 w-3" />
                        </button>
                        <span className="w-7 text-center font-bold tabular-nums">
                          {item.quantity}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            updateCartItem(item.product.id, {
                              quantity: item.quantity + 1,
                            })
                          }
                          className="rounded border border-zinc-300 bg-white p-1"
                        >
                          <Plus className="h-3 w-3" />
                        </button>
                      </div>

                      <div className="flex items-center gap-1.5">
                        <input
                          type="text"
                          placeholder="Talla"
                          value={item.size}
                          onChange={(e) =>
                            updateCartItem(item.product.id, {
                              size: e.target.value,
                            })
                          }
                          className="w-14 rounded border border-zinc-200 bg-white px-1.5 py-0.5 text-[11px]"
                        />
                        <input
                          type="text"
                          placeholder="Color"
                          value={item.color}
                          onChange={(e) =>
                            updateCartItem(item.product.id, {
                              color: e.target.value,
                            })
                          }
                          className="w-16 rounded border border-zinc-200 bg-white px-1.5 py-0.5 text-[11px]"
                        />
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* Cliente y descuento */}
            <div className="mt-4 grid grid-cols-1 gap-2 border-t border-zinc-200 pt-3 sm:grid-cols-2">
              <input
                type="text"
                placeholder="Nombre cliente (opcional)"
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                className="rounded-lg border border-zinc-200 px-3 py-2 text-xs"
              />
              <input
                type="tel"
                placeholder="WhatsApp (para ticket)"
                value={customerPhone}
                onChange={(e) => setCustomerPhone(e.target.value)}
                className="rounded-lg border border-zinc-200 px-3 py-2 text-xs"
              />
              <div className="flex items-center gap-2 sm:col-span-2">
                <label className="text-xs font-semibold text-zinc-600">
                  Descuento global ($):
                </label>
                <input
                  type="number"
                  min="0"
                  step="1"
                  value={globalDiscount}
                  onChange={(e) => setGlobalDiscount(e.target.value)}
                  className="w-24 rounded-lg border border-zinc-200 px-2.5 py-1.5 text-xs font-bold tabular-nums"
                />
              </div>
            </div>

            {/* Método de pago */}
            <div className="mt-4 space-y-3 border-t border-zinc-200 pt-3">
              <p className="text-[11px] font-bold uppercase tracking-wider text-zinc-500">
                Método de cobro
              </p>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {[
                  { id: "cash", label: "Efectivo", icon: Banknote },
                  { id: "point_api", label: "Point Smart 2", icon: Smartphone },
                  { id: "transfer", label: "Transferencia", icon: Building2 },
                  { id: "mixed", label: "Pago Mixto", icon: Split },
                ].map((opt) => {
                  const Icon = opt.icon;
                  const active = paymentMode === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setPaymentMode(opt.id as PosPaymentMode)}
                      className={`flex flex-col items-center gap-1 rounded-xl border p-2.5 text-[11px] font-bold transition ${
                        active
                          ? "border-[#E11D62] bg-[#FFF0F4] text-[#E11D62]"
                          : "border-zinc-200 bg-white text-zinc-700 hover:border-zinc-400"
                      }`}
                    >
                      <Icon className="h-4 w-4" />
                      {opt.label}
                    </button>
                  );
                })}
              </div>

              {paymentMode === "cash" && (
                <div className="rounded-xl border border-zinc-200 bg-zinc-50 p-3">
                  <label className="mb-1 block text-xs font-semibold text-zinc-700">
                    Efectivo recibido (MXN)
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    placeholder={String(grandTotal)}
                    value={cashReceived}
                    onChange={(e) => setCashReceived(e.target.value)}
                    className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm font-bold tabular-nums"
                  />
                  {Number(cashReceived) > grandTotal && grandTotal > 0 && (
                    <p className="mt-1.5 text-xs font-bold text-emerald-700 tabular-nums">
                      Cambio a entregar:{" "}
                      {formatMxn(Number(cashReceived) - grandTotal)}
                    </p>
                  )}
                </div>
              )}

              {paymentMode === "transfer" && (
                <div className="rounded-xl border border-zinc-200 bg-zinc-50 p-3">
                  <label className="mb-1 block text-xs font-semibold text-zinc-700">
                    Folio / Referencia bancaria
                  </label>
                  <input
                    type="text"
                    placeholder="Ej. SPEI-004812"
                    value={transferRef}
                    onChange={(e) => setTransferRef(e.target.value)}
                    className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-xs"
                  />
                </div>
              )}

              {paymentMode === "mixed" && (
                <div className="space-y-2 rounded-xl border border-zinc-200 bg-zinc-50 p-3 text-xs">
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="mb-1 block font-semibold text-zinc-700">
                        Efectivo ($)
                      </label>
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        value={mixedCash}
                        onChange={(e) => setMixedCash(e.target.value)}
                        className="w-full rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5 font-bold"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block font-semibold text-zinc-700">
                        Transferencia ($)
                      </label>
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        value={mixedTransfer}
                        onChange={(e) => setMixedTransfer(e.target.value)}
                        className="w-full rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5 font-bold"
                      />
                    </div>
                  </div>
                  <input
                    type="text"
                    placeholder="Referencia transferencia (si aplica)"
                    value={mixedTransferRef}
                    onChange={(e) => setMixedTransferRef(e.target.value)}
                    className="w-full rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5"
                  />
                  <div className="flex items-center justify-between rounded-lg bg-white px-3 py-2 border border-zinc-200">
                    <span className="font-semibold text-zinc-700">
                      Restante tarjeta: <strong>{formatMxn(mixedCardRemaining)}</strong>
                    </span>
                    <label className="flex items-center gap-1.5 text-[11px] font-semibold">
                      <input
                        type="checkbox"
                        checked={mixedCardViaPoint}
                        onChange={(e) => setMixedCardViaPoint(e.target.checked)}
                      />
                      Enviar a Point API
                    </label>
                  </div>
                </div>
              )}
            </div>

            {/* Totales y botón cobrar */}
            <div className="mt-4 space-y-1.5 border-t border-zinc-200 pt-3 text-xs tabular-nums">
              <div className="flex justify-between text-zinc-600">
                <span>Subtotal</span>
                <span>{formatMxn(subtotal)}</span>
              </div>
              {totalDiscount > 0 && (
                <div className="flex justify-between text-emerald-700">
                  <span>Descuentos</span>
                  <span>-{formatMxn(totalDiscount)}</span>
                </div>
              )}
              <div className="flex justify-between pt-1 text-lg font-extrabold text-zinc-900">
                <span>Total a cobrar</span>
                <span className="text-[#E11D62]">{formatMxn(grandTotal)}</span>
              </div>
            </div>

            <Button
              type="button"
              disabled={isSubmitting || cart.length === 0}
              onClick={handleCheckoutSubmit}
              className="mt-4 h-12 w-full gap-2 bg-[#E11D62] text-sm font-extrabold text-white hover:bg-[#BE124C]"
            >
              {isSubmitting ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : paymentMode === "point_api" ? (
                <CreditCard className="h-4 w-4" />
              ) : (
                <CheckCircle2 className="h-4 w-4" />
              )}
              {paymentMode === "point_api"
                ? `Enviar ${formatMxn(grandTotal)} a Point Smart 2`
                : `Cobrar ${formatMxn(grandTotal)} y Emitir Ticket`}
            </Button>
          </div>
        </div>
      </div>

      {/* Modal de espera Point Smart 2 + 3 botones de contingencia */}
      {waitingPointState && (
        <PointWaitingModal
          order={waitingPointState.order}
          intentId={waitingPointState.intentId}
          amountToCharge={waitingPointState.amountToCharge}
          providerMode={paymentRuntimeMode}
          staffName={activeStaffName || "Cajero"}
          onOrderPaid={resetAfterPaidOrder}
          onOrderUpdated={(updated) => {
            setPendingOrder(updated);
            setWaitingPointState((prev) =>
              prev ? { ...prev, order: updated } : null
            );
          }}
          onCancelledReturnToEdit={(updated, warning) => {
            setPendingOrder(updated);
            setWaitingPointState(null);
            setFeedback({
              type: warning ? "warning" : "success",
              text:
                warning ||
                `Intento Point cancelado en ${updated.folio}. Tu carrito sigue intacto para elegir otro método.`,
            });
          }}
        />
      )}

      {/* Modal de Ticket Unificado (58mm/80mm + WhatsApp + PDF) */}
      {ticketOrder && (
        <PosTicketModal
          order={ticketOrder}
          onClose={() => setTicketOrder(null)}
        />
      )}

      {/* Modal de Corte del Día / Conciliación */}
      {isReconciliationOpen && (
        <DailyReconciliationModal
          staffName={activeStaffName || "Administrador"}
          onClose={() => setIsReconciliationOpen(false)}
        />
      )}

      {/* Modal de Diagnóstico Point Smart 2 */}
      {isHealthOpen && (
        <PointHealthModal onClose={() => setIsHealthOpen(false)} />
      )}
    </div>
  );
}
