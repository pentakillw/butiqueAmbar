"use client";

import {
  AlertCircle,
  Ban,
  CheckCircle2,
  CreditCard,
  Lock,
  Minus,
  Plus,
  Search,
  ShoppingBag,
  Trash2,
  Unlock,
  Wallet,
  X,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useMemo, useState, type FormEvent } from "react";
import { useStaffSession } from "@/components/admin/staff-session-context";
import {
  ViewModeToggle,
  type AdminViewMode,
} from "@/components/admin/view-mode-toggle";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  PAYMENT_METHODS,
  PRODUCT_CATEGORIES,
} from "@/domain/constants/store.constants";
import type { PaymentMethod } from "@/domain/types/order.types";
import type {
  CashShift,
  PosSaleType,
  PosSaleWithDetails,
} from "@/domain/types/pos.types";
import type { Product, ProductCategory } from "@/domain/types/product.types";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { PosRepository } from "@/repositories/pos.repository";
import { financialCalculatorService } from "@/services/financial-calculator.service";

interface PosTerminalProps {
  readonly initialProducts: readonly Product[];
  readonly initialSales: readonly PosSaleWithDetails[];
  readonly openShift: CashShift | null;
}

interface PosCartItem {
  readonly product: Product;
  readonly quantity: number;
}

type PosTab = "vender" | "apartados" | "historial";

export function PosTerminal({
  initialProducts,
  initialSales,
  openShift,
}: PosTerminalProps) {
  const router = useRouter();
  const { activeStaff, activeStaffName, activeBranch, requestAdminApproval } =
    useStaffSession();

  const defaultLayawayPercent = activeBranch?.default_layaway_percent ?? 30;
  const layawayDaysLimit = activeBranch?.layaway_days_limit ?? 30;

  const [currentShift, setCurrentShift] = useState<CashShift | null>(openShift);
  const [openingCashInput, setOpeningCashInput] = useState("500");
  const [isOpeningCash, setIsOpeningCash] = useState(false);

  const [activeTab, setActiveTab] = useState<PosTab>("vender");
  const [viewMode, setViewMode] = useState<AdminViewMode>("cards");
  const [products, setProducts] = useState<Product[]>([...initialProducts]);
  const [sales, setSales] = useState<PosSaleWithDetails[]>([...initialSales]);
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState<ProductCategory | "todas">("todas");
  const [cart, setCart] = useState<PosCartItem[]>([]);
  const [isCheckoutOpen, setIsCheckoutOpen] = useState(false);

  const [saleType, setSaleType] = useState<PosSaleType>("contado");
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("efectivo");
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [layawayDeposit, setLayawayDeposit] = useState("");
  const [cashReceived, setCashReceived] = useState("");
  const [notes, setNotes] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const [paymentSale, setPaymentSale] = useState<PosSaleWithDetails | null>(
    null
  );
  const [abonoAmount, setAbonoAmount] = useState("");
  const [abonoMethod, setAbonoMethod] = useState<PaymentMethod>("efectivo");
  const [isSavingAbono, setIsSavingAbono] = useState(false);

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter((p) => {
      if (!p.is_active) return false;
      if (category !== "todas" && p.category !== category) return false;
      if (q) {
        return (
          p.name.toLowerCase().includes(q) || p.sku.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [products, category, search]);

  const activeLayaways = useMemo(
    () => sales.filter((s) => s.status === "Apartado"),
    [sales]
  );

  const cartTotal = useMemo(
    () =>
      cart.reduce(
        (acc, item) => acc + Number(item.product.sale_price) * item.quantity,
        0
      ),
    [cart]
  );

  const cartCount = useMemo(
    () => cart.reduce((acc, item) => acc + item.quantity, 0),
    [cart]
  );

  const minimumLayawayDeposit = useMemo(
    () =>
      financialCalculatorService.roundCurrency(
        (cartTotal * defaultLayawayPercent) / 100
      ),
    [cartTotal, defaultLayawayPercent]
  );

  const effectiveAmountToPay =
    saleType === "contado"
      ? cartTotal
      : Number(layawayDeposit) || minimumLayawayDeposit;

  const cashChange = useMemo(() => {
    const received = Number(cashReceived) || 0;
    if (paymentMethod !== "efectivo" || received <= 0) return 0;
    return Math.max(
      0,
      financialCalculatorService.roundCurrency(received - effectiveAmountToPay)
    );
  }, [cashReceived, paymentMethod, effectiveAmountToPay]);

  const handleOpenShiftInline = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setIsOpeningCash(true);
    try {
      const supabase = createSupabaseBrowserClient();
      const posRepo = new PosRepository(supabase);
      const created = await posRepo.openShift({
        branch_id: activeBranch?.id ?? null,
        staff_id: activeStaff?.id ?? null,
        staff_name: activeStaffName,
        opening_cash: Math.max(0, Number(openingCashInput) || 0),
      });
      setCurrentShift(created);
      router.refresh();
    } catch (error) {
      window.alert(
        error instanceof Error
          ? error.message
          : "No se pudo abrir el turno de caja."
      );
    } finally {
      setIsOpeningCash(false);
    }
  };

  // Medida de seguridad obligatoria: no permitir ventas sin abrir turno de caja
  if (!currentShift) {
    return (
      <div className="mx-auto max-w-lg py-4 sm:py-10">
        <div className="overflow-hidden rounded-3xl border border-[#E4E4E7] bg-white shadow-xl">
          <div className="bg-[#18181B] px-6 py-7 text-center text-white">
            <div className="mx-auto flex h-16 w-16 items-center justify-center overflow-hidden rounded-full border-2 border-[#FF2E5B] bg-zinc-800">
              {activeStaff?.avatar_url ? (
                <img
                  src={activeStaff.avatar_url}
                  alt={activeStaffName}
                  className="h-full w-full object-cover"
                />
              ) : (
                <Lock className="h-6 w-6 text-[#FF2E5B]" />
              )}
            </div>
            <p className="mt-3 text-[11px] font-bold uppercase tracking-[0.2em] text-[#FF6B8B]">
              Seguridad de Punto de Venta
            </p>
            <h1 className="mt-1 text-2xl font-extrabold">
              Abre tu caja para comenzar
            </h1>
            <p className="mt-1.5 text-xs text-zinc-400">
              Por control de efectivo y auditoría, es obligatorio abrir turno
              antes de registrar ventas o apartados.
            </p>
          </div>

          <form onSubmit={handleOpenShiftInline} className="space-y-4 p-6">
            <div className="flex items-center justify-between rounded-xl bg-[#F8F9FA] px-4 py-3 text-xs">
              <span className="text-[#52525B]">Responsable del turno</span>
              <strong className="text-[#18181B]">{activeStaffName}</strong>
            </div>

            {activeBranch && (
              <div className="flex items-center justify-between rounded-xl bg-[#F8F9FA] px-4 py-3 text-xs">
                <span className="text-[#52525B]">Sucursal</span>
                <strong className="text-[#18181B]">
                  {activeBranch.name} ({activeBranch.default_layaway_percent}%
                  apartado)
                </strong>
              </div>
            )}

            <div>
              <label className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-[#52525B]">
                Fondo inicial en efectivo en caja ($) *
              </label>
              <input
                type="number"
                step="0.01"
                min="0"
                required
                value={openingCashInput}
                onChange={(e) => setOpeningCashInput(e.target.value)}
                placeholder="Ej. 500.00"
                className="w-full rounded-xl border border-[#E4E4E7] bg-[#F8F9FA] px-4 py-3 text-center text-2xl font-extrabold text-[#18181B] focus:border-[#E11D62] focus:bg-white focus:outline-none"
              />
            </div>

            <Button
              type="submit"
              size="lg"
              isLoading={isOpeningCash}
              className="w-full"
            >
              <Unlock className="h-4 w-4" />
              <span>Abrir caja y entrar al POS</span>
            </Button>
          </form>
        </div>
      </div>
    );
  }

  const addToCart = (product: Product) => {
    if (product.stock <= 0) return;
    setCart((prev) => {
      const existing = prev.find((i) => i.product.id === product.id);
      if (existing) {
        const nextQty = Math.min(existing.quantity + 1, product.stock);
        return prev.map((i) =>
          i.product.id === product.id ? { ...i, quantity: nextQty } : i
        );
      }
      return [...prev, { product, quantity: 1 }];
    });
  };

  const updateCartQty = (productId: string, nextQty: number) => {
    setCart((prev) => {
      if (nextQty <= 0) {
        return prev.filter((i) => i.product.id !== productId);
      }
      return prev.map((i) =>
        i.product.id === productId
          ? { ...i, quantity: Math.min(nextQty, i.product.stock) }
          : i
      );
    });
  };

  const handleOpenCheckout = () => {
    setFeedback(null);
    setLayawayDeposit(String(minimumLayawayDeposit));
    setCashReceived("");
    setIsCheckoutOpen(true);
  };

  const handleCompleteSale = async () => {
    setFeedback(null);
    if (cart.length === 0) return;

    if (saleType === "apartado") {
      if (!customerName.trim() || !customerPhone.trim()) {
        setFeedback({
          type: "error",
          text: "Para apartados es obligatorio nombre y teléfono de la clienta.",
        });
        return;
      }
      const deposit = Number(layawayDeposit) || 0;
      if (deposit < minimumLayawayDeposit) {
        setFeedback({
          type: "error",
          text: `El anticipo mínimo configurado es del ${defaultLayawayPercent}% (${financialCalculatorService.formatMXN(minimumLayawayDeposit)}).`,
        });
        return;
      }
    }

    setIsSubmitting(true);
    try {
      const supabase = createSupabaseBrowserClient();
      const posRepo = new PosRepository(supabase);

      const dueDateObj = new Date();
      dueDateObj.setDate(dueDateObj.getDate() + layawayDaysLimit);
      const dueDateIso = dueDateObj.toISOString().split("T")[0] ?? null;

      const created = await posRepo.createPosSale({
        branchId: activeBranch?.id ?? null,
        shiftId: currentShift.id,
        staffId: activeStaff?.id ?? null,
        staffName: activeStaffName,
        saleType,
        customerName: customerName.trim() || "Público General",
        customerPhone: customerPhone.trim(),
        paymentMethod,
        amountPaid: effectiveAmountToPay,
        layawayPercent: saleType === "apartado" ? defaultLayawayPercent : null,
        dueDate: saleType === "apartado" ? dueDateIso : null,
        items: cart.map((item) => ({
          product_id: item.product.id,
          quantity: item.quantity,
        })),
        notes,
      });

      setProducts((prev) =>
        prev.map((p) => {
          const sold = cart.find((c) => c.product.id === p.id);
          return sold
            ? { ...p, stock: Math.max(0, p.stock - sold.quantity) }
            : p;
        })
      );

      const refreshedSales = await posRepo.findPosSalesWithDetails();
      setSales(refreshedSales);

      setCart([]);
      setCustomerName("");
      setCustomerPhone("");
      setNotes("");
      setSaleType("contado");
      setIsCheckoutOpen(false);
      setFeedback({
        type: "success",
        text: `Venta registrada con folio ${created.folio} (${created.status}).`,
      });
      router.refresh();
    } catch (error) {
      setFeedback({
        type: "error",
        text:
          error instanceof Error
            ? error.message
            : "No se pudo registrar la venta.",
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleRegisterAbono = async () => {
    if (!paymentSale) return;
    const amount = Number(abonoAmount) || 0;
    if (amount <= 0) return;

    setIsSavingAbono(true);
    try {
      const supabase = createSupabaseBrowserClient();
      const posRepo = new PosRepository(supabase);

      await posRepo.addLayawayPayment({
        saleId: paymentSale.id,
        shiftId: currentShift.id,
        staffId: activeStaff?.id ?? null,
        staffName: activeStaffName,
        amount,
        paymentMethod: abonoMethod,
        notes: "Abono en punto de venta",
      });

      const refreshedSales = await posRepo.findPosSalesWithDetails();
      setSales(refreshedSales);
      setPaymentSale(null);
      setAbonoAmount("");
      setFeedback({
        type: "success",
        text: `Abono de ${financialCalculatorService.formatMXN(amount)} registrado al folio ${paymentSale.folio}.`,
      });
      router.refresh();
    } catch (error) {
      window.alert(
        error instanceof Error ? error.message : "Error al registrar abono."
      );
    } finally {
      setIsSavingAbono(false);
    }
  };

  const handleRequestCancelSale = (sale: PosSaleWithDetails) => {
    requestAdminApproval({
      title: `Cancelar venta ${sale.folio}`,
      description:
        "Por seguridad anti-robo, cancelar una venta requiere autorización y restaura el stock automáticamente.",
      requiredPermission: "can_cancel_sales",
      requireReason: true,
      onApproved: async (authorizedBy, reason) => {
        const supabase = createSupabaseBrowserClient();
        const posRepo = new PosRepository(supabase);
        await posRepo.cancelPosSale({
          saleId: sale.id,
          reason,
          requestedBy: activeStaffName,
          authorizedBy,
        });

        const refreshedSales = await posRepo.findPosSalesWithDetails();
        setSales(refreshedSales);
        setFeedback({
          type: "success",
          text: `Venta ${sale.folio} cancelada y stock restaurado. Autorizado por ${authorizedBy}.`,
        });
        router.refresh();
      },
    });
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#E11D62]">
            Punto de Venta Móvil
          </p>
          <h1 className="text-2xl font-extrabold text-[#18181B] sm:text-3xl">
            Caja y Apartados ({defaultLayawayPercent}% mín.)
          </h1>
        </div>

        <Badge variant="success">
          <CheckCircle2 className="h-3.5 w-3.5" />
          <span>Caja abierta · {currentShift.staff_name}</span>
        </Badge>
      </div>

      {feedback && (
        <div
          className={`flex items-center justify-between gap-2 rounded-xl border px-4 py-3 text-xs font-semibold ${
            feedback.type === "success"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
              : "border-red-200 bg-red-50 text-red-700"
          }`}
        >
          <span className="flex items-center gap-2">
            {feedback.type === "success" ? (
              <CheckCircle2 className="h-4 w-4 shrink-0" />
            ) : (
              <AlertCircle className="h-4 w-4 shrink-0" />
            )}
            <span>{feedback.text}</span>
          </span>
          <button type="button" onClick={() => setFeedback(null)}>
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Pestañas principales */}
      <div className="grid grid-cols-3 gap-2 rounded-xl border border-[#E4E4E7] bg-white p-1.5">
        {(
          [
            { id: "vender", label: "Vender" },
            { id: "apartados", label: `Apartados (${activeLayaways.length})` },
            { id: "historial", label: "Ventas" },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            className={`rounded-lg py-2.5 text-xs font-bold transition-all ${
              activeTab === tab.id
                ? "bg-[#E11D62] text-white shadow-xs"
                : "text-[#52525B] hover:bg-[#F8F9FA] hover:text-[#18181B]"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* TAB 1: VENDER */}
      {activeTab === "vender" && (
        <div className="space-y-4">
          <div className="flex flex-col gap-3 sm:flex-row">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
              <input
                type="text"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Buscar prenda, joya, perfume o SKU..."
                className="w-full rounded-xl border border-[#E4E4E7] bg-white py-2.5 pl-10 pr-4 text-sm text-[#18181B] focus:border-[#E11D62] focus:outline-none"
              />
            </div>

            <div className="flex items-center justify-between gap-2">
              <div className="no-scrollbar flex gap-1.5 overflow-x-auto pb-1">
                <button
                  type="button"
                  onClick={() => setCategory("todas")}
                  className={`shrink-0 rounded-lg px-3.5 py-2 text-xs font-bold ${
                    category === "todas"
                      ? "bg-[#18181B] text-white"
                      : "border border-[#E4E4E7] bg-white text-[#52525B]"
                  }`}
                >
                  Todas
                </button>
                {PRODUCT_CATEGORIES.map((c) => (
                  <button
                    key={c.value}
                    type="button"
                    onClick={() => setCategory(c.value)}
                    className={`shrink-0 rounded-lg px-3.5 py-2 text-xs font-bold ${
                      category === c.value
                        ? "bg-[#18181B] text-white"
                        : "border border-[#E4E4E7] bg-white text-[#52525B]"
                    }`}
                  >
                    {c.label}
                  </button>
                ))}
              </div>
              <ViewModeToggle mode={viewMode} onChange={setViewMode} />
            </div>
          </div>

          {viewMode === "cards" ? (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
              {filteredProducts.map((product) => {
                const inCart =
                  cart.find((c) => c.product.id === product.id)?.quantity ?? 0;
                return (
                  <button
                    key={product.id}
                    type="button"
                    disabled={product.stock <= 0}
                    onClick={() => addToCart(product)}
                    className="group relative flex flex-col overflow-hidden rounded-2xl border border-[#E4E4E7] bg-white p-3 text-left shadow-xs transition-all hover:border-[#E11D62] active:scale-[0.98] disabled:opacity-45"
                  >
                    <div className="relative aspect-square w-full overflow-hidden rounded-xl bg-[#F4F4F5]">
                      <img
                        src={product.image_url || "/images/cat-ropa.webp"}
                        alt={product.name}
                        className="h-full w-full object-cover"
                      />
                      {inCart > 0 && (
                        <span className="absolute right-2 top-2 flex h-6 min-w-6 items-center justify-center rounded-full bg-[#E11D62] px-1.5 text-xs font-extrabold text-white shadow">
                          {inCart}
                        </span>
                      )}
                    </div>
                    <p className="mt-2.5 line-clamp-2 text-xs font-bold text-[#18181B]">
                      {product.name}
                    </p>
                    <div className="mt-auto flex items-center justify-between pt-2">
                      <span className="text-sm font-extrabold text-[#E11D62]">
                        {financialCalculatorService.formatMXN(
                          Number(product.sale_price)
                        )}
                      </span>
                      <span className="text-[10px] font-semibold text-zinc-500">
                        {product.stock} uds
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="space-y-2">
              {filteredProducts.map((product) => {
                const inCart =
                  cart.find((c) => c.product.id === product.id)?.quantity ?? 0;
                return (
                  <button
                    key={product.id}
                    type="button"
                    disabled={product.stock <= 0}
                    onClick={() => addToCart(product)}
                    className="flex w-full items-center justify-between gap-3 rounded-xl border border-[#E4E4E7] bg-white p-3 text-left shadow-xs transition-all hover:border-[#E11D62] active:scale-[0.99] disabled:opacity-45"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <img
                        src={product.image_url || "/images/cat-ropa.webp"}
                        alt={product.name}
                        className="h-12 w-12 shrink-0 rounded-lg object-cover"
                      />
                      <div className="min-w-0">
                        <p className="truncate text-sm font-bold text-[#18181B]">
                          {product.name}
                        </p>
                        <p className="text-[11px] text-[#52525B]">
                          {product.sku} · {product.stock} uds disp.
                        </p>
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-2.5">
                      <span className="text-sm font-extrabold text-[#E11D62]">
                        {financialCalculatorService.formatMXN(
                          Number(product.sale_price)
                        )}
                      </span>
                      {inCart > 0 && (
                        <span className="flex h-6 min-w-6 items-center justify-center rounded-full bg-[#E11D62] px-1.5 text-xs font-extrabold text-white">
                          {inCart}
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          {cartCount > 0 && (
            <div className="sticky bottom-20 z-20 lg:bottom-4">
              <button
                type="button"
                onClick={handleOpenCheckout}
                className="flex w-full items-center justify-between rounded-2xl bg-[#18181B] px-5 py-4 text-white shadow-2xl ring-2 ring-[#E11D62]"
              >
                <div className="flex items-center gap-3">
                  <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#E11D62]">
                    <ShoppingBag className="h-5 w-5" />
                  </span>
                  <div className="text-left">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">
                      {cartCount} {cartCount === 1 ? "artículo" : "artículos"}
                    </p>
                    <p className="text-xl font-extrabold">
                      {financialCalculatorService.formatMXN(cartTotal)}
                    </p>
                  </div>
                </div>
                <span className="rounded-xl bg-[#FF2E5B] px-4 py-2.5 text-xs font-extrabold uppercase tracking-wider text-white">
                  Cobrar
                </span>
              </button>
            </div>
          )}
        </div>
      )}

      {/* TAB 2: APARTADOS */}
      {activeTab === "apartados" && (
        <div className="space-y-3">
          {activeLayaways.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[#D4D4D8] bg-white p-12 text-center text-sm text-[#52525B]">
              No hay apartados pendientes de liquidar.
            </div>
          ) : (
            activeLayaways.map((sale) => (
              <div
                key={sale.id}
                className="rounded-2xl border border-[#E4E4E7] bg-white p-5 shadow-xs"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-lg font-extrabold text-[#18181B]">
                        {sale.folio}
                      </span>
                      <Badge variant="warning">Apartado</Badge>
                    </div>
                    <p className="mt-1 text-sm font-bold text-[#18181B]">
                      {sale.customer_name} ·{" "}
                      <span className="font-normal text-[#52525B]">
                        {sale.customer_phone || "Sin teléfono"}
                      </span>
                    </p>
                    {sale.due_date && (
                      <p className="mt-0.5 text-xs text-[#52525B]">
                        Fecha límite: <strong>{sale.due_date}</strong>
                      </p>
                    )}
                  </div>

                  <div className="text-right">
                    <p className="text-xs text-[#52525B]">Saldo pendiente</p>
                    <p className="text-xl font-extrabold text-[#E11D62]">
                      {financialCalculatorService.formatMXN(
                        Number(sale.balance_due)
                      )}
                    </p>
                    <p className="text-[11px] text-emerald-700">
                      Abonado:{" "}
                      {financialCalculatorService.formatMXN(
                        Number(sale.amount_paid)
                      )}{" "}
                      de{" "}
                      {financialCalculatorService.formatMXN(
                        Number(sale.total_amount)
                      )}
                    </p>
                  </div>
                </div>

                <div className="mt-4 flex flex-wrap gap-2 border-t border-[#F4F4F5] pt-4">
                  <Button
                    size="sm"
                    onClick={() => {
                      setPaymentSale(sale);
                      setAbonoAmount(String(sale.balance_due));
                    }}
                  >
                    <Wallet className="h-3.5 w-3.5" />
                    <span>Registrar abono</span>
                  </Button>

                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => handleRequestCancelSale(sale)}
                  >
                    <Ban className="h-3.5 w-3.5 text-red-600" />
                    <span>Cancelar (PIN Admin)</span>
                  </Button>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* TAB 3: HISTORIAL */}
      {activeTab === "historial" && (
        <div className="space-y-3">
          {sales.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[#D4D4D8] bg-white p-12 text-center text-sm text-[#52525B]">
              Aún no hay ventas registradas en el Punto de Venta.
            </div>
          ) : (
            sales.map((sale) => (
              <div
                key={sale.id}
                className="rounded-2xl border border-[#E4E4E7] bg-white p-4 shadow-xs sm:p-5"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-base font-extrabold text-[#18181B]">
                        {sale.folio}
                      </span>
                      <Badge
                        variant={
                          sale.status === "Completada"
                            ? "success"
                            : sale.status === "Apartado"
                              ? "warning"
                              : "danger"
                        }
                      >
                        {sale.status}
                      </Badge>
                      <Badge variant="neutral" className="capitalize">
                        {sale.payment_method}
                      </Badge>
                    </div>
                    <p className="mt-1 text-xs text-[#52525B]">
                      Cliente: <strong>{sale.customer_name}</strong> · Atendió:{" "}
                      <strong>{sale.staff_name}</strong>
                    </p>
                    {sale.cancel_reason && (
                      <p className="mt-1 text-xs font-semibold text-red-600">
                        Cancelada ({sale.cancelled_by_staff_name}):{" "}
                        {sale.cancel_reason}
                      </p>
                    )}
                  </div>

                  <div className="flex items-center gap-3">
                    <div className="text-right">
                      <p className="text-base font-extrabold text-[#18181B]">
                        {financialCalculatorService.formatMXN(
                          Number(sale.total_amount)
                        )}
                      </p>
                      <p className="text-[11px] text-[#52525B]">
                        Cobrado:{" "}
                        {financialCalculatorService.formatMXN(
                          Number(sale.amount_paid)
                        )}
                      </p>
                    </div>

                    {sale.status !== "Cancelada" && (
                      <button
                        type="button"
                        onClick={() => handleRequestCancelSale(sale)}
                        title="Cancelar venta (requiere autorización)"
                        className="rounded-lg border border-red-200 bg-red-50 p-2 text-red-600 hover:bg-red-600 hover:text-white"
                      >
                        <Ban className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* MODAL DE COBRO POS */}
      {isCheckoutOpen && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-[#18181B]/70 backdrop-blur-xs sm:items-center sm:p-4">
          <div className="max-h-[92dvh] w-full max-w-lg overflow-y-auto rounded-t-3xl bg-white p-5 shadow-2xl sm:rounded-2xl sm:p-6">
            <div className="flex items-center justify-between border-b border-[#E4E4E7] pb-4">
              <h2 className="text-xl font-extrabold text-[#18181B]">
                Finalizar Cobro
              </h2>
              <button
                type="button"
                onClick={() => setIsCheckoutOpen(false)}
                className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-4 space-y-4">
              <ul className="max-h-40 space-y-2 overflow-y-auto">
                {cart.map((item) => (
                  <li
                    key={item.product.id}
                    className="flex items-center justify-between rounded-xl bg-[#F8F9FA] px-3 py-2 text-xs"
                  >
                    <div className="min-w-0 pr-2">
                      <p className="truncate font-bold text-[#18181B]">
                        {item.product.name}
                      </p>
                      <p className="text-[#52525B]">
                        {financialCalculatorService.formatMXN(
                          Number(item.product.sale_price)
                        )}{" "}
                        c/u
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          updateCartQty(item.product.id, item.quantity - 1)
                        }
                        className="rounded-md border border-[#E4E4E7] bg-white p-1"
                      >
                        <Minus className="h-3 w-3" />
                      </button>
                      <span className="w-5 text-center font-bold">
                        {item.quantity}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          updateCartQty(item.product.id, item.quantity + 1)
                        }
                        className="rounded-md border border-[#E4E4E7] bg-white p-1"
                      >
                        <Plus className="h-3 w-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => updateCartQty(item.product.id, 0)}
                        className="ml-1 text-red-500"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </li>
                ))}
              </ul>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setSaleType("contado")}
                  className={`rounded-xl border py-3 text-xs font-extrabold uppercase tracking-wider ${
                    saleType === "contado"
                      ? "border-[#E11D62] bg-[#FFF0F4] text-[#E11D62]"
                      : "border-[#E4E4E7] text-[#52525B]"
                  }`}
                >
                  Venta de Contado
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSaleType("apartado");
                    setLayawayDeposit(String(minimumLayawayDeposit));
                  }}
                  className={`rounded-xl border py-3 text-xs font-extrabold uppercase tracking-wider ${
                    saleType === "apartado"
                      ? "border-[#E11D62] bg-[#FFF0F4] text-[#E11D62]"
                      : "border-[#E4E4E7] text-[#52525B]"
                  }`}
                >
                  Apartado ({defaultLayawayPercent}% mín.)
                </button>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <input
                  type="text"
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder={
                    saleType === "apartado"
                      ? "Nombre de clienta *"
                      : "Nombre (opcional)"
                  }
                  className="w-full rounded-lg border border-[#E4E4E7] px-3 py-2.5 text-sm focus:border-[#E11D62] focus:outline-none"
                />
                <input
                  type="tel"
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(e.target.value)}
                  placeholder={
                    saleType === "apartado"
                      ? "Teléfono / WhatsApp *"
                      : "Teléfono (opcional)"
                  }
                  className="w-full rounded-lg border border-[#E4E4E7] px-3 py-2.5 text-sm focus:border-[#E11D62] focus:outline-none"
                />
              </div>

              {saleType === "apartado" && (
                <div className="rounded-xl border border-[#FECDD8] bg-[#FFF0F4] p-3.5">
                  <label className="block text-xs font-bold text-[#E11D62]">
                    Anticipo a cobrar hoy (mínimo{" "}
                    {financialCalculatorService.formatMXN(minimumLayawayDeposit)}
                    )
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min={minimumLayawayDeposit}
                    max={cartTotal}
                    value={layawayDeposit}
                    onChange={(e) => setLayawayDeposit(e.target.value)}
                    className="mt-1.5 w-full rounded-lg border border-[#FECDD8] bg-white px-3 py-2 text-base font-extrabold text-[#18181B]"
                  />
                  <p className="mt-1.5 text-[11px] text-[#52525B]">
                    Restará por pagar:{" "}
                    <strong>
                      {financialCalculatorService.formatMXN(
                        Math.max(0, cartTotal - (Number(layawayDeposit) || 0))
                      )}
                    </strong>{" "}
                    (plazo de {layawayDaysLimit} días).
                  </p>
                </div>
              )}

              <div className="grid grid-cols-3 gap-2">
                {PAYMENT_METHODS.map((pm) => (
                  <button
                    key={pm.value}
                    type="button"
                    onClick={() => setPaymentMethod(pm.value)}
                    className={`flex flex-col items-center rounded-xl border py-2.5 text-xs font-bold ${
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
                <div className="grid grid-cols-2 gap-3 rounded-xl bg-[#F8F9FA] p-3">
                  <div>
                    <label className="text-[11px] font-bold text-[#52525B]">
                      Recibido en efectivo ($)
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      value={cashReceived}
                      onChange={(e) => setCashReceived(e.target.value)}
                      placeholder={String(effectiveAmountToPay)}
                      className="mt-1 w-full rounded-lg border border-[#E4E4E7] bg-white px-3 py-2 text-sm font-bold"
                    />
                  </div>
                  <div className="flex flex-col justify-center text-right">
                    <span className="text-[11px] font-bold text-[#52525B]">
                      Cambio a entregar
                    </span>
                    <span className="text-xl font-extrabold text-emerald-600">
                      {financialCalculatorService.formatMXN(cashChange)}
                    </span>
                  </div>
                </div>
              )}

              <div className="flex items-center justify-between border-t border-[#E4E4E7] pt-3">
                <span className="text-sm font-bold text-[#52525B]">
                  Total a cobrar ahora:
                </span>
                <span className="text-2xl font-extrabold text-[#E11D62]">
                  {financialCalculatorService.formatMXN(effectiveAmountToPay)}
                </span>
              </div>

              <Button
                size="lg"
                className="w-full"
                isLoading={isSubmitting}
                onClick={handleCompleteSale}
              >
                Confirmar {saleType === "apartado" ? "Apartado" : "Venta"}
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL DE ABONO A APARTADO */}
      {paymentSale && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-[#18181B]/70 backdrop-blur-xs sm:items-center sm:p-4">
          <div className="w-full max-w-md rounded-t-3xl bg-white p-6 shadow-2xl sm:rounded-2xl">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-extrabold text-[#18181B]">
                Abonar a {paymentSale.folio}
              </h3>
              <button
                type="button"
                onClick={() => setPaymentSale(null)}
                className="p-1 text-zinc-400"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <p className="mt-1 text-xs text-[#52525B]">
              Saldo restante:{" "}
              <strong className="text-[#E11D62]">
                {financialCalculatorService.formatMXN(
                  Number(paymentSale.balance_due)
                )}
              </strong>
            </p>

            <div className="mt-4 space-y-4">
              <div>
                <label className="text-xs font-bold text-[#52525B]">
                  Monto del abono ($)
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="1"
                  max={paymentSale.balance_due}
                  value={abonoAmount}
                  onChange={(e) => setAbonoAmount(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[#E4E4E7] px-3.5 py-2.5 text-lg font-extrabold text-[#18181B]"
                />
              </div>

              <div className="grid grid-cols-3 gap-2">
                {PAYMENT_METHODS.map((pm) => (
                  <button
                    key={pm.value}
                    type="button"
                    onClick={() => setAbonoMethod(pm.value)}
                    className={`rounded-lg border py-2 text-xs font-bold ${
                      abonoMethod === pm.value
                        ? "border-[#18181B] bg-[#18181B] text-white"
                        : "border-[#E4E4E7] text-[#52525B]"
                    }`}
                  >
                    {pm.label}
                  </button>
                ))}
              </div>

              <Button
                className="w-full"
                isLoading={isSavingAbono}
                onClick={handleRegisterAbono}
              >
                Guardar abono
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
