"use client";

import {
  AlertCircle,
  ArrowDownCircle,
  ArrowLeft,
  Ban,
  Calculator,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  CreditCard,
  FileDown,
  History,
  LayoutGrid,
  Link2,
  List,
  Lock,
  Minus,
  Pencil,
  Plus,
  Printer,
  ReceiptText,
  ScanBarcode,
  Search,
  ShieldCheck,
  ShoppingBag,
  Smartphone,
  Store,
  Tag,
  Trash2,
  Unlock,
  Wallet,
  X,
} from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import { BarcodeScannerModal } from "@/components/admin/barcode-scanner-modal";
import { PointHealthModal } from "@/components/admin/pos-checkout/point-health-modal";
import { PointWaitingModal } from "@/components/admin/pos-checkout/point-waiting-modal";
import { PosTicketModal } from "@/components/admin/pos-checkout/pos-ticket-modal";
import {
  PosCashCloseModal,
  type LiveShiftTotals,
} from "@/components/admin/pos-cash-close-modal";
import { PosCashShiftEditModal } from "@/components/admin/pos-cash-shift-edit-modal";
import { PosExpenseModal } from "@/components/admin/pos-expense-modal";
import { PosLayawaysSection } from "@/components/admin/pos-layaways-section";
import { PosLinkItemView } from "@/components/admin/pos-link-item-view";
import {
  computeProfitSplit,
  ProfitSplitCard,
} from "@/components/admin/profit-split-card";
import { useStaffSession } from "@/components/admin/staff-session-context";
import {
  ViewModeToggle,
  type AdminViewMode,
} from "@/components/admin/view-mode-toggle";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ProductImage } from "@/components/ui/product-image";
import {
  PAYMENT_METHODS,
  PRODUCT_CATEGORIES,
} from "@/domain/constants/store.constants";
import type { PaymentMethod } from "@/domain/types/order.types";
import {
  QUICK_SALE_SKU,
  type PosOrderWithDetails,
} from "@/domain/types/pos-checkout.types";
import type {
  CashMovement,
  CashShift,
  PosAuditLog,
  PosSale,
  PosSaleItem,
  PosSaleType,
  PosSaleWithDetails,
} from "@/domain/types/pos.types";
import type { Product, ProductCategory } from "@/domain/types/product.types";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { PosRepository } from "@/repositories/pos.repository";
import {
  buildCashCloseReportData,
  downloadCashClosePdf,
  printCashClosePdf,
} from "@/services/cash-close-pdf.service";
import { CASH_MOVEMENT_CATEGORY_LABELS } from "@/services/finance-statement.service";
import { financialCalculatorService } from "@/services/financial-calculator.service";
import { MAX_CASH_SHIFT_EDITS } from "@/services/pos-security.service";

interface PosTerminalProps {
  readonly initialProducts: readonly Product[];
  readonly initialSales: readonly PosSaleWithDetails[];
  readonly initialShifts: readonly CashShift[];
  readonly initialMovements: readonly CashMovement[];
  readonly initialShiftEditLogs?: readonly PosAuditLog[];
  readonly paymentRuntimeMode?: "MOCK" | "SANDBOX" | "PRODUCTION";
}

type PosCartItem =
  | {
      readonly key: string;
      readonly kind: "catalog";
      readonly product: Product;
      readonly quantity: number;
    }
  | {
      readonly key: string;
      readonly kind: "custom";
      readonly name: string;
      readonly unitPrice: number;
      readonly quantity: number;
    };

function getCartItemUnitPrice(item: PosCartItem): number {
  return item.kind === "catalog"
    ? Number(item.product.sale_price)
    : item.unitPrice;
}

function getCartItemName(item: PosCartItem): string {
  return item.kind === "catalog" ? item.product.name : item.name;
}

function computeLocalDueDateIso(daysLimit: number): string {
  const safeDays = Math.max(1, Math.floor(daysLimit || 30));
  const due = new Date();
  due.setDate(due.getDate() + safeDays);
  const year = due.getFullYear();
  const month = String(due.getMonth() + 1).padStart(2, "0");
  const day = String(due.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function formatDueDateFriendly(isoDate: string): string {
  const [year, month, day] = isoDate.split("-").map(Number);
  if (
    year === undefined ||
    month === undefined ||
    day === undefined ||
    !Number.isFinite(year) ||
    !Number.isFinite(month) ||
    !Number.isFinite(day)
  ) {
    return isoDate;
  }
  return new Date(year, month - 1, day).toLocaleDateString("es-MX", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

type PosTab = "vender" | "apartados" | "historial" | "caja";

const OPENING_PRESETS = [0, 200, 500, 1000] as const;

export function PosTerminal({
  initialProducts,
  initialSales,
  initialShifts,
  initialMovements,
  initialShiftEditLogs = [],
  paymentRuntimeMode = "PRODUCTION",
}: PosTerminalProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { activeStaff, activeStaffName, activeBranch, requestAdminApproval } =
    useStaffSession();

  const defaultLayawayPercent = activeBranch?.default_layaway_percent ?? 30;
  const layawayDaysLimit = activeBranch?.layaway_days_limit ?? 30;

  // Turnos y movimientos de caja unificados
  const [shifts, setShifts] = useState<CashShift[]>([...initialShifts]);
  const [movements, setMovements] = useState<CashMovement[]>([
    ...initialMovements,
  ]);
  const [shiftEditLogs, setShiftEditLogs] = useState<PosAuditLog[]>([
    ...initialShiftEditLogs,
  ]);
  const [editingShift, setEditingShift] = useState<CashShift | null>(null);
  const [openingCashInput, setOpeningCashInput] = useState("500");
  const [isOpeningCash, setIsOpeningCash] = useState(false);
  const [showClosedHistory, setShowClosedHistory] = useState(false);
  const [showAllClosedShifts, setShowAllClosedShifts] = useState(false);

  // Modales de Caja (Corte, Gasto, Salida del POS y Escáner)
  const [isCloseShiftModalOpen, setIsCloseShiftModalOpen] = useState(false);
  const [isExpenseModalOpen, setIsExpenseModalOpen] = useState(false);
  const [isExitPosModalOpen, setIsExitPosModalOpen] = useState(false);
  const [isPosScannerOpen, setIsPosScannerOpen] = useState(false);

  // Estado principal del POS
  const [activeTab, setActiveTab] = useState<PosTab>("vender");
  const [viewMode, setViewMode] = useState<AdminViewMode>("cards");
  const [products, setProducts] = useState<Product[]>([...initialProducts]);
  const [sales, setSales] = useState<PosSaleWithDetails[]>([...initialSales]);
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState<ProductCategory | "todas">("todas");
  const [cart, setCart] = useState<PosCartItem[]>([]);
  const [isCheckoutOpen, setIsCheckoutOpen] = useState(false);

  // Cobro rápido (monto libre sin catálogo) y asociación posterior
  const [isQuickChargeOpen, setIsQuickChargeOpen] = useState(
    initialProducts.filter((p) => p.is_active).length === 0
  );
  const [quickAmount, setQuickAmount] = useState("");
  const [quickDescription, setQuickDescription] = useState("");
  const [quickQty, setQuickQty] = useState(1);
  const [historyFilter, setHistoryFilter] = useState<"all" | "pending_link">(
    "all"
  );
  const [linkingTarget, setLinkingTarget] = useState<{
    readonly sale: PosSaleWithDetails;
    readonly item: PosSaleItem;
  } | null>(null);

  // Checkout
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

  // Abonos de apartados
  const [paymentSale, setPaymentSale] = useState<PosSaleWithDetails | null>(
    null
  );
  const [abonoAmount, setAbonoAmount] = useState("");
  const [abonoMethod, setAbonoMethod] = useState<PaymentMethod>("efectivo");
  const [abonoCashReceived, setAbonoCashReceived] = useState("");
  const [abonoReference, setAbonoReference] = useState("");
  const [abonoUsePoint, setAbonoUsePoint] = useState(true);
  const [abonoError, setAbonoError] = useState<string | null>(null);
  const [abonoWaitingPointState, setAbonoWaitingPointState] = useState<{
    order: PosOrderWithDetails;
    intentId: string | null;
    amountToCharge: number;
  } | null>(null);
  const [isSavingAbono, setIsSavingAbono] = useState(false);

  // Estado integrado de Mercado Pago Point Smart 2 + Ticket Unificado
  const [pointStatus, setPointStatus] = useState<
    "checking" | "online" | "offline"
  >("checking");
  const [usePointTerminal, setUsePointTerminal] = useState(true);
  const [isPointHealthOpen, setIsPointHealthOpen] = useState(false);
  const [pendingPointOrder, setPendingPointOrder] =
    useState<PosOrderWithDetails | null>(null);
  const [waitingPointState, setWaitingPointState] = useState<{
    order: PosOrderWithDetails;
    intentId: string | null;
    amountToCharge: number;
  } | null>(null);
  const [ticketOrder, setTicketOrder] = useState<PosOrderWithDetails | null>(
    null
  );

  // Verificación silenciosa de Point Smart 2 al entrar al POS
  useEffect(() => {
    let active = true;
    const checkPoint = async () => {
      try {
        const res = await fetch("/api/pos/point/health", { cache: "no-store" });
        if (!active) return;
        if (!res.ok) {
          setPointStatus("offline");
          return;
        }
        const data = (await res.json()) as { ok?: boolean };
        setPointStatus(data.ok ? "online" : "offline");
      } catch {
        if (active) setPointStatus("offline");
      }
    };
    checkPoint();
    return () => {
      active = false;
    };
  }, []);

  const currentShift = useMemo(
    () => shifts.find((shift) => shift.status === "abierto") ?? null,
    [shifts]
  );

  const closedShifts = useMemo(
    () => shifts.filter((shift) => shift.status === "cerrado"),
    [shifts]
  );

  // Cálculo en tiempo real del turno abierto (efectivo, métodos y reparto de ganancias)
  const liveShiftTotals = useMemo<LiveShiftTotals>(() => {
    if (!currentShift) {
      return {
        cashSales: 0,
        transferSales: 0,
        cardSales: 0,
        cashExpenses: 0,
        operatingExpenses: 0,
        expectedCash: 0,
        salesCount: 0,
        totalSalesRevenue: 0,
        totalCostToReinvest: 0,
        unlinkedQuickItemsCount: 0,
      };
    }

    let cashSales = 0;
    let transferSales = 0;
    let cardSales = 0;
    let salesCount = 0;
    let totalCostToReinvest = 0;
    let unlinkedQuickItemsCount = 0;

    for (const sale of sales) {
      if (sale.status === "Cancelada") continue;

      if (sale.sale_type === "contado" && sale.shift_id === currentShift.id) {
        salesCount += 1;
        totalCostToReinvest += Number(sale.total_cost);
        unlinkedQuickItemsCount += sale.pos_sale_items.filter(
          (i) => i.product_id === null
        ).length;

        if (sale.payment_method === "efectivo") {
          cashSales += Number(sale.amount_paid);
        }
        if (sale.payment_method === "transferencia") {
          transferSales += Number(sale.amount_paid);
        }
        if (sale.payment_method === "tarjeta") {
          cardSales += Number(sale.amount_paid);
        }
      }

      if (sale.sale_type === "apartado") {
        let hadShiftPayment = false;
        const saleTotal = Number(sale.total_amount) || 0;
        const saleCost = Number(sale.total_cost) || 0;

        for (const payment of sale.layaway_payments) {
          if (payment.shift_id !== currentShift.id) continue;
          hadShiftPayment = true;
          salesCount += 1;
          const paymentAmt = Number(payment.amount);
          if (saleTotal > 0) {
            totalCostToReinvest += saleCost * (paymentAmt / saleTotal);
          }

          if (payment.payment_method === "efectivo") {
            cashSales += paymentAmt;
          }
          if (payment.payment_method === "transferencia") {
            transferSales += paymentAmt;
          }
          if (payment.payment_method === "tarjeta") {
            cardSales += paymentAmt;
          }
        }

        if (hadShiftPayment) {
          unlinkedQuickItemsCount += sale.pos_sale_items.filter(
            (i) => i.product_id === null
          ).length;
        }
      }
    }

    const cashExpenses = movements
      .filter(
        (m) =>
          m.shift_id === currentShift.id &&
          m.movement_type === "salida" &&
          m.payment_method === "efectivo"
      )
      .reduce((acc, m) => acc + Number(m.amount), 0);

    // Gastos operativos del turno (todos los métodos de pago, excluyendo retiros de efectivo)
    const operatingExpenses = movements
      .filter(
        (m) =>
          m.shift_id === currentShift.id &&
          m.movement_type === "salida" &&
          m.category !== "retiro_efectivo"
      )
      .reduce((acc, m) => acc + Number(m.amount), 0);

    const expectedCash = financialCalculatorService.roundCurrency(
      Number(currentShift.opening_cash) + cashSales - cashExpenses
    );
    const totalSalesRevenue = financialCalculatorService.roundCurrency(
      cashSales + transferSales + cardSales
    );

    return {
      cashSales: financialCalculatorService.roundCurrency(cashSales),
      transferSales: financialCalculatorService.roundCurrency(transferSales),
      cardSales: financialCalculatorService.roundCurrency(cardSales),
      cashExpenses: financialCalculatorService.roundCurrency(cashExpenses),
      operatingExpenses:
        financialCalculatorService.roundCurrency(operatingExpenses),
      expectedCash,
      salesCount,
      totalSalesRevenue,
      totalCostToReinvest:
        financialCalculatorService.roundCurrency(totalCostToReinvest),
      unlinkedQuickItemsCount,
    };
  }, [currentShift, sales, movements]);

  const shiftProfitSplit = useMemo(
    () =>
      computeProfitSplit({
        revenue: liveShiftTotals.totalSalesRevenue,
        costToReinvest: liveShiftTotals.totalCostToReinvest,
        expenses: liveShiftTotals.operatingExpenses,
      }),
    [liveShiftTotals]
  );

  // Ganancias acumuladas del día de hoy (todas las ventas y abonos cobrados hoy)
  const todaySalesProfit = useMemo(() => {
    const now = new Date();
    const isToday = (iso: string) => {
      const d = new Date(iso);
      return (
        d.getFullYear() === now.getFullYear() &&
        d.getMonth() === now.getMonth() &&
        d.getDate() === now.getDate()
      );
    };

    let revenue = 0;
    let costToReinvest = 0;
    let unlinked = 0;

    for (const sale of sales) {
      if (sale.status === "Cancelada") continue;

      if (sale.sale_type === "contado" && isToday(sale.created_at)) {
        revenue += Number(sale.amount_paid);
        costToReinvest += Number(sale.total_cost);
        unlinked += sale.pos_sale_items.filter(
          (i) => i.product_id === null
        ).length;
      } else if (sale.sale_type === "apartado") {
        const saleTotal = Number(sale.total_amount) || 0;
        const saleCost = Number(sale.total_cost) || 0;
        let hadTodayPayment = false;
        for (const p of sale.layaway_payments) {
          if (!isToday(p.created_at)) continue;
          hadTodayPayment = true;
          const amt = Number(p.amount);
          revenue += amt;
          if (saleTotal > 0) {
            costToReinvest += saleCost * (amt / saleTotal);
          }
        }
        if (hadTodayPayment) {
          unlinked += sale.pos_sale_items.filter(
            (i) => i.product_id === null
          ).length;
        }
      }
    }

    // Gastos operativos de hoy (todos los métodos de pago, excluyendo retiros de efectivo)
    const todayExpenses = movements
      .filter(
        (m) =>
          m.movement_type === "salida" &&
          m.category !== "retiro_efectivo" &&
          isToday(m.created_at)
      )
      .reduce((acc, m) => acc + Number(m.amount), 0);

    return {
      summary: computeProfitSplit({
        revenue,
        costToReinvest,
        expenses: todayExpenses,
      }),
      unlinkedCount: unlinked,
    };
  }, [sales, movements]);

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter((p) => {
      // Artículos en 0 se van automáticamente a Archivados (Inventario) y no saturan el POS
      if (!p.is_active || p.stock <= 0) return false;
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

  const pendingLinkSales = useMemo(
    () =>
      sales.filter(
        (sale) =>
          sale.status !== "Cancelada" &&
          sale.pos_sale_items.some((item) => item.product_id === null)
      ),
    [sales]
  );

  const pendingUnlinkedItemsCount = useMemo(
    () =>
      pendingLinkSales.reduce(
        (acc, sale) =>
          acc +
          sale.pos_sale_items.filter((item) => item.product_id === null).length,
        0
      ),
    [pendingLinkSales]
  );

  const visibleHistorySales = useMemo(
    () => (historyFilter === "pending_link" ? pendingLinkSales : sales),
    [historyFilter, pendingLinkSales, sales]
  );

  const cartTotal = useMemo(
    () =>
      financialCalculatorService.roundCurrency(
        cart.reduce(
          (acc, item) => acc + getCartItemUnitPrice(item) * item.quantity,
          0
        )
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

  // Sincroniza pestaña y acciones rápidas desde URL (?tab=...&action=...)
  useEffect(() => {
    const tabParam = searchParams.get("tab");
    const actionParam = searchParams.get("action");

    if (
      tabParam === "vender" ||
      tabParam === "apartados" ||
      tabParam === "historial" ||
      tabParam === "caja"
    ) {
      setActiveTab(tabParam);
    }

    if (actionParam === "gasto") {
      setIsExpenseModalOpen(true);
    } else if (actionParam === "corte" && currentShift) {
      setIsCloseShiftModalOpen(true);
    }
  }, [searchParams, currentShift]);

  // Escucha acciones instantáneas desde el Botón Flotante Móvil (FAB)
  useEffect(() => {
    const handleFabAction = (event: Event) => {
      const customEvent = event as CustomEvent<{
        tab?: PosTab;
        action?: "corte" | "gasto";
      }>;
      const detail = customEvent.detail;
      if (!detail) return;

      if (detail.tab) {
        setActiveTab(detail.tab);
      }
      if (detail.action === "gasto") {
        setIsExpenseModalOpen(true);
      }
      if (detail.action === "corte") {
        if (currentShift) {
          setIsCloseShiftModalOpen(true);
        } else {
          window.scrollTo({ top: 0, behavior: "smooth" });
        }
      }
    };

    window.addEventListener("ambar:pos-action", handleFabAction);
    return () =>
      window.removeEventListener("ambar:pos-action", handleFabAction);
  }, [currentShift]);

  const isAnyFormOpen =
    isExpenseModalOpen ||
    isCloseShiftModalOpen ||
    isExitPosModalOpen ||
    isPosScannerOpen ||
    isCheckoutOpen ||
    Boolean(paymentSale) ||
    Boolean(linkingTarget) ||
    Boolean(editingShift);

  useEffect(() => {
    window.dispatchEvent(
      new CustomEvent("ambar:form-open", { detail: { open: isAnyFormOpen } })
    );
    if (isAnyFormOpen) {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
    return () => {
      window.dispatchEvent(
        new CustomEvent("ambar:form-open", { detail: { open: false } })
      );
    };
  }, [isAnyFormOpen]);

  // Notifica al Botón Flotante si hay venta activa (carrito o cobro rápido abierto) para ocultarse inteligentemente
  useEffect(() => {
    window.dispatchEvent(
      new CustomEvent("ambar:pos-state", {
        detail: {
          cartCount: isAnyFormOpen
            ? 0
            : cartCount > 0 || (activeTab === "vender" && isQuickChargeOpen)
              ? Math.max(1, cartCount)
              : 0,
          hasOpenShift: Boolean(currentShift),
        },
      })
    );
  }, [cartCount, currentShift, isAnyFormOpen, activeTab, isQuickChargeOpen]);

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
      setShifts((prev) => [created, ...prev]);
      setFeedback({
        type: "success",
        text: `¡Caja abierta con ${financialCalculatorService.formatMXN(Number(created.opening_cash))}! Ya puedes cobrar.`,
      });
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

  const handleShiftClosed = (closedShift: CashShift) => {
    setShifts((prev) =>
      prev.map((s) => (s.id === closedShift.id ? closedShift : s))
    );
    setCart([]);
    setActiveTab("vender");
    setFeedback({
      type: "success",
      text: `Corte de caja guardado correctamente (${financialCalculatorService.formatMXN(Number(closedShift.counted_cash ?? 0))}).`,
    });
    router.refresh();
  };

  const handleDownloadShiftPdf = (shift: CashShift) => {
    const report = buildCashCloseReportData({
      shift,
      sales,
      movements,
      branch: activeBranch,
    });
    downloadCashClosePdf(report);
  };

  const handlePrintShiftPdf = (shift: CashShift) => {
    const report = buildCashCloseReportData({
      shift,
      sales,
      movements,
      branch: activeBranch,
    });
    printCashClosePdf(report);
  };

  const handleExpenseCreated = (movement: CashMovement) => {
    setMovements((prev) => [movement, ...prev]);
    setFeedback({
      type: "success",
      text: `Salida registrada: ${movement.concept} (-${financialCalculatorService.formatMXN(Number(movement.amount))}).`,
    });
    router.refresh();
  };

  const getShiftEditCount = (shiftId: string) =>
    shiftEditLogs.filter((log) => log.entity_id === shiftId).length;

  const handleShiftUpdated = (
    updatedShift: CashShift,
    auditLog: PosAuditLog
  ) => {
    setShifts((prev) =>
      prev.map((item) => (item.id === updatedShift.id ? updatedShift : item))
    );
    setShiftEditLogs((prev) => [auditLog, ...prev]);
    setFeedback({
      type: "success",
      text: `Corte modificado y auditado correctamente (${auditLog.authorized_by}).`,
    });
    router.refresh();
  };

  if (editingShift) {
    return (
      <PosCashShiftEditModal
        shift={editingShift}
        sales={sales}
        movements={movements}
        auditLogs={shiftEditLogs}
        onClose={() => setEditingShift(null)}
        onShiftUpdated={handleShiftUpdated}
      />
    );
  }

  // =========================================================================
  // PANTALLA GUIADA CUANDO LA CAJA ESTÁ CERRADA (CERO FRICCIÓN)
  // =========================================================================
  if (!currentShift) {
    if (isExpenseModalOpen) {
      return (
        <PosExpenseModal
          openShiftId={null}
          onClose={() => setIsExpenseModalOpen(false)}
          onExpenseCreated={handleExpenseCreated}
        />
      );
    }

    return (
      <div className="mx-auto max-w-xl space-y-4 py-1 sm:py-6">
        <div className="flex items-center justify-between lg:hidden">
          <button
            type="button"
            onClick={() =>
              window.dispatchEvent(new CustomEvent("ambar:open-admin-menu"))
            }
            aria-label="Abrir menú y volver a otros apartados"
            className="inline-flex items-center gap-2 rounded-full border border-[#E4E4E7] bg-white px-3.5 py-2 text-xs font-extrabold text-[#18181B] shadow-2xs active:scale-95"
          >
            <ArrowLeft className="h-4 w-4 text-[#E11D62]" />
            <span>Menú / Panel</span>
          </button>
        </div>
        {feedback && (
          <div
            className={`flex items-center justify-between gap-2 rounded-2xl border px-4 py-3 text-xs font-semibold ${
              feedback.type === "success"
                ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                : "border-red-200 bg-red-50 text-red-700"
            }`}
          >
            <span className="flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>{feedback.text}</span>
            </span>
            <button type="button" onClick={() => setFeedback(null)}>
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        <div className="overflow-hidden rounded-3xl border border-[#E4E4E7] bg-white shadow-xl">
          <div className="bg-[#18181B] px-5 py-6 text-center text-white sm:px-6 sm:py-7">
            <div className="mx-auto flex h-16 w-16 items-center justify-center overflow-hidden rounded-full border-2 border-[#FF2E5B] bg-zinc-800 shadow-lg shadow-[#E11D62]/25">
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
            <p className="text-fluid-eyebrow mt-3 font-bold uppercase text-[#FF6B8B]">
              Punto de Venta y Caja
            </p>
            <h1 className="text-fluid-title mt-1 font-extrabold">
              Abre tu caja para empezar
            </h1>
            <p className="text-fluid-body mt-1.5 text-zinc-400">
              Ingresa tu fondo inicial en efectivo para comenzar a cobrar.
            </p>
          </div>

          <form onSubmit={handleOpenShiftInline} className="space-y-4 p-5 sm:p-6">
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <div className="flex items-center justify-between rounded-xl bg-[#F8F9FA] px-3.5 py-2.5 text-xs">
                <span className="text-[#52525B]">Responsable</span>
                <strong className="text-[#18181B]">{activeStaffName}</strong>
              </div>

              {activeBranch && (
                <div className="flex items-center justify-between rounded-xl bg-[#F8F9FA] px-3.5 py-2.5 text-xs">
                  <span className="text-[#52525B]">Sucursal</span>
                  <strong className="truncate pl-2 text-[#18181B]">
                    {activeBranch.name}
                  </strong>
                </div>
              )}
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-extrabold uppercase tracking-wider text-[#52525B]">
                ¿Con cuánto efectivo (cambio) inicias hoy? ($) *
              </label>

              {/* Botones rápidos de monto inicial */}
              <div className="mb-2.5 grid grid-cols-4 gap-2">
                {OPENING_PRESETS.map((preset) => {
                  const isSelected = Number(openingCashInput) === preset;
                  return (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setOpeningCashInput(String(preset))}
                      className={`tabular-nums rounded-xl border py-2 text-xs font-extrabold transition-all active:scale-95 ${
                        isSelected
                          ? "border-[#E11D62] bg-[#FFF0F4] text-[#E11D62]"
                          : "border-[#E4E4E7] bg-white text-[#52525B] hover:border-zinc-300"
                      }`}
                    >
                      ${preset.toLocaleString("es-MX")}
                    </button>
                  );
                })}
              </div>

              <input
                type="number"
                inputMode="decimal"
                step="0.01"
                min="0"
                required
                value={openingCashInput}
                onChange={(e) => setOpeningCashInput(e.target.value)}
                placeholder="Ej. 500.00"
                className="tabular-nums w-full rounded-2xl border-2 border-[#E4E4E7] bg-[#F8F9FA] px-4 py-3.5 text-center text-2xl font-extrabold text-[#18181B] focus:border-[#E11D62] focus:bg-white focus:outline-none"
              />
            </div>

            <Button
              type="submit"
              size="lg"
              isLoading={isOpeningCash}
              className="w-full py-3.5 text-sm"
            >
              <Unlock className="h-4 w-4" />
              <span>Abrir caja y entrar a vender</span>
            </Button>
          </form>
        </div>

        {/* Accesos secundarios cuando está cerrada (gasto fuera de turno o ver cortes) */}
        <div className="flex flex-col gap-2.5 sm:flex-row">
          <button
            type="button"
            onClick={() => setIsExpenseModalOpen(true)}
            className="flex flex-1 items-center justify-center gap-2 rounded-2xl border border-[#E4E4E7] bg-white px-4 py-3 text-xs font-bold text-[#18181B] shadow-xs transition-colors hover:border-[#E11D62] hover:text-[#E11D62]"
          >
            <ArrowDownCircle className="h-4 w-4 text-[#E11D62]" />
            <span>Registrar gasto fuera de turno</span>
          </button>

          <button
            type="button"
            onClick={() => setShowClosedHistory((prev) => !prev)}
            className="flex flex-1 items-center justify-center gap-2 rounded-2xl border border-[#E4E4E7] bg-white px-4 py-3 text-xs font-bold text-[#18181B] shadow-xs transition-colors hover:border-[#18181B]"
          >
            <History className="h-4 w-4 text-[#52525B]" />
            <span>Cortes anteriores ({closedShifts.length})</span>
            {showClosedHistory ? (
              <ChevronUp className="h-4 w-4" />
            ) : (
              <ChevronDown className="h-4 w-4" />
            )}
          </button>
        </div>

        {showClosedHistory && (
          <section className="rounded-2xl border border-[#E4E4E7] bg-white p-4 shadow-xs sm:p-5">
            <h2 className="mb-3 text-sm font-extrabold text-[#18181B]">
              Historial de Cortes de Caja
            </h2>
            {closedShifts.length === 0 ? (
              <p className="py-6 text-center text-xs text-[#52525B]">
                Aún no hay cortes cerrados registrados.
              </p>
            ) : (
              <div className="space-y-2.5">
                {(showAllClosedShifts
                  ? closedShifts
                  : closedShifts.slice(0, 8)
                ).map((shift) => {
                  const diff = Number(shift.difference_amount ?? 0);
                  const editCount = getShiftEditCount(shift.id);
                  const isLocked = editCount >= MAX_CASH_SHIFT_EDITS;
                  return (
                    <div
                      key={shift.id}
                      className="flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-[#E4E4E7] bg-[#F8F9FA] p-3 text-xs"
                    >
                      <div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <p className="font-bold text-[#18181B]">
                            {shift.staff_name}
                          </p>
                          {editCount > 0 && (
                            <Badge variant={isLocked ? "danger" : "warning"}>
                              {isLocked
                                ? `Bloqueado (${editCount}/${MAX_CASH_SHIFT_EDITS})`
                                : `Editado ${editCount}/${MAX_CASH_SHIFT_EDITS}`}
                            </Badge>
                          )}
                        </div>
                        <p className="text-[11px] text-[#52525B]">
                          {shift.closed_at
                            ? new Date(shift.closed_at).toLocaleString("es-MX")
                            : "—"}
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <div className="text-right">
                          <p className="tabular-nums font-extrabold text-[#18181B]">
                            {financialCalculatorService.formatMXN(
                              Number(shift.counted_cash ?? 0)
                            )}
                          </p>
                          <p className="text-[10px] text-[#52525B]">
                            Esp.{" "}
                            {financialCalculatorService.formatMXN(
                              Number(shift.expected_cash)
                            )}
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
                            onClick={() => setEditingShift(shift)}
                            title={
                              isLocked
                                ? "Ver auditoría (corte bloqueado)"
                                : "Modificar corte con autorización de Administrador"
                            }
                            className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-[11px] font-bold transition-colors active:scale-95 ${
                              isLocked
                                ? "border-zinc-200 bg-zinc-100 text-zinc-600 hover:border-zinc-400"
                                : "border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100"
                            }`}
                          >
                            {isLocked ? (
                              <ShieldCheck className="h-3.5 w-3.5" />
                            ) : (
                              <Pencil className="h-3.5 w-3.5" />
                            )}
                            <span>{isLocked ? "Auditoría" : "Modificar"}</span>
                          </button>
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
                })}
                {closedShifts.length > 8 && (
                  <button
                    type="button"
                    onClick={() => setShowAllClosedShifts((prev) => !prev)}
                    className="w-full rounded-xl border border-dashed border-[#E4E4E7] py-2 text-xs font-bold text-[#52525B] transition-colors hover:border-[#E11D62] hover:text-[#E11D62]"
                  >
                    {showAllClosedShifts
                      ? "Mostrar menos cortes"
                      : `Ver todos los cortes (${closedShifts.length})`}
                  </button>
                )}
              </div>
            )}
          </section>
        )}
      </div>
    );
  }

  // =========================================================================
  // LÓGICA DE OPERACIÓN CON CAJA ABIERTA
  // =========================================================================
  const addToCart = (product: Product) => {
    if (product.stock <= 0) return;
    setPendingPointOrder(null);
    setCart((prev) => {
      const existing = prev.find(
        (i) => i.kind === "catalog" && i.product.id === product.id
      );
      if (existing && existing.kind === "catalog") {
        const nextQty = Math.min(existing.quantity + 1, product.stock);
        return prev.map((i) =>
          i.key === existing.key ? { ...i, quantity: nextQty } : i
        );
      }
      return [
        ...prev,
        {
          key: `prod-${product.id}`,
          kind: "catalog",
          product,
          quantity: 1,
        },
      ];
    });
  };

  const handlePosBarcodeScanned = (rawCode: string) => {
    const code = rawCode.trim().toUpperCase();
    setIsPosScannerOpen(false);
    if (!code) return;

    const matched = products.find(
      (p) => p.is_active && p.sku.trim().toUpperCase() === code
    );

    if (!matched) {
      setSearch(code);
      setFeedback({
        type: "error",
        text: `No se encontró el SKU "${code}". Puedes cobrarlo con Monto libre (+$).`,
      });
      return;
    }

    if (matched.stock <= 0) {
      setFeedback({
        type: "error",
        text: `"${matched.name}" está agotado (0 uds en inventario).`,
      });
      return;
    }

    const currentInCart =
      cart.find((i) => i.kind === "catalog" && i.product.id === matched.id)
        ?.quantity ?? 0;

    if (currentInCart >= matched.stock) {
      setFeedback({
        type: "error",
        text: `Ya tienes el máximo disponible (${matched.stock} uds) de "${matched.name}" en tu cobro.`,
      });
      return;
    }

    addToCart(matched);
    setSearch("");
    setFeedback({
      type: "success",
      text: `Agregado: ${matched.name} (${financialCalculatorService.formatMXN(Number(matched.sale_price))})`,
    });
  };

  const handleAddQuickCharge = (openCheckoutImmediately = false) => {
    const parsedAmount = financialCalculatorService.roundCurrency(
      Number(quickAmount) || 0
    );
    if (parsedAmount <= 0) {
      setFeedback({
        type: "error",
        text: "Ingresa un monto mayor a $0.00 para el cobro rápido.",
      });
      return;
    }

    const safeQty = Math.max(1, Math.floor(Number(quickQty) || 1));
    const description =
      quickDescription.trim() || "Venta rápida (sin catálogo)";

    const newItem: PosCartItem = {
      key: `custom-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      kind: "custom",
      name: description,
      unitPrice: parsedAmount,
      quantity: safeQty,
    };

    const nextCart = [...cart, newItem];
    setPendingPointOrder(null);
    setCart(nextCart);
    setQuickAmount("");
    setQuickDescription("");
    setQuickQty(1);
    setFeedback(null);

    if (openCheckoutImmediately) {
      const nextTotal = financialCalculatorService.roundCurrency(
        nextCart.reduce(
          (acc, item) => acc + getCartItemUnitPrice(item) * item.quantity,
          0
        )
      );
      const nextMinDeposit = financialCalculatorService.roundCurrency(
        (nextTotal * defaultLayawayPercent) / 100
      );
      setLayawayDeposit(String(nextMinDeposit));
      setCashReceived("");
      setIsCheckoutOpen(true);
    }
  };

  const updateCartQty = (itemKey: string, nextQty: number) => {
    setPendingPointOrder(null);
    setCart((prev) => {
      if (nextQty <= 0) {
        return prev.filter((i) => i.key !== itemKey);
      }
      return prev.map((i) => {
        if (i.key !== itemKey) return i;
        if (i.kind === "catalog") {
          return { ...i, quantity: Math.min(nextQty, i.product.stock) };
        }
        return { ...i, quantity: Math.max(1, nextQty) };
      });
    });
  };

  const handleOpenCheckout = () => {
    setFeedback(null);
    setLayawayDeposit(String(minimumLayawayDeposit));
    setCashReceived("");
    setIsCheckoutOpen(true);
  };

  const handlePointOrderPaid = async (paidOrder: PosOrderWithDetails) => {
    try {
      const dueDateIso = computeLocalDueDateIso(layawayDaysLimit);

      // Sincronizar con pos_sales (turno de caja, historial y finanzas) SIN descontar stock dos veces
      await fetch(`/api/pos/orders/${paidOrder.id}/sync-pos-sale`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          branch_id: activeBranch?.id ?? null,
          shift_id: currentShift.id,
          staff_id: activeStaff?.id ?? null,
          staff_name: activeStaffName,
          sale_type: saleType,
          amount_paid: effectiveAmountToPay,
          layaway_percent: saleType === "apartado" ? defaultLayawayPercent : null,
          due_date: saleType === "apartado" ? dueDateIso : null,
          notes,
        }),
      });

      const supabase = createSupabaseBrowserClient();
      const posRepo = new PosRepository(supabase);
      const refreshedSales = await posRepo.findPosSalesWithDetails();
      setSales(refreshedSales);
    } catch {
      // Si falla el refresh visual, la venta ya quedó cobrada en Point y stock descontado
    }

    setProducts((prev) =>
      prev.map((p) => {
        const sold = paidOrder.items.find((i) => i.product_id === p.id);
        return sold
          ? { ...p, stock: Math.max(0, p.stock - sold.quantity) }
          : p;
      })
    );

    setCart([]);
    setCustomerName("");
    setCustomerPhone("");
    setNotes("");
    setSaleType("contado");
    setPendingPointOrder(null);
    setWaitingPointState(null);
    setIsCheckoutOpen(false);
    setTicketOrder(paidOrder);
    setFeedback({
      type: "success",
      text: `¡Pago aprobado en Point Smart 2! Ticket ${paidOrder.folio} generado.`,
    });
    router.refresh();
  };

  const handleCompleteSale = async () => {
    setFeedback(null);
    if (cart.length === 0) return;

    if (saleType === "apartado") {
      if (customerName.trim().length < 2) {
        setFeedback({
          type: "error",
          text: "Para apartados es obligatorio registrar el nombre completo de la clienta.",
        });
        return;
      }
      const cleanPhoneDigits = customerPhone.replace(/\D/g, "");
      if (cleanPhoneDigits.length < 10) {
        setFeedback({
          type: "error",
          text: "Ingresa un teléfono / WhatsApp válido de al menos 10 dígitos para el apartado.",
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

    // Flujo integrado con Mercado Pago Point Smart 2 cuando el método es Tarjeta
    if (paymentMethod === "tarjeta" && usePointTerminal) {
      setIsSubmitting(true);
      try {
        let orderToCharge = pendingPointOrder;

        if (
          !orderToCharge ||
          (orderToCharge.status !== "pending_payment" &&
            orderToCharge.status !== "partially_paid")
        ) {
          const createRes = await fetch("/api/pos/orders", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              branch_id: activeBranch?.id ?? null,
              shift_id: currentShift.id,
              staff_id: activeStaff?.id ?? null,
              staff_name: activeStaffName,
              customer_name: customerName.trim() || "Público General",
              customer_phone: customerPhone.trim(),
              payment_mode: "point_api",
              global_discount: 0,
              notes,
              items: cart.map((item) =>
                item.kind === "catalog"
                  ? {
                      product_id: item.product.id,
                      quantity: item.quantity,
                      size: item.product.size ?? null,
                      color: item.product.color ?? null,
                    }
                  : {
                      product_id: null,
                      quantity: item.quantity,
                      custom_name: item.name,
                      custom_unit_price: item.unitPrice,
                    }
              ),
            }),
          });

          const createData = await createRes.json();
          if (!createRes.ok || !createData.order) {
            throw new Error(
              createData.error || "No se pudo preparar la orden para Point."
            );
          }
          orderToCharge = createData.order as PosOrderWithDetails;
          setPendingPointOrder(orderToCharge);
        }

        const chargeRes = await fetch(
          `/api/pos/orders/${orderToCharge.id}/point-charge`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              amount: effectiveAmountToPay,
              print_on_terminal: false,
            }),
          }
        );

        const chargeData = await chargeRes.json();
        if (!chargeRes.ok) {
          // Abrir modal con las 3 opciones de respaldo de caja disponibles
          setWaitingPointState({
            order: orderToCharge,
            intentId: null,
            amountToCharge: effectiveAmountToPay,
          });
          setFeedback({
            type: "error",
            text:
              chargeData.error ||
              "No se pudo conectar con Point Smart 2. Puedes reintentar o usar contingencia manual.",
          });
          return;
        }

        setWaitingPointState({
          order: chargeData.order,
          intentId:
            chargeData.intent?.intentId ??
            chargeData.payment?.external_intent_id ??
            null,
          amountToCharge: effectiveAmountToPay,
        });
      } catch (error) {
        setFeedback({
          type: "error",
          text:
            error instanceof Error
              ? error.message
              : "No se pudo enviar el cobro a Point Smart 2.",
        });
      } finally {
        setIsSubmitting(false);
      }
      return;
    }

    setIsSubmitting(true);
    try {
      const supabase = createSupabaseBrowserClient();
      const posRepo = new PosRepository(supabase);

      const dueDateIso = computeLocalDueDateIso(layawayDaysLimit);

      const hasCustomItems = cart.some((item) => item.kind === "custom");
      let created: PosSale;

      if (!hasCustomItems) {
        created = await posRepo.createPosSale({
          branchId: activeBranch?.id ?? null,
          shiftId: currentShift.id,
          staffId: activeStaff?.id ?? null,
          staffName: activeStaffName,
          saleType,
          customerName: customerName.trim() || "Público General",
          customerPhone: customerPhone.trim(),
          paymentMethod,
          amountPaid: effectiveAmountToPay,
          layawayPercent:
            saleType === "apartado" ? defaultLayawayPercent : null,
          dueDate: saleType === "apartado" ? dueDateIso : null,
          items: cart.map((item) => ({
            product_id: item.kind === "catalog" ? item.product.id : "",
            quantity: item.quantity,
          })),
          notes,
        });
      } else {
        const quickRes = await fetch("/api/pos/quick-sale", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            branch_id: activeBranch?.id ?? null,
            shift_id: currentShift.id,
            staff_id: activeStaff?.id ?? null,
            staff_name: activeStaffName,
            sale_type: saleType,
            customer_name: customerName.trim() || "Público General",
            customer_phone: customerPhone.trim(),
            payment_method: paymentMethod,
            amount_paid: effectiveAmountToPay,
            layaway_percent:
              saleType === "apartado" ? defaultLayawayPercent : null,
            due_date: saleType === "apartado" ? dueDateIso : null,
            items: cart.map((item) =>
              item.kind === "catalog"
                ? {
                    product_id: item.product.id,
                    quantity: item.quantity,
                  }
                : {
                    product_id: null,
                    quantity: item.quantity,
                    custom_name: item.name,
                    custom_unit_price: item.unitPrice,
                  }
            ),
            notes,
          }),
        });

        const quickData = (await quickRes.json()) as {
          sale?: PosSale;
          error?: string;
        };
        if (!quickRes.ok || !quickData.sale) {
          throw new Error(
            quickData.error || "No se pudo registrar la venta rápida."
          );
        }
        created = quickData.sale;
      }

      // Construir ticket unificado para efectivo / transferencia / tarjeta manual
      const mappedMethod =
        paymentMethod === "efectivo"
          ? "cash"
          : paymentMethod === "transferencia"
            ? "transfer"
            : "manual_terminal";

      const unifiedTicket: PosOrderWithDetails = {
        id: created.id,
        folio: created.folio,
        branch_id: created.branch_id,
        shift_id: created.shift_id,
        staff_id: created.staff_id,
        staff_name: created.staff_name,
        customer_name: created.customer_name,
        customer_phone: created.customer_phone,
        status: "paid",
        payment_mode: mappedMethod,
        subtotal: Number(created.subtotal),
        discount_total: 0,
        total_amount: Number(created.total_amount),
        amount_paid: Number(created.amount_paid),
        change_given: paymentMethod === "efectivo" ? cashChange : 0,
        stock_deducted: true,
        stock_deducted_at: created.created_at,
        active_point_intent_id: null,
        active_point_device_id: null,
        exchange_policy:
          "Cambios físicos dentro de 15 días con ticket y prenda sin uso ni alteraciones. No hay devoluciones en efectivo.",
        notes: created.notes,
        paid_at: created.created_at,
        created_at: created.created_at,
        updated_at: created.updated_at,
        items: cart.map((item, idx) => {
          const unitPrice = getCartItemUnitPrice(item);
          const lineTotal = financialCalculatorService.roundCurrency(
            unitPrice * item.quantity
          );
          return {
            id: `${created.id}-${idx}`,
            order_id: created.id,
            product_id: item.kind === "catalog" ? item.product.id : null,
            product_sku:
              item.kind === "catalog" ? item.product.sku : QUICK_SALE_SKU,
            product_name: getCartItemName(item),
            product_size:
              item.kind === "catalog" ? (item.product.size ?? null) : null,
            product_color:
              item.kind === "catalog" ? (item.product.color ?? null) : null,
            quantity: item.quantity,
            unit_price: unitPrice,
            unit_cost:
              item.kind === "catalog" ? Number(item.product.cost_price) : 0,
            discount_amount: 0,
            line_subtotal: lineTotal,
            line_total: lineTotal,
            created_at: created.created_at,
          };
        }),
        payments: [
          {
            id: `${created.id}-pay-1`,
            order_id: created.id,
            method: mappedMethod,
            channel:
              mappedMethod === "manual_terminal"
                ? "manual_contingency"
                : "pos_app",
            status: "approved",
            amount: Number(created.amount_paid),
            cash_received:
              paymentMethod === "efectivo"
                ? Number(cashReceived) || effectiveAmountToPay
                : null,
            change_given: paymentMethod === "efectivo" ? cashChange : 0,
            idempotency_key: null,
            point_device_id: null,
            external_intent_id: null,
            external_payment_id: null,
            external_reference: null,
            authorization_code: null,
            card_last4: null,
            transfer_reference: null,
            provider_mode: "MANUAL",
            failure_reason: null,
            raw_provider_payload: {},
            confirmed_at: created.created_at,
            cancelled_at: null,
            created_at: created.created_at,
            updated_at: created.created_at,
          },
        ],
      };

      setProducts((prev) =>
        prev.map((p) => {
          const soldQty = cart
            .filter((c) => c.kind === "catalog" && c.product.id === p.id)
            .reduce((acc, c) => acc + c.quantity, 0);
          return soldQty > 0
            ? { ...p, stock: Math.max(0, p.stock - soldQty) }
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
      setTicketOrder(unifiedTicket);
      setFeedback({
        type: "success",
        text: `¡Listo! Venta ${created.folio} registrada (${created.status}).`,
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

  const openAbonoForm = (sale: PosSaleWithDetails) => {
    setPaymentSale(sale);
    setAbonoAmount(String(sale.balance_due));
    setAbonoMethod("efectivo");
    setAbonoCashReceived("");
    setAbonoReference("");
    setAbonoUsePoint(true);
    setAbonoError(null);
    setAbonoWaitingPointState(null);
  };

  const handleAbonoPointPaid = async (paidOrder: PosOrderWithDetails) => {
    if (!paymentSale) return;
    setIsSavingAbono(true);
    setAbonoError(null);
    try {
      const approvedPayment = paidOrder.payments.find(
        (p) => p.status === "approved"
      );
      const resolvedMethod: PaymentMethod =
        approvedPayment?.method === "cash"
          ? "efectivo"
          : approvedPayment?.method === "transfer"
            ? "transferencia"
            : "tarjeta";

      const refParts = [
        approvedPayment?.external_payment_id
          ? `MP Point ID: ${approvedPayment.external_payment_id}`
          : "",
        approvedPayment?.card_last4 ? `••••${approvedPayment.card_last4}` : "",
        approvedPayment?.authorization_code
          ? `Auth: ${approvedPayment.authorization_code}`
          : "",
        approvedPayment?.transfer_reference
          ? `Ref: ${approvedPayment.transfer_reference}`
          : "",
        abonoReference.trim(),
      ].filter(Boolean);

      const amount = Math.min(
        Number(paymentSale.balance_due),
        financialCalculatorService.roundCurrency(Number(paidOrder.amount_paid))
      );

      const supabase = createSupabaseBrowserClient();
      const posRepo = new PosRepository(supabase);

      const updatedSale = await posRepo.addLayawayPayment({
        saleId: paymentSale.id,
        shiftId: currentShift.id,
        staffId: activeStaff?.id ?? null,
        staffName: activeStaffName,
        amount,
        paymentMethod: resolvedMethod,
        notes:
          refParts.join(" · ") || "Abono en terminal Point Smart 2",
      });

      const refreshedSales = await posRepo.findPosSalesWithDetails();
      setSales(refreshedSales);
      setAbonoWaitingPointState(null);
      setPaymentSale(null);
      setAbonoAmount("");
      setAbonoReference("");
      setTicketOrder(paidOrder);
      setFeedback({
        type: "success",
        text:
          updatedSale.status === "Completada"
            ? `¡Apartado ${paymentSale.folio} liquidado por completo con Point Smart 2!`
            : `Abono de ${financialCalculatorService.formatMXN(amount)} registrado al folio ${paymentSale.folio} (Point Smart 2).`,
      });
      router.refresh();
    } catch (error) {
      setAbonoError(
        error instanceof Error
          ? error.message
          : "El cobro en Point fue aprobado pero ocurrió un error al guardar el abono."
      );
    } finally {
      setIsSavingAbono(false);
    }
  };

  const handleRegisterAbono = async () => {
    if (!paymentSale) return;
    setAbonoError(null);
    const maxDue = financialCalculatorService.roundCurrency(
      Number(paymentSale.balance_due)
    );
    const amount = financialCalculatorService.roundCurrency(
      Number(abonoAmount) || 0
    );

    if (amount <= 0) {
      setAbonoError("Ingresa un monto de abono mayor a $0.00.");
      return;
    }
    if (amount > maxDue + 0.009) {
      setAbonoError(
        `El abono no puede superar el saldo pendiente (${financialCalculatorService.formatMXN(maxDue)}).`
      );
      return;
    }

    // Flujo Point Smart 2 para abono con tarjeta
    if (abonoMethod === "tarjeta" && abonoUsePoint) {
      setIsSavingAbono(true);
      try {
        const isFullLiquidation = amount + 0.009 >= maxDue;
        const createRes = await fetch("/api/pos/orders", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            branch_id: activeBranch?.id ?? null,
            shift_id: currentShift.id,
            staff_id: activeStaff?.id ?? null,
            staff_name: activeStaffName,
            customer_name: paymentSale.customer_name,
            customer_phone: paymentSale.customer_phone,
            payment_mode: "point_api",
            global_discount: 0,
            notes: `${isFullLiquidation ? "Liquidación" : "Abono"} de apartado ${paymentSale.folio}`,
            items: [
              {
                product_id: null,
                quantity: 1,
                custom_name: `${isFullLiquidation ? "Liquidación" : "Abono"} apartado ${paymentSale.folio}`,
                custom_unit_price: amount,
              },
            ],
          }),
        });

        const createData = await createRes.json();
        if (!createRes.ok || !createData.order) {
          throw new Error(
            createData.error || "No se pudo preparar el cobro de abono para Point."
          );
        }

        const orderToCharge = createData.order as PosOrderWithDetails;
        const chargeRes = await fetch(
          `/api/pos/orders/${orderToCharge.id}/point-charge`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              amount,
              print_on_terminal: false,
            }),
          }
        );

        const chargeData = await chargeRes.json();
        if (!chargeRes.ok) {
          setAbonoWaitingPointState({
            order: orderToCharge,
            intentId: null,
            amountToCharge: amount,
          });
          setAbonoError(
            chargeData.error ||
              "No se pudo conectar con Point Smart 2. Puedes reintentar o usar contingencia manual."
          );
          return;
        }

        setAbonoWaitingPointState({
          order: chargeData.order,
          intentId:
            chargeData.intent?.intentId ??
            chargeData.payment?.external_intent_id ??
            null,
          amountToCharge: amount,
        });
      } catch (error) {
        setAbonoError(
          error instanceof Error
            ? error.message
            : "Error al enviar abono a Point Smart 2."
        );
      } finally {
        setIsSavingAbono(false);
      }
      return;
    }

    setIsSavingAbono(true);
    try {
      const supabase = createSupabaseBrowserClient();
      const posRepo = new PosRepository(supabase);

      const isFullLiquidation = amount + 0.009 >= maxDue;
      const noteText = abonoReference.trim()
        ? `${isFullLiquidation ? "Liquidación" : "Abono"} · Ref: ${abonoReference.trim()}`
        : isFullLiquidation
          ? "Liquidación final de apartado"
          : "Abono en punto de venta";

      const updatedSale = await posRepo.addLayawayPayment({
        saleId: paymentSale.id,
        shiftId: currentShift.id,
        staffId: activeStaff?.id ?? null,
        staffName: activeStaffName,
        amount,
        paymentMethod: abonoMethod,
        notes: noteText,
      });

      const abonoCashChange =
        abonoMethod === "efectivo" && (Number(abonoCashReceived) || 0) > amount
          ? financialCalculatorService.roundCurrency(
              (Number(abonoCashReceived) || 0) - amount
            )
          : 0;

      const mappedMethod =
        abonoMethod === "efectivo"
          ? "cash"
          : abonoMethod === "transferencia"
            ? "transfer"
            : "manual_terminal";

      const nowIso = new Date().toISOString();
      const abonoTicket: PosOrderWithDetails = {
        id: `${paymentSale.id}-abono-${Date.now()}`,
        folio: paymentSale.folio,
        branch_id: paymentSale.branch_id,
        shift_id: currentShift.id,
        staff_id: activeStaff?.id ?? null,
        staff_name: activeStaffName,
        customer_name: paymentSale.customer_name,
        customer_phone: paymentSale.customer_phone,
        status: "paid",
        payment_mode: mappedMethod,
        subtotal: amount,
        discount_total: 0,
        total_amount: amount,
        amount_paid: amount,
        change_given: abonoCashChange,
        stock_deducted: true,
        stock_deducted_at: nowIso,
        active_point_intent_id: null,
        active_point_device_id: null,
        exchange_policy: `Saldo restante tras este abono: ${financialCalculatorService.formatMXN(Number(updatedSale.balance_due))}. ${
          paymentSale.due_date
            ? `Fecha límite: ${formatDueDateFriendly(paymentSale.due_date)}.`
            : ""
        }`,
        notes: noteText,
        paid_at: nowIso,
        created_at: nowIso,
        updated_at: nowIso,
        items: [
          {
            id: `${paymentSale.id}-abono-item`,
            order_id: paymentSale.id,
            product_id: null,
            product_sku: paymentSale.folio,
            product_name: `${isFullLiquidation ? "Liquidación" : "Abono"} de apartado`,
            product_size: null,
            product_color: null,
            quantity: 1,
            unit_price: amount,
            unit_cost: 0,
            discount_amount: 0,
            line_subtotal: amount,
            line_total: amount,
            created_at: nowIso,
          },
        ],
        payments: [
          {
            id: `${paymentSale.id}-abono-pay`,
            order_id: paymentSale.id,
            method: mappedMethod,
            channel:
              mappedMethod === "manual_terminal"
                ? "manual_contingency"
                : "pos_app",
            status: "approved",
            amount,
            cash_received:
              abonoMethod === "efectivo"
                ? Number(abonoCashReceived) || amount
                : null,
            change_given: abonoCashChange,
            idempotency_key: null,
            point_device_id: null,
            external_intent_id: null,
            external_payment_id: null,
            external_reference:
              abonoMethod === "tarjeta" ? abonoReference.trim() || null : null,
            authorization_code: null,
            card_last4: null,
            transfer_reference:
              abonoMethod === "transferencia"
                ? abonoReference.trim() || null
                : null,
            provider_mode: "MANUAL",
            failure_reason: null,
            raw_provider_payload: {},
            confirmed_at: nowIso,
            cancelled_at: null,
            created_at: nowIso,
            updated_at: nowIso,
          },
        ],
      };

      const refreshedSales = await posRepo.findPosSalesWithDetails();
      setSales(refreshedSales);
      setPaymentSale(null);
      setAbonoAmount("");
      setAbonoCashReceived("");
      setAbonoReference("");
      setTicketOrder(abonoTicket);
      setFeedback({
        type: "success",
        text:
          updatedSale.status === "Completada"
            ? `¡Apartado ${paymentSale.folio} liquidado por completo!`
            : `Abono de ${financialCalculatorService.formatMXN(amount)} registrado al folio ${paymentSale.folio}.`,
      });
      router.refresh();
    } catch (error) {
      setAbonoError(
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

        if (sale.stock_deducted) {
          setProducts((prev) =>
            prev.map((p) => {
              const restoredQty = sale.pos_sale_items
                .filter((i) => i.product_id === p.id)
                .reduce((acc, i) => acc + Number(i.quantity), 0);
              return restoredQty > 0
                ? { ...p, stock: p.stock + restoredQty }
                : p;
            })
          );
        }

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

  const currentShiftMovements = movements.filter(
    (m) => m.shift_id === currentShift.id
  );

  // Vistas de formulario a pantalla completa dentro de la página (sin modales)
  if (isCloseShiftModalOpen) {
    return (
      <PosCashCloseModal
        openShift={currentShift}
        totals={liveShiftTotals}
        sales={sales}
        movements={movements}
        onClose={() => setIsCloseShiftModalOpen(false)}
        onShiftClosed={handleShiftClosed}
      />
    );
  }

  if (isExpenseModalOpen) {
    return (
      <PosExpenseModal
        openShiftId={currentShift.id}
        onClose={() => setIsExpenseModalOpen(false)}
        onExpenseCreated={handleExpenseCreated}
      />
    );
  }

  if (linkingTarget) {
    return (
      <PosLinkItemView
        sale={linkingTarget.sale}
        item={linkingTarget.item}
        products={products}
        staffName={activeStaffName}
        onClose={() => setLinkingTarget(null)}
        onLinked={async ({
          productId,
          productName,
          productStockAfter,
          deductedStock,
        }) => {
          if (deductedStock) {
            setProducts((prev) =>
              prev.map((p) =>
                p.id === productId ? { ...p, stock: productStockAfter } : p
              )
            );
          }

          const supabase = createSupabaseBrowserClient();
          const posRepo = new PosRepository(supabase);
          const refreshedSales = await posRepo.findPosSalesWithDetails();
          setSales(refreshedSales);

          setLinkingTarget(null);
          setFeedback({
            type: "success",
            text: `¡Listo! Venta ${linkingTarget.sale.folio} asociada a "${productName}"${
              deductedStock
                ? ` (stock actualizado a ${productStockAfter} uds).`
                : " (sin modificar stock)."
            }`,
          });
          router.refresh();
        }}
      />
    );
  }

  if (isCheckoutOpen) {
    return (
      <div className="mx-auto max-w-2xl space-y-5">
        <div className="flex flex-col gap-3">
          <button
            type="button"
            onClick={() => setIsCheckoutOpen(false)}
            className="inline-flex w-fit items-center gap-2 rounded-full border border-[#E4E4E7] bg-white px-4 py-2 text-xs font-bold text-[#18181B] shadow-2xs transition-colors hover:border-[#E11D62] hover:text-[#E11D62] active:scale-95"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Volver al catálogo POS</span>
          </button>

          <div>
            <p className="text-fluid-eyebrow font-extrabold uppercase text-[#E11D62]">
              Punto de Venta
            </p>
            <h1 className="text-fluid-title mt-1 font-extrabold text-[#18181B]">
              Finalizar Cobro
            </h1>
            <p className="mt-1 text-xs text-[#52525B]">
              Revisa las piezas, elige el tipo de operación y confirma el pago.
            </p>
          </div>
        </div>

        <div className="space-y-5 rounded-2xl border border-[#E4E4E7] bg-white p-4 shadow-xs sm:p-6">
          <div>
            <p className="mb-2 text-xs font-extrabold uppercase tracking-wider text-[#52525B]">
              Resumen de artículos ({cartCount})
            </p>
            <ul className="space-y-2">
              {cart.map((item) => (
                <li
                  key={item.key}
                  className="flex items-center justify-between gap-2 rounded-xl bg-[#F8F9FA] px-3 py-2.5 text-xs"
                >
                  <div className="min-w-0 pr-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <p className="truncate font-bold text-[#18181B]">
                        {getCartItemName(item)}
                      </p>
                      {item.kind === "custom" && (
                        <Badge variant="warning">Sin artículo</Badge>
                      )}
                    </div>
                    <p className="tabular-nums text-[#52525B]">
                      {financialCalculatorService.formatMXN(
                        getCartItemUnitPrice(item)
                      )}{" "}
                      c/u
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        updateCartQty(item.key, item.quantity - 1)
                      }
                      className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#E4E4E7] bg-white active:scale-95"
                    >
                      <Minus className="h-3.5 w-3.5" />
                    </button>
                    <span className="tabular-nums w-6 text-center text-sm font-bold">
                      {item.quantity}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        updateCartQty(item.key, item.quantity + 1)
                      }
                      className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#E4E4E7] bg-white active:scale-95"
                    >
                      <Plus className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => updateCartQty(item.key, 0)}
                      className="ml-1 flex h-8 w-8 items-center justify-center rounded-lg text-red-500 hover:bg-red-50"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          </div>

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <button
              type="button"
              onClick={() => setSaleType("contado")}
              className={`rounded-xl border py-3 text-xs font-extrabold uppercase tracking-wider transition-all ${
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
              className={`rounded-xl border py-3 text-xs font-extrabold uppercase tracking-wider transition-all ${
                saleType === "apartado"
                  ? "border-[#E11D62] bg-[#FFF0F4] text-[#E11D62]"
                  : "border-[#E4E4E7] text-[#52525B]"
              }`}
            >
              Apartado ({defaultLayawayPercent}% mín.)
            </button>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-[#52525B]">
                {saleType === "apartado"
                  ? "Nombre de clienta *"
                  : "Nombre (opcional)"}
              </label>
              <input
                type="text"
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                placeholder={
                  saleType === "apartado"
                    ? "Nombre de clienta *"
                    : "Nombre (opcional)"
                }
                className="w-full rounded-xl border border-[#E4E4E7] bg-[#F8F9FA] px-3.5 py-3 text-base text-[#18181B] focus:border-[#E11D62] focus:bg-white focus:outline-none sm:py-2.5 sm:text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-[#52525B]">
                {saleType === "apartado"
                  ? "Teléfono / WhatsApp *"
                  : "Teléfono (opcional)"}
              </label>
              <input
                type="tel"
                value={customerPhone}
                onChange={(e) => setCustomerPhone(e.target.value)}
                placeholder={
                  saleType === "apartado"
                    ? "Teléfono / WhatsApp *"
                    : "Teléfono (opcional)"
                }
                className="w-full rounded-xl border border-[#E4E4E7] bg-[#F8F9FA] px-3.5 py-3 text-base text-[#18181B] focus:border-[#E11D62] focus:bg-white focus:outline-none sm:py-2.5 sm:text-sm"
              />
            </div>
          </div>

          {saleType === "apartado" && (
            <div className="space-y-3 rounded-xl border border-[#FECDD8] bg-[#FFF0F4] p-4">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-extrabold text-[#E11D62]">
                  Política de apartado{" "}
                  {activeBranch ? `(${activeBranch.name})` : ""}
                </span>
                <span className="rounded-full bg-white px-2.5 py-0.5 text-[11px] font-bold text-[#18181B] ring-1 ring-[#FECDD8]">
                  Plazo: {layawayDaysLimit}{" "}
                  {layawayDaysLimit === 1 ? "día" : "días"} · Límite:{" "}
                  {formatDueDateFriendly(computeLocalDueDateIso(layawayDaysLimit))}
                </span>
              </div>

              <div>
                <label className="block text-xs font-bold text-[#E11D62]">
                  Anticipo a cobrar hoy (mínimo {defaultLayawayPercent}%:{" "}
                  {financialCalculatorService.formatMXN(minimumLayawayDeposit)})
                </label>
                <input
                  type="number"
                  inputMode="decimal"
                  step="0.01"
                  min={minimumLayawayDeposit}
                  max={cartTotal}
                  value={layawayDeposit}
                  onChange={(e) => setLayawayDeposit(e.target.value)}
                  className="tabular-nums mt-1.5 w-full rounded-xl border border-[#FECDD8] bg-white px-3.5 py-3 text-base font-extrabold text-[#18181B] focus:border-[#E11D62] focus:outline-none sm:py-2.5"
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#52525B]">
                <span>
                  Restará por pagar:{" "}
                  <strong className="tabular-nums text-[#18181B]">
                    {financialCalculatorService.formatMXN(
                      Math.max(0, cartTotal - (Number(layawayDeposit) || 0))
                    )}
                  </strong>
                </span>
                <span className="text-[11px] font-semibold text-emerald-700">
                  ✓ Stock apartado y descontado al confirmar
                </span>
              </div>
            </div>
          )}

          <div>
            <p className="mb-2 text-xs font-extrabold uppercase tracking-wider text-[#52525B]">
              Método de pago
            </p>
            <div className="grid grid-cols-3 gap-2">
              {PAYMENT_METHODS.map((pm) => (
                <button
                  key={pm.value}
                  type="button"
                  onClick={() => setPaymentMethod(pm.value)}
                  className={`flex flex-col items-center rounded-xl border py-3 text-xs font-bold transition-all ${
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
          </div>

          {paymentMethod === "tarjeta" && (
            <div className="flex flex-col gap-2.5 rounded-xl border border-[#E4E4E7] bg-[#F8F9FA] p-3.5 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-2.5">
                <span
                  className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                    pointStatus === "online"
                      ? "bg-emerald-100 text-emerald-700"
                      : "bg-amber-100 text-amber-700"
                  }`}
                >
                  <Smartphone className="h-4 w-4" />
                </span>
                <div>
                  <p className="text-xs font-extrabold text-[#18181B]">
                    Terminal Point Smart 2{" "}
                    <span
                      className={`ml-1 inline-block rounded-full px-2 py-0.5 text-[10px] font-bold ${
                        pointStatus === "online"
                          ? "bg-emerald-100 text-emerald-700"
                          : pointStatus === "checking"
                            ? "bg-zinc-200 text-zinc-600"
                            : "bg-amber-100 text-amber-800"
                      }`}
                    >
                      {pointStatus === "online"
                        ? "Lista"
                        : pointStatus === "checking"
                          ? "Verificando..."
                          : "Revisar"}
                    </span>
                  </p>
                  <p className="text-[11px] text-[#52525B]">
                    {usePointTerminal
                      ? "Se enviará el cobro directo a tu terminal Point Smart 2."
                      : "Registro manual sin enviar señal a la terminal."}
                  </p>
                </div>
              </div>

              <label className="inline-flex cursor-pointer items-center gap-2 self-start rounded-lg border border-[#E4E4E7] bg-white px-3 py-1.5 text-xs font-bold text-[#18181B] sm:self-center">
                <input
                  type="checkbox"
                  checked={usePointTerminal}
                  onChange={(e) => setUsePointTerminal(e.target.checked)}
                  className="h-4 w-4 accent-[#E11D62]"
                />
                <span>Cobrar en Point</span>
              </label>
            </div>
          )}

          {paymentMethod === "efectivo" && (
            <div className="grid grid-cols-1 gap-3 rounded-xl bg-[#F8F9FA] p-4 sm:grid-cols-2">
              <div>
                <label className="text-xs font-bold text-[#52525B]">
                  Recibido en efectivo ($)
                </label>
                <input
                  type="number"
                  inputMode="decimal"
                  step="0.01"
                  value={cashReceived}
                  onChange={(e) => setCashReceived(e.target.value)}
                  placeholder={String(effectiveAmountToPay)}
                  className="tabular-nums mt-1.5 w-full rounded-xl border border-[#E4E4E7] bg-white px-3.5 py-2.5 text-base font-bold text-[#18181B] focus:border-[#E11D62] focus:outline-none sm:text-sm"
                />
              </div>
              <div className="flex flex-col justify-center sm:text-right">
                <span className="text-xs font-bold text-[#52525B]">
                  Cambio a entregar
                </span>
                <span className="tabular-nums text-2xl font-extrabold text-emerald-600">
                  {financialCalculatorService.formatMXN(cashChange)}
                </span>
              </div>
            </div>
          )}

          <div className="space-y-4 border-t border-[#E4E4E7] pt-4">
            <div className="flex items-center justify-between">
              <span className="text-sm font-bold text-[#52525B]">
                Total a cobrar ahora:
              </span>
              <span className="tabular-nums text-2xl font-extrabold text-[#E11D62]">
                {financialCalculatorService.formatMXN(effectiveAmountToPay)}
              </span>
            </div>

            <div className="flex flex-col-reverse gap-2.5 sm:flex-row sm:justify-end">
              <Button
                type="button"
                variant="outline"
                size="lg"
                className="w-full sm:w-auto"
                onClick={() => setIsCheckoutOpen(false)}
              >
                Volver
              </Button>
              <Button
                size="lg"
                className="w-full sm:w-auto"
                isLoading={isSubmitting}
                onClick={handleCompleteSale}
              >
                {paymentMethod === "tarjeta" && usePointTerminal
                  ? "Enviar a Point Smart 2"
                  : `Confirmar ${saleType === "apartado" ? "Apartado" : "Venta"}`}
              </Button>
            </div>
          </div>
        </div>

        {waitingPointState && (
          <PointWaitingModal
            order={waitingPointState.order}
            intentId={waitingPointState.intentId}
            amountToCharge={waitingPointState.amountToCharge}
            providerMode={paymentRuntimeMode}
            staffName={activeStaffName}
            allowPartialPayment={saleType === "apartado"}
            onOrderPaid={handlePointOrderPaid}
            onOrderUpdated={(updated) => {
              setPendingPointOrder(updated);
              setWaitingPointState((prev) =>
                prev ? { ...prev, order: updated } : null
              );
            }}
            onCancelledReturnToEdit={(updated, warning) => {
              setPendingPointOrder(updated);
              setWaitingPointState(null);
              setFeedback({
                type: warning ? "error" : "success",
                text:
                  warning ||
                  "Cobro cancelado en Point Smart 2. Puedes elegir otro método sin perder el carrito.",
              });
            }}
          />
        )}
      </div>
    );
  }

  if (paymentSale) {
    const balanceDue = financialCalculatorService.roundCurrency(
      Number(paymentSale.balance_due)
    );
    const parsedAbono = financialCalculatorService.roundCurrency(
      Number(abonoAmount) || 0
    );
    const halfBalance = financialCalculatorService.roundCurrency(
      balanceDue / 2
    );
    const abonoChange =
      abonoMethod === "efectivo" && (Number(abonoCashReceived) || 0) > 0
        ? Math.max(
            0,
            financialCalculatorService.roundCurrency(
              (Number(abonoCashReceived) || 0) - parsedAbono
            )
          )
        : 0;

    return (
      <div className="mx-auto max-w-2xl space-y-5">
        <div className="flex flex-col gap-3">
          <button
            type="button"
            onClick={() => {
              setPaymentSale(null);
              setAbonoWaitingPointState(null);
              setAbonoError(null);
            }}
            className="inline-flex w-fit items-center gap-2 rounded-full border border-[#E4E4E7] bg-white px-4 py-2 text-xs font-bold text-[#18181B] shadow-2xs transition-colors hover:border-[#E11D62] hover:text-[#E11D62] active:scale-95"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Volver a apartados</span>
          </button>

          <div>
            <p className="text-fluid-eyebrow font-extrabold uppercase text-[#E11D62]">
              Seguimiento de Apartado
            </p>
            <h1 className="text-fluid-title mt-1 font-extrabold text-[#18181B]">
              Cobrar abono a {paymentSale.folio}
            </h1>
            <p className="mt-1 text-xs text-[#52525B]">
              Clienta: <strong className="text-[#18181B]">{paymentSale.customer_name}</strong>{" "}
              ({paymentSale.customer_phone || "Sin teléfono"}) · Saldo restante:{" "}
              <strong className="tabular-nums text-[#E11D62]">
                {financialCalculatorService.formatMXN(balanceDue)}
              </strong>
              {paymentSale.due_date && (
                <>
                  {" "}
                  · Límite:{" "}
                  <strong className="text-[#18181B]">
                    {formatDueDateFriendly(paymentSale.due_date)}
                  </strong>
                </>
              )}
            </p>
          </div>
        </div>

        {/* Artículos asociados al apartado */}
        {paymentSale.pos_sale_items.length > 0 && (
          <div className="rounded-2xl border border-[#E4E4E7] bg-[#F8F9FA] p-4">
            <p className="mb-2 text-[11px] font-extrabold uppercase tracking-wider text-[#52525B]">
              Artículos apartados ({paymentSale.pos_sale_items.length})
            </p>
            <ul className="space-y-1.5 text-xs">
              {paymentSale.pos_sale_items.map((item) => (
                <li
                  key={item.id}
                  className="flex items-center justify-between gap-2 rounded-lg bg-white px-3 py-2"
                >
                  <span className="font-bold text-[#18181B]">
                    {item.quantity}x {item.product_name}{" "}
                    <span className="font-normal text-[#52525B]">
                      [{item.product_sku}]
                    </span>
                  </span>
                  <span className="tabular-nums font-extrabold text-[#18181B]">
                    {financialCalculatorService.formatMXN(
                      Number(item.line_subtotal)
                    )}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}

        {abonoError && (
          <div className="flex items-start gap-2 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-semibold text-red-700">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{abonoError}</span>
          </div>
        )}

        <div className="space-y-5 rounded-2xl border border-[#E4E4E7] bg-white p-4 shadow-xs sm:p-6">
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label
                htmlFor="abono-amount-input"
                className="block text-xs font-extrabold uppercase tracking-wider text-[#52525B]"
              >
                Monto del abono ($)
              </label>
              <div className="flex gap-1.5">
                {balanceDue > 2 && (
                  <button
                    type="button"
                    onClick={() => setAbonoAmount(String(halfBalance))}
                    className="rounded-lg border border-[#E4E4E7] bg-[#F8F9FA] px-2.5 py-1 text-[11px] font-bold text-[#52525B] hover:border-[#E11D62] hover:text-[#E11D62]"
                  >
                    50% ({financialCalculatorService.formatMXN(halfBalance)})
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setAbonoAmount(String(balanceDue))}
                  className="rounded-lg border border-[#FECDD8] bg-[#FFF0F4] px-2.5 py-1 text-[11px] font-extrabold text-[#E11D62] hover:bg-[#E11D62] hover:text-white"
                >
                  Liquidar todo ({financialCalculatorService.formatMXN(balanceDue)})
                </button>
              </div>
            </div>
            <input
              id="abono-amount-input"
              type="number"
              inputMode="decimal"
              step="0.01"
              min="0.01"
              max={balanceDue}
              value={abonoAmount}
              onChange={(e) => setAbonoAmount(e.target.value)}
              className="tabular-nums mt-2 w-full rounded-xl border border-[#E4E4E7] bg-[#F8F9FA] px-3.5 py-3 text-center text-2xl font-extrabold text-[#18181B] focus:border-[#E11D62] focus:bg-white focus:outline-none"
            />
            <p className="mt-1.5 text-center text-xs text-[#52525B]">
              Saldo después de este abono:{" "}
              <strong className="tabular-nums text-[#18181B]">
                {financialCalculatorService.formatMXN(
                  Math.max(0, balanceDue - parsedAbono)
                )}
              </strong>
            </p>
          </div>

          <div>
            <p className="mb-2 text-xs font-extrabold uppercase tracking-wider text-[#52525B]">
              Método de pago del abono
            </p>
            <div className="grid grid-cols-3 gap-2">
              {PAYMENT_METHODS.map((pm) => (
                <button
                  key={pm.value}
                  type="button"
                  onClick={() => setAbonoMethod(pm.value)}
                  className={`flex flex-col items-center rounded-xl border py-3 text-xs font-bold transition-all ${
                    abonoMethod === pm.value
                      ? "border-[#18181B] bg-[#18181B] text-white"
                      : "border-[#E4E4E7] bg-white text-[#52525B]"
                  }`}
                >
                  <CreditCard className="mb-1 h-4 w-4" />
                  <span>{pm.label}</span>
                </button>
              ))}
            </div>
          </div>

          {abonoMethod === "tarjeta" && (
            <div className="flex flex-col gap-2.5 rounded-xl border border-[#E4E4E7] bg-[#F8F9FA] p-3.5 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-2.5">
                <span
                  className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                    pointStatus === "online"
                      ? "bg-emerald-100 text-emerald-700"
                      : "bg-amber-100 text-amber-700"
                  }`}
                >
                  <Smartphone className="h-4 w-4" />
                </span>
                <div>
                  <p className="text-xs font-extrabold text-[#18181B]">
                    Terminal Point Smart 2
                  </p>
                  <p className="text-[11px] text-[#52525B]">
                    {abonoUsePoint
                      ? "Se enviará este abono directo a tu terminal Point Smart 2."
                      : "Registro manual sin enviar señal a la terminal."}
                  </p>
                </div>
              </div>

              <label className="inline-flex cursor-pointer items-center gap-2 self-start rounded-lg border border-[#E4E4E7] bg-white px-3 py-1.5 text-xs font-bold text-[#18181B] sm:self-center">
                <input
                  type="checkbox"
                  checked={abonoUsePoint}
                  onChange={(e) => setAbonoUsePoint(e.target.checked)}
                  className="h-4 w-4 accent-[#E11D62]"
                />
                <span>Cobrar en Point</span>
              </label>
            </div>
          )}

          {abonoMethod === "efectivo" && (
            <div className="grid grid-cols-1 gap-3 rounded-xl bg-[#F8F9FA] p-4 sm:grid-cols-2">
              <div>
                <label className="text-xs font-bold text-[#52525B]">
                  Recibido en efectivo ($)
                </label>
                <input
                  type="number"
                  inputMode="decimal"
                  step="0.01"
                  value={abonoCashReceived}
                  onChange={(e) => setAbonoCashReceived(e.target.value)}
                  placeholder={String(parsedAbono || balanceDue)}
                  className="tabular-nums mt-1.5 w-full rounded-xl border border-[#E4E4E7] bg-white px-3.5 py-2.5 text-base font-bold text-[#18181B] focus:border-[#E11D62] focus:outline-none sm:text-sm"
                />
              </div>
              <div className="flex flex-col justify-center sm:text-right">
                <span className="text-xs font-bold text-[#52525B]">
                  Cambio a entregar
                </span>
                <span className="tabular-nums text-2xl font-extrabold text-emerald-600">
                  {financialCalculatorService.formatMXN(abonoChange)}
                </span>
              </div>
            </div>
          )}

          {(abonoMethod === "transferencia" ||
            (abonoMethod === "tarjeta" && !abonoUsePoint)) && (
            <div>
              <label className="mb-1 block text-xs font-bold text-[#52525B]">
                {abonoMethod === "transferencia"
                  ? "Folio / Referencia de transferencia (opcional)"
                  : "Referencia / Autorización de terminal (opcional)"}
              </label>
              <input
                type="text"
                value={abonoReference}
                onChange={(e) => setAbonoReference(e.target.value)}
                placeholder={
                  abonoMethod === "transferencia"
                    ? "Ej. SPEI-482910"
                    : "Ej. Auth 123456"
                }
                className="w-full rounded-xl border border-[#E4E4E7] bg-[#F8F9FA] px-3.5 py-2.5 text-sm text-[#18181B] focus:border-[#E11D62] focus:bg-white focus:outline-none"
              />
            </div>
          )}

          <div className="flex flex-col-reverse gap-2.5 border-t border-[#E4E4E7] pt-4 sm:flex-row sm:justify-end">
            <Button
              type="button"
              variant="outline"
              size="lg"
              className="w-full sm:w-auto"
              onClick={() => {
                setPaymentSale(null);
                setAbonoWaitingPointState(null);
                setAbonoError(null);
              }}
            >
              Cancelar
            </Button>
            <Button
              size="lg"
              className="w-full sm:w-auto"
              isLoading={isSavingAbono}
              onClick={handleRegisterAbono}
            >
              {abonoMethod === "tarjeta" && abonoUsePoint
                ? "Enviar abono a Point Smart 2"
                : parsedAbono + 0.009 >= balanceDue
                  ? "Liquidar apartado"
                  : "Guardar abono"}
            </Button>
          </div>
        </div>

        {abonoWaitingPointState && (
          <PointWaitingModal
            order={abonoWaitingPointState.order}
            intentId={abonoWaitingPointState.intentId}
            amountToCharge={abonoWaitingPointState.amountToCharge}
            providerMode={paymentRuntimeMode}
            staffName={activeStaffName}
            onOrderPaid={handleAbonoPointPaid}
            onOrderUpdated={(updated) => {
              setAbonoWaitingPointState((prev) =>
                prev ? { ...prev, order: updated } : null
              );
            }}
            onCancelledReturnToEdit={(_updated, warning) => {
              setAbonoWaitingPointState(null);
              setAbonoError(
                warning ||
                  "Cobro cancelado en Point Smart 2. Puedes elegir otro método de pago."
              );
            }}
          />
        )}
      </div>
    );
  }

  return (
    <div className="space-y-3.5">
      {/* ENCABEZADO ULTRA-LIMPIO DE UNA SOLA FILA: SALIR (←) + TÍTULO + POINT + GASTO */}
      <div className="flex items-center justify-between gap-2.5">
        <div className="flex min-w-0 items-center gap-2.5">
          <button
            type="button"
            onClick={() => setIsExitPosModalOpen(true)}
            aria-label="Salir del Punto de Venta o cerrar caja"
            title="Salir del Punto de Venta"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[#E4E4E7] bg-white text-[#18181B] shadow-2xs transition-colors hover:border-[#E11D62] hover:text-[#E11D62] active:scale-95"
          >
            <ArrowLeft className="h-4 w-4" />
          </button>

          <div className="min-w-0">
            <h1 className="truncate text-lg font-extrabold tracking-tight text-[#18181B] sm:text-2xl">
              Punto de Venta
            </h1>
            <div className="mt-0.5 flex items-center gap-1.5 text-xs text-[#52525B] sm:text-sm">
              <span className="inline-flex items-center gap-1 font-semibold text-emerald-700">
                <span className="h-2 w-2 rounded-full bg-emerald-500" />
                Caja
              </span>
              <span className="tabular-nums font-extrabold text-[#18181B]">
                {financialCalculatorService.formatMXN(
                  liveShiftTotals.expectedCash
                )}
              </span>
            </div>
          </div>
        </div>

        {/* Acciones discretas sin botones duplicados (Corte vive en Salir ← y en la pestaña Caja) */}
        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
          <button
            type="button"
            onClick={() => setIsPointHealthOpen(true)}
            aria-label="Estado de terminal Point Smart 2"
            title={
              pointStatus === "online"
                ? "Point Smart 2: Lista"
                : "Revisar Point Smart 2"
            }
            className={`relative flex h-11 w-11 items-center justify-center rounded-xl border transition-all active:scale-95 sm:w-auto sm:gap-1.5 sm:px-3 ${
              pointStatus === "online"
                ? "border-emerald-200 bg-emerald-50/80 text-emerald-700 hover:bg-emerald-100"
                : pointStatus === "checking"
                  ? "border-[#E4E4E7] bg-white text-zinc-500"
                  : "border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100"
            }`}
          >
            <Smartphone className="h-4 w-4 shrink-0" />
            <span
              className={`absolute right-1.5 top-1.5 h-2 w-2 rounded-full sm:static ${
                pointStatus === "online"
                  ? "bg-emerald-500"
                  : pointStatus === "checking"
                    ? "animate-pulse bg-zinc-400"
                    : "bg-amber-500"
              }`}
            />
            <span className="hidden text-xs font-bold sm:inline">Point</span>
          </button>

          <button
            type="button"
            onClick={() => setIsExpenseModalOpen(true)}
            aria-label="Registrar gasto o salida de efectivo"
            title="Registrar gasto"
            className="flex h-11 w-11 items-center justify-center rounded-xl border border-[#E4E4E7] bg-white text-[#18181B] transition-colors hover:border-[#E11D62] hover:bg-[#FFF0F4] hover:text-[#E11D62] active:scale-95 sm:w-auto sm:gap-1.5 sm:px-3"
          >
            <ArrowDownCircle className="h-4 w-4 text-[#E11D62]" />
            <span className="hidden text-xs font-bold sm:inline">Gasto</span>
          </button>
        </div>
      </div>

      {feedback && (
        <div
          className={`flex items-center justify-between gap-2 rounded-2xl border px-4 py-3 text-xs font-semibold ${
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

      {/* PESTAÑAS MINIMALISTAS TIPO SEGMENTO */}
      <div className="grid grid-cols-4 gap-1 rounded-2xl bg-zinc-200/70 p-1">
        {(
          [
            { id: "vender", label: "Vender", icon: Store },
            {
              id: "apartados",
              label:
                activeLayaways.length > 0
                  ? `Apart. (${activeLayaways.length})`
                  : "Apartados",
              icon: ReceiptText,
            },
            {
              id: "historial",
              label:
                pendingUnlinkedItemsCount > 0
                  ? `Ventas (${pendingUnlinkedItemsCount})`
                  : "Ventas",
              icon: History,
            },
            { id: "caja", label: "Caja", icon: Wallet },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`flex flex-col items-center justify-center gap-1 rounded-xl py-2 text-xs font-extrabold transition-all sm:flex-row sm:gap-2 sm:py-2.5 sm:text-sm ${
                isActive
                  ? "bg-white text-[#E11D62] shadow-xs"
                  : "text-[#52525B] hover:text-[#18181B]"
              }`}
            >
              <Icon className="h-4 w-4 shrink-0 sm:h-5 sm:w-5" />
              <span className="truncate">{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* =================================================================== */}
      {/* TAB 1: VENDER                                                       */}
      {/* =================================================================== */}
      {activeTab === "vender" && (
        <div className="space-y-3">
          {/* Fila única estratégica: Buscador con escáner integrado + Monto libre + Alternar vista */}
          <div className="flex items-center gap-2">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
              <input
                type="text"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter" && search.trim()) {
                    const exactMatch = products.find(
                      (p) =>
                        p.is_active &&
                        p.sku.trim().toUpperCase() ===
                          search.trim().toUpperCase()
                    );
                    if (exactMatch) {
                      event.preventDefault();
                      handlePosBarcodeScanned(exactMatch.sku);
                    }
                  }
                }}
                placeholder="Buscar o escanear SKU..."
                className="w-full rounded-xl border border-[#E4E4E7] bg-white py-2.5 pl-10 pr-12 text-sm text-[#18181B] focus:border-[#E11D62] focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setIsPosScannerOpen(true)}
                aria-label="Escanear código de barras para agregar al carrito"
                title="Escanear código de barras"
                className="absolute right-1.5 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-lg bg-[#18181B] text-white shadow-2xs transition-colors hover:bg-[#E11D62] active:scale-95"
              >
                <ScanBarcode className="h-4 w-4" />
              </button>
            </div>

            <button
              type="button"
              onClick={() => setIsQuickChargeOpen((prev) => !prev)}
              aria-label="Cobro rápido por monto libre"
              title="Cobrar por monto sin artículo cargado"
              className={`inline-flex h-11 shrink-0 items-center justify-center gap-1.5 rounded-xl border px-3 text-sm font-extrabold transition-all active:scale-95 ${
                isQuickChargeOpen
                  ? "border-[#E11D62] bg-[#FFF0F4] text-[#E11D62]"
                  : "border-[#E4E4E7] bg-white text-[#18181B] hover:border-[#E11D62] hover:text-[#E11D62]"
              }`}
            >
              <Calculator className="h-4 w-4 shrink-0 text-[#E11D62]" />
              <span className="sm:hidden">+$</span>
              <span className="hidden sm:inline">
                {isQuickChargeOpen ? "Ocultar monto" : "Monto libre"}
              </span>
            </button>

            <button
              type="button"
              onClick={() =>
                setViewMode((prev) => (prev === "cards" ? "list" : "cards"))
              }
              aria-label={
                viewMode === "cards"
                  ? "Cambiar a vista de lista"
                  : "Cambiar a vista de tarjetas"
              }
              title={
                viewMode === "cards" ? "Ver como lista" : "Ver como tarjetas"
              }
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[#E4E4E7] bg-white text-[#52525B] transition-colors hover:border-[#18181B] hover:text-[#18181B] active:scale-95 sm:hidden"
            >
              {viewMode === "cards" ? (
                <List className="h-4 w-4" />
              ) : (
                <LayoutGrid className="h-4 w-4" />
              )}
            </button>

            <div className="hidden sm:block">
              <ViewModeToggle mode={viewMode} onChange={setViewMode} />
            </div>
          </div>

          {/* PANEL DE COBRO RÁPIDO POR MONTO LIBRE (PARA VENDER SIN ARTÍCULO CARGADO) */}
          {isQuickChargeOpen && (
            <div className="rounded-2xl border-2 border-[#FECDD8] bg-gradient-to-br from-white to-[#FFF7F9] p-4 shadow-xs sm:p-5">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#E11D62] text-white">
                      <Calculator className="h-4 w-4" />
                    </span>
                    <h2 className="text-sm font-extrabold text-[#18181B]">
                      Cobro rápido por monto libre
                    </h2>
                  </div>
                  <p className="mt-1 text-xs text-[#52525B]">
                    Cobra con efectivo, transferencia, tarjeta o Point Smart 2
                    sin tener el artículo cargado. Después podrás asociarlo a su
                    producto desde <strong>Ventas</strong>.
                  </p>
                </div>
                {products.some((p) => p.is_active) && (
                  <button
                    type="button"
                    onClick={() => setIsQuickChargeOpen(false)}
                    className="rounded-lg p-1 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700"
                    aria-label="Cerrar panel de cobro rápido"
                  >
                    <X className="h-4 w-4" />
                  </button>
                )}
              </div>

              <div className="mt-3.5 grid grid-cols-1 gap-3 sm:grid-cols-12">
                <div className="sm:col-span-4">
                  <label className="mb-1 block text-[11px] font-extrabold uppercase tracking-wider text-[#52525B]">
                    Monto unitario ($) *
                  </label>
                  <input
                    type="number"
                    inputMode="decimal"
                    step="0.01"
                    min="0.01"
                    value={quickAmount}
                    onChange={(e) => setQuickAmount(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        handleAddQuickCharge(false);
                      }
                    }}
                    placeholder="Ej. 450.00"
                    className="tabular-nums w-full rounded-xl border border-[#E4E4E7] bg-white px-3.5 py-2.5 text-lg font-extrabold text-[#18181B] focus:border-[#E11D62] focus:outline-none"
                  />
                </div>

                <div className="sm:col-span-5">
                  <label className="mb-1 block text-[11px] font-extrabold uppercase tracking-wider text-[#52525B]">
                    Concepto / Referencia (opcional)
                  </label>
                  <input
                    type="text"
                    value={quickDescription}
                    onChange={(e) => setQuickDescription(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        handleAddQuickCharge(false);
                      }
                    }}
                    placeholder="Ej. Blusa negra M, Perfume, Aretes..."
                    className="w-full rounded-xl border border-[#E4E4E7] bg-white px-3.5 py-3 text-sm text-[#18181B] focus:border-[#E11D62] focus:outline-none"
                  />
                </div>

                <div className="sm:col-span-3">
                  <label className="mb-1 block text-[11px] font-extrabold uppercase tracking-wider text-[#52525B]">
                    Cantidad
                  </label>
                  <div className="flex h-[46px] items-center justify-between rounded-xl border border-[#E4E4E7] bg-white px-2">
                    <button
                      type="button"
                      onClick={() => setQuickQty((q) => Math.max(1, q - 1))}
                      className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#F8F9FA] text-[#18181B] hover:bg-zinc-200 active:scale-95"
                    >
                      <Minus className="h-3.5 w-3.5" />
                    </button>
                    <span className="tabular-nums text-sm font-extrabold text-[#18181B]">
                      {quickQty}
                    </span>
                    <button
                      type="button"
                      onClick={() => setQuickQty((q) => q + 1)}
                      className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#F8F9FA] text-[#18181B] hover:bg-zinc-200 active:scale-95"
                    >
                      <Plus className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </div>

              <div className="mt-3.5 flex flex-col gap-2 sm:flex-row sm:justify-end">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="w-full sm:w-auto"
                  onClick={() => handleAddQuickCharge(false)}
                >
                  <Plus className="h-4 w-4" />
                  <span>Agregar al carrito</span>
                </Button>
                <Button
                  type="button"
                  size="sm"
                  className="w-full sm:w-auto"
                  onClick={() => handleAddQuickCharge(true)}
                >
                  <ShoppingBag className="h-4 w-4" />
                  <span>Agregar y cobrar ahora</span>
                </Button>
              </div>
            </div>
          )}

          {/* Lista compacta de montos libres ya agregados al carrito */}
          {cart.some((item) => item.kind === "custom") && (
            <div className="rounded-2xl border border-amber-200 bg-amber-50/60 p-3">
              <p className="mb-2 flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-amber-800">
                <Tag className="h-3.5 w-3.5" />
                <span>Montos libres en tu cobro actual</span>
              </p>
              <div className="space-y-1.5">
                {cart
                  .filter((item) => item.kind === "custom")
                  .map((item) => (
                    <div
                      key={item.key}
                      className="flex items-center justify-between gap-2 rounded-xl bg-white px-3 py-2 text-xs shadow-2xs"
                    >
                      <div className="min-w-0">
                        <p className="truncate font-bold text-[#18181B]">
                          {item.quantity}x {item.name}
                        </p>
                        <p className="tabular-nums text-[11px] text-[#52525B]">
                          {financialCalculatorService.formatMXN(item.unitPrice)}{" "}
                          c/u · Total:{" "}
                          <strong className="text-[#E11D62]">
                            {financialCalculatorService.formatMXN(
                              item.unitPrice * item.quantity
                            )}
                          </strong>
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => updateCartQty(item.key, 0)}
                        className="rounded-lg p-1.5 text-red-500 hover:bg-red-50"
                        aria-label="Quitar monto libre"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  ))}
              </div>
            </div>
          )}

          {/* Categorías con 100% del ancho libre (sin cortes) */}
          <div className="no-scrollbar flex gap-2 overflow-x-auto pb-0.5">
            <button
              type="button"
              onClick={() => setCategory("todas")}
              className={`shrink-0 rounded-full px-4 py-1.5 text-xs font-bold transition-colors sm:text-sm ${
                category === "todas"
                  ? "bg-[#18181B] text-white"
                  : "border border-[#E4E4E7] bg-white text-[#52525B] hover:text-[#18181B]"
              }`}
            >
              Todas
            </button>
            {PRODUCT_CATEGORIES.map((c) => (
              <button
                key={c.value}
                type="button"
                onClick={() => setCategory(c.value)}
                className={`shrink-0 rounded-full px-4 py-1.5 text-xs font-bold transition-colors sm:text-sm ${
                  category === c.value
                    ? "bg-[#18181B] text-white"
                    : "border border-[#E4E4E7] bg-white text-[#52525B] hover:text-[#18181B]"
                }`}
              >
                {c.label}
              </button>
            ))}
          </div>

          {filteredProducts.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[#D4D4D8] bg-white p-8 text-center">
              <Store className="mx-auto h-7 w-7 text-zinc-400" />
              <p className="mt-2 text-sm font-extrabold text-[#18181B]">
                {products.length === 0
                  ? "Aún no tienes artículos cargados en el catálogo"
                  : "No se encontraron artículos con ese filtro"}
              </p>
              <p className="mt-1 text-xs text-[#52525B]">
                Puedes seguir vendiendo normalmente usando{" "}
                <strong>Cobro rápido por monto libre</strong> y asociar la venta
                después cuando registres tus artículos.
              </p>
              {!isQuickChargeOpen && (
                <Button
                  type="button"
                  size="sm"
                  className="mt-3.5"
                  onClick={() => setIsQuickChargeOpen(true)}
                >
                  <Calculator className="h-4 w-4" />
                  <span>Abrir cobro rápido ($)</span>
                </Button>
              )}
            </div>
          ) : viewMode === "cards" ? (
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 sm:gap-3 lg:grid-cols-4">
              {filteredProducts.map((product) => {
                const inCart =
                  cart.find(
                    (c) => c.kind === "catalog" && c.product.id === product.id
                  )?.quantity ?? 0;
                return (
                  <button
                    key={product.id}
                    type="button"
                    disabled={product.stock <= 0}
                    onClick={() => addToCart(product)}
                    className={`group relative flex flex-col overflow-hidden rounded-2xl border bg-white p-2.5 text-left shadow-xs transition-all active:scale-[0.97] disabled:opacity-45 sm:p-3 ${
                      inCart > 0
                        ? "border-[#E11D62] ring-1 ring-[#E11D62]/30"
                        : "border-[#E4E4E7] hover:border-[#E11D62]"
                    }`}
                  >
                    <div className="relative aspect-square w-full overflow-hidden rounded-xl bg-[#F4F4F5]">
                      <ProductImage
                        imageUrl={product.image_url}
                        name={product.name}
                        category={product.category}
                        color={product.color}
                        className="h-full w-full object-cover"
                      />
                      {inCart > 0 && (
                        <span className="tabular-nums absolute right-2 top-2 flex h-6 min-w-6 items-center justify-center rounded-full bg-[#E11D62] px-1.5 text-xs font-extrabold text-white shadow-md">
                          {inCart}
                        </span>
                      )}
                      {product.stock <= 0 && (
                        <span className="absolute inset-0 flex items-center justify-center bg-[#18181B]/60 text-[11px] font-extrabold uppercase tracking-wider text-white">
                          Agotado
                        </span>
                      )}
                    </div>
                    <p className="mt-2.5 line-clamp-2 text-sm font-bold leading-snug text-[#18181B]">
                      {product.name}
                    </p>
                    <div className="mt-auto flex items-center justify-between pt-2">
                      <span className="tabular-nums text-base font-extrabold text-[#E11D62]">
                        {financialCalculatorService.formatMXN(
                          Number(product.sale_price)
                        )}
                      </span>
                      <span
                        className={`text-xs font-bold ${
                          product.stock <= 3 ? "text-amber-600" : "text-zinc-500"
                        }`}
                      >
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
                  cart.find(
                    (c) => c.kind === "catalog" && c.product.id === product.id
                  )?.quantity ?? 0;
                return (
                  <button
                    key={product.id}
                    type="button"
                    disabled={product.stock <= 0}
                    onClick={() => addToCart(product)}
                    className={`flex w-full items-center justify-between gap-3 rounded-xl border bg-white p-3 text-left shadow-xs transition-all active:scale-[0.99] disabled:opacity-45 ${
                      inCart > 0
                        ? "border-[#E11D62] bg-[#FFF0F4]/25"
                        : "border-[#E4E4E7] hover:border-[#E11D62]"
                    }`}
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <div className="h-12 w-12 shrink-0 overflow-hidden rounded-lg bg-[#F4F4F5]">
                        <ProductImage
                          imageUrl={product.image_url}
                          name={product.name}
                          category={product.category}
                          color={product.color}
                          className="h-full w-full object-cover"
                        />
                      </div>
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
                      <span className="tabular-nums text-sm font-extrabold text-[#E11D62]">
                        {financialCalculatorService.formatMXN(
                          Number(product.sale_price)
                        )}
                      </span>
                      {inCart > 0 && (
                        <span className="tabular-nums flex h-6 min-w-6 items-center justify-center rounded-full bg-[#E11D62] px-1.5 text-xs font-extrabold text-white">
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
            <div className="fixed bottom-[calc(0.85rem+env(safe-area-inset-bottom))] left-[max(0.75rem,env(safe-area-inset-left))] right-[max(0.75rem,env(safe-area-inset-right))] z-30 lg:sticky lg:inset-x-auto lg:bottom-4">
              <button
                type="button"
                onClick={handleOpenCheckout}
                className="flex w-full items-center justify-between rounded-2xl bg-[#18181B] px-4 py-3.5 text-white shadow-2xl ring-2 ring-[#E11D62] transition-transform active:scale-[0.99] sm:px-5 sm:py-4"
              >
                <div className="flex items-center gap-3">
                  <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#E11D62]">
                    <ShoppingBag className="h-5 w-5" />
                  </span>
                  <div className="text-left">
                    <p className="text-xs font-bold uppercase tracking-wider text-zinc-300">
                      {cartCount} {cartCount === 1 ? "artículo" : "artículos"}
                    </p>
                    <p className="tabular-nums text-xl font-extrabold">
                      {financialCalculatorService.formatMXN(cartTotal)}
                    </p>
                  </div>
                </div>
                <span className="rounded-xl bg-[#FF2E5B] px-4 py-2.5 text-sm font-extrabold text-white">
                  Cobrar
                </span>
              </button>
            </div>
          )}
        </div>
      )}

      {/* =================================================================== */}
      {/* TAB 2: APARTADOS                                                    */}
      {/* =================================================================== */}
      {activeTab === "apartados" && (
        <PosLayawaysSection
          sales={sales}
          activeBranch={activeBranch}
          defaultLayawayPercent={defaultLayawayPercent}
          layawayDaysLimit={layawayDaysLimit}
          onCollectAbono={openAbonoForm}
          onCancelLayaway={handleRequestCancelSale}
          onLinkItem={(sale, item) => setLinkingTarget({ sale, item })}
        />
      )}

      {/* =================================================================== */}
      {/* TAB 3: HISTORIAL DE VENTAS                                          */}
      {/* =================================================================== */}
      {activeTab === "historial" && (
        <div className="space-y-3.5">
          {/* Ganancias de hoy divididas en 3 partes + Inversión a reponer */}
          <ProfitSplitCard
            title="Ganancias de hoy (Reparto en 3 partes)"
            subtitle="Inversión apartada para volver a comprar + ganancia dividida entre Socia 1, Socia 2 y Fondo Empresa."
            summary={todaySalesProfit.summary}
            unlinkedQuickItemsCount={todaySalesProfit.unlinkedCount}
          />

          {pendingUnlinkedItemsCount > 0 && (
            <div className="flex flex-col gap-2.5 rounded-2xl border border-amber-200 bg-amber-50/80 p-3.5 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-start gap-2.5">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-800">
                  <Link2 className="h-4 w-4" />
                </span>
                <div>
                  <p className="text-xs font-extrabold text-amber-900">
                    Tienes {pendingUnlinkedItemsCount}{" "}
                    {pendingUnlinkedItemsCount === 1
                      ? "cobro rápido pendiente"
                      : "cobros rápidos pendientes"}{" "}
                    de asociar a un artículo
                  </p>
                  <p className="text-[11px] text-amber-800/90">
                    Tus ingresos y caja ya están registrados. Cuando cargues el
                    artículo en Inventario, asócialo aquí para llevar costos y
                    stock exactos.
                  </p>
                </div>
              </div>

              <div className="flex shrink-0 gap-1.5">
                <button
                  type="button"
                  onClick={() => setHistoryFilter("all")}
                  className={`rounded-lg px-3 py-1.5 text-xs font-bold transition-colors ${
                    historyFilter === "all"
                      ? "bg-[#18181B] text-white"
                      : "border border-amber-200 bg-white text-[#52525B]"
                  }`}
                >
                  Todas ({sales.length})
                </button>
                <button
                  type="button"
                  onClick={() => setHistoryFilter("pending_link")}
                  className={`rounded-lg px-3 py-1.5 text-xs font-bold transition-colors ${
                    historyFilter === "pending_link"
                      ? "bg-amber-600 text-white"
                      : "border border-amber-300 bg-white text-amber-800"
                  }`}
                >
                  Por asociar ({pendingLinkSales.length})
                </button>
              </div>
            </div>
          )}

          {visibleHistorySales.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[#D4D4D8] bg-white p-10 text-center text-sm text-[#52525B]">
              {historyFilter === "pending_link"
                ? "¡Excelente! No tienes cobros rápidos pendientes por asociar."
                : "Aún no hay ventas registradas en el Punto de Venta."}
            </div>
          ) : (
            visibleHistorySales.map((sale) => {
              const unlinkedCount =
                sale.status !== "Cancelada"
                  ? sale.pos_sale_items.filter((i) => i.product_id === null)
                      .length
                  : 0;

              return (
                <div
                  key={sale.id}
                  className={`rounded-2xl border bg-white p-4 shadow-xs sm:p-5 ${
                    unlinkedCount > 0
                      ? "border-amber-200 ring-1 ring-amber-100"
                      : "border-[#E4E4E7]"
                  }`}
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
                        {unlinkedCount > 0 && (
                          <Badge variant="warning">Por asociar</Badge>
                        )}
                      </div>
                      <p className="mt-1 text-xs text-[#52525B]">
                        Cliente: <strong>{sale.customer_name}</strong> ·
                        Atendió: <strong>{sale.staff_name}</strong> ·{" "}
                        {new Date(sale.created_at).toLocaleString("es-MX", {
                          dateStyle: "short",
                          timeStyle: "short",
                        })}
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
                        <p className="tabular-nums text-base font-extrabold text-[#18181B]">
                          {financialCalculatorService.formatMXN(
                            Number(sale.total_amount)
                          )}
                        </p>
                        <p className="tabular-nums text-[11px] text-[#52525B]">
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

                  {/* Detalle de conceptos vendidos + botón para asociar artículos pendientes */}
                  {sale.pos_sale_items.length > 0 && (
                    <div className="mt-3 space-y-1.5 border-t border-[#F4F4F5] pt-3">
                      {sale.pos_sale_items.map((item) => {
                        const isUnlinked = item.product_id === null;
                        return (
                          <div
                            key={item.id}
                            className={`flex flex-wrap items-center justify-between gap-2 rounded-xl px-3 py-2 text-xs ${
                              isUnlinked && sale.status !== "Cancelada"
                                ? "border border-amber-200 bg-amber-50/70"
                                : "bg-[#F8F9FA]"
                            }`}
                          >
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="font-bold text-[#18181B]">
                                  {item.quantity}x {item.product_name}
                                </span>
                                <span className="text-[10px] font-semibold text-[#52525B]">
                                  [{item.product_sku}]
                                </span>
                              </div>
                              <p className="tabular-nums text-[11px] text-[#52525B]">
                                {financialCalculatorService.formatMXN(
                                  Number(item.unit_sale_price)
                                )}{" "}
                                c/u · Subtotal:{" "}
                                <strong className="text-[#18181B]">
                                  {financialCalculatorService.formatMXN(
                                    Number(item.line_subtotal)
                                  )}
                                </strong>
                              </p>
                            </div>

                            {isUnlinked && sale.status !== "Cancelada" && (
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                className="border-amber-300 bg-white text-amber-900 hover:border-[#E11D62] hover:bg-[#FFF0F4] hover:text-[#E11D62]"
                                onClick={() =>
                                  setLinkingTarget({ sale, item })
                                }
                              >
                                <Link2 className="h-3.5 w-3.5" />
                                <span>Asociar artículo</span>
                              </Button>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      )}

      {/* =================================================================== */}
      {/* TAB 4: CAJA, GASTOS Y CORTE (UNIFICADO)                             */}
      {/* =================================================================== */}
      {activeTab === "caja" && (
        <div className="space-y-4">
          {/* Resumen visual en vivo del turno */}
          <section className="rounded-2xl border border-[#E4E4E7] bg-white p-4 shadow-xs sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-fluid-section font-extrabold text-[#18181B]">
                  Estado de tu Caja Hoy
                </h2>
                <p className="text-xs text-[#52525B]">
                  Turno abierto el{" "}
                  <strong className="text-[#18181B]">
                    {new Date(currentShift.opened_at).toLocaleString("es-MX")}
                  </strong>
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1 rounded-full bg-[#F8F9FA] px-3 py-1 text-[11px] font-bold text-[#52525B]">
                  <Clock className="h-3.5 w-3.5 text-[#E11D62]" />
                  <span>{liveShiftTotals.salesCount} operaciones</span>
                </span>
                <button
                  type="button"
                  onClick={() => handleDownloadShiftPdf(currentShift)}
                  title="Descargar corte parcial en PDF"
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#FECDD8] bg-[#FFF0F4] px-2.5 py-1.5 text-[11px] font-bold text-[#E11D62] transition-colors hover:bg-[#FFE4EC] active:scale-95"
                >
                  <FileDown className="h-3.5 w-3.5" />
                  <span>PDF Parcial</span>
                </button>
                <button
                  type="button"
                  onClick={() => handlePrintShiftPdf(currentShift)}
                  title="Imprimir corte parcial"
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#E4E4E7] bg-white px-2.5 py-1.5 text-[11px] font-bold text-[#18181B] transition-colors hover:border-[#18181B] active:scale-95"
                >
                  <Printer className="h-3.5 w-3.5" />
                  <span>Imprimir</span>
                </button>
              </div>
            </div>

            {/* Ecuación visual fácil de entender */}
            <div className="mt-4 grid grid-cols-2 gap-2.5 lg:grid-cols-5">
              <div className="rounded-xl bg-[#F8F9FA] p-3.5">
                <p className="text-[11px] font-bold text-[#52525B]">
                  Fondo Inicial
                </p>
                <p className="text-fluid-kpi mt-1 font-extrabold text-[#18181B]">
                  {financialCalculatorService.formatMXN(
                    Number(currentShift.opening_cash)
                  )}
                </p>
              </div>
              <div className="rounded-xl bg-emerald-50/70 p-3.5">
                <p className="text-[11px] font-bold text-emerald-700">
                  + Ventas Efectivo
                </p>
                <p className="text-fluid-kpi mt-1 font-extrabold text-emerald-700">
                  {financialCalculatorService.formatMXN(
                    liveShiftTotals.cashSales
                  )}
                </p>
              </div>
              <div className="rounded-xl bg-red-50/70 p-3.5">
                <p className="text-[11px] font-bold text-red-600">
                  - Gastos Efectivo
                </p>
                <p className="text-fluid-kpi mt-1 font-extrabold text-red-600">
                  {financialCalculatorService.formatMXN(
                    liveShiftTotals.cashExpenses
                  )}
                </p>
              </div>
              <div className="rounded-xl border-2 border-[#FECDD8] bg-[#FFF0F4] p-3.5">
                <p className="text-[11px] font-extrabold text-[#E11D62]">
                  = Debe haber en Caja
                </p>
                <p className="text-fluid-kpi mt-1 font-extrabold text-[#18181B]">
                  {financialCalculatorService.formatMXN(
                    liveShiftTotals.expectedCash
                  )}
                </p>
              </div>
              <div className="col-span-2 rounded-xl bg-[#F8F9FA] p-3.5 lg:col-span-1">
                <p className="text-[11px] font-bold text-[#52525B]">
                  Tarjeta / Transf.
                </p>
                <p className="text-fluid-kpi mt-1 font-extrabold text-[#18181B]">
                  {financialCalculatorService.formatMXN(
                    liveShiftTotals.cardSales + liveShiftTotals.transferSales
                  )}
                </p>
              </div>
            </div>

            {/* Acciones principales de Caja */}
            <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <Button
                type="button"
                variant="outline"
                size="lg"
                onClick={() => setIsExpenseModalOpen(true)}
                className="w-full"
              >
                <ArrowDownCircle className="h-4 w-4 text-[#E11D62]" />
                <span>Registrar Gasto / Salida</span>
              </Button>

              <Button
                type="button"
                variant="secondary"
                size="lg"
                onClick={() => setIsCloseShiftModalOpen(true)}
                className="w-full"
              >
                <Lock className="h-4 w-4 text-[#FF6B8B]" />
                <span>Realizar Corte y Cerrar Caja</span>
              </Button>
            </div>
          </section>

          {/* Inversión a reponer y reparto en 3 partes del turno actual */}
          <ProfitSplitCard
            title="Inversión y reparto de ganancias del turno"
            subtitle="Control en vivo para apartar lo invertido y repartir la utilidad entre las 3 partes."
            summary={shiftProfitSplit}
            unlinkedQuickItemsCount={liveShiftTotals.unlinkedQuickItemsCount}
          />

          {/* Gastos del turno y recientes */}
          <section className="rounded-2xl border border-[#E4E4E7] bg-white p-4 shadow-xs sm:p-6">
            <div className="mb-3 flex items-center justify-between gap-2">
              <div>
                <h3 className="text-base font-extrabold text-[#18181B]">
                  Salidas de Dinero y Gastos
                </h3>
                <p className="text-xs text-[#52525B]">
                  {currentShiftMovements.length} registrada(s) en este turno
                </p>
              </div>
              <Button
                size="sm"
                variant="outline"
                onClick={() => setIsExpenseModalOpen(true)}
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Nuevo gasto</span>
              </Button>
            </div>

            {movements.length === 0 ? (
              <p className="rounded-xl border border-dashed border-[#E4E4E7] py-6 text-center text-xs text-[#52525B]">
                No hay salidas de dinero registradas todavía.
              </p>
            ) : (
              <div className="space-y-2">
                {movements.slice(0, 8).map((m) => (
                  <div
                    key={m.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#F8F9FA] px-3.5 py-2.5 text-xs"
                  >
                    <div>
                      <p className="font-bold text-[#18181B]">{m.concept}</p>
                      <p className="text-[11px] text-[#52525B]">
                        {CASH_MOVEMENT_CATEGORY_LABELS[m.category]} ·{" "}
                        <span className="capitalize">{m.payment_method}</span> ·{" "}
                        {m.staff_name}
                      </p>
                    </div>
                    <span className="tabular-nums text-sm font-extrabold text-red-600">
                      -{financialCalculatorService.formatMXN(Number(m.amount))}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Historial de Cortes de Caja */}
          <section className="rounded-2xl border border-[#E4E4E7] bg-white p-4 shadow-xs sm:p-6">
            <div className="mb-3 flex items-center gap-2">
              <Wallet className="h-4 w-4 text-[#E11D62]" />
              <h3 className="text-base font-extrabold text-[#18181B]">
                Historial de Cortes de Caja
              </h3>
            </div>

            {closedShifts.length === 0 ? (
              <p className="py-6 text-center text-xs text-[#52525B]">
                Aún no se han cerrado cortes de caja.
              </p>
            ) : (
              <div className="space-y-2.5">
                {(showAllClosedShifts
                  ? closedShifts
                  : closedShifts.slice(0, 10)
                ).map((shift) => {
                  const diff = Number(shift.difference_amount ?? 0);
                  const editCount = getShiftEditCount(shift.id);
                  const isLocked = editCount >= MAX_CASH_SHIFT_EDITS;
                  return (
                    <div
                      key={shift.id}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#E4E4E7] p-3.5 text-xs"
                    >
                      <div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <p className="font-bold text-[#18181B]">
                            Corte de {shift.staff_name}
                          </p>
                          {editCount > 0 && (
                            <Badge variant={isLocked ? "danger" : "warning"}>
                              {isLocked
                                ? `Bloqueado (${editCount}/${MAX_CASH_SHIFT_EDITS})`
                                : `Editado ${editCount}/${MAX_CASH_SHIFT_EDITS}`}
                            </Badge>
                          )}
                        </div>
                        <p className="text-[11px] text-[#52525B]">
                          Cerrado:{" "}
                          {shift.closed_at
                            ? new Date(shift.closed_at).toLocaleString("es-MX")
                            : "—"}
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2.5">
                        <div className="text-right">
                          <p className="tabular-nums text-[#52525B]">
                            Esperado:{" "}
                            <strong className="text-[#18181B]">
                              {financialCalculatorService.formatMXN(
                                Number(shift.expected_cash)
                              )}
                            </strong>
                          </p>
                          <p className="tabular-nums text-[#52525B]">
                            Contado:{" "}
                            <strong className="text-[#18181B]">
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
                            onClick={() => setEditingShift(shift)}
                            title={
                              isLocked
                                ? "Ver auditoría (corte bloqueado)"
                                : "Modificar corte con autorización de Administrador"
                            }
                            className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-[11px] font-bold transition-colors active:scale-95 ${
                              isLocked
                                ? "border-zinc-200 bg-zinc-100 text-zinc-600 hover:border-zinc-400"
                                : "border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100"
                            }`}
                          >
                            {isLocked ? (
                              <ShieldCheck className="h-3.5 w-3.5" />
                            ) : (
                              <Pencil className="h-3.5 w-3.5" />
                            )}
                            <span>{isLocked ? "Auditoría" : "Modificar"}</span>
                          </button>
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
                })}
                {closedShifts.length > 10 && (
                  <button
                    type="button"
                    onClick={() => setShowAllClosedShifts((prev) => !prev)}
                    className="w-full rounded-xl border border-dashed border-[#E4E4E7] py-2 text-xs font-bold text-[#52525B] transition-colors hover:border-[#E11D62] hover:text-[#E11D62]"
                  >
                    {showAllClosedShifts
                      ? "Mostrar menos cortes"
                      : `Ver todos los cortes (${closedShifts.length})`}
                  </button>
                )}
              </div>
            )}
          </section>
        </div>
      )}

      {isExitPosModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="exit-pos-modal-title"
          className="fixed inset-0 z-50 flex items-end justify-center bg-[#18181B]/55 px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-[max(1rem,env(safe-area-inset-top))] backdrop-blur-xs sm:items-center"
        >
          <div className="w-full max-w-md overflow-hidden rounded-3xl border border-[#E4E4E7] bg-white shadow-2xl">
            <div className="p-6">
              <div className="flex items-start justify-between gap-3">
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#FFF0F4] text-[#E11D62]">
                  <Lock className="h-6 w-6" />
                </div>
                <button
                  type="button"
                  onClick={() => setIsExitPosModalOpen(false)}
                  aria-label="Cerrar ventana"
                  className="rounded-xl p-2 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <h2
                id="exit-pos-modal-title"
                className="mt-4 text-lg font-extrabold text-[#18181B]"
              >
                ¿Deseas cerrar tu caja antes de salir?
              </h2>
              <p className="mt-1.5 text-sm leading-relaxed text-[#52525B]">
                Puedes dejar el Punto de Venta abierto para seguir cobrando al
                regresar, o realizar tu corte de caja ahora mismo.
              </p>

              <div className="mt-4 flex items-center justify-between rounded-2xl bg-[#F8F9FA] px-4 py-3 text-sm">
                <span className="font-semibold text-[#52525B]">
                  Efectivo en caja
                </span>
                <span className="tabular-nums text-base font-extrabold text-[#18181B]">
                  {financialCalculatorService.formatMXN(
                    liveShiftTotals.expectedCash
                  )}
                </span>
              </div>

              <div className="mt-5 space-y-2.5">
                <Button
                  type="button"
                  size="lg"
                  className="w-full"
                  onClick={() => {
                    setIsExitPosModalOpen(false);
                    if (window.innerWidth < 1024) {
                      window.dispatchEvent(
                        new CustomEvent("ambar:open-admin-menu")
                      );
                    } else {
                      router.push("/admin");
                    }
                  }}
                >
                  <ArrowLeft className="h-4 w-4" />
                  <span>Salir y dejar caja abierta</span>
                </Button>

                <Button
                  type="button"
                  size="lg"
                  variant="secondary"
                  className="w-full"
                  onClick={() => {
                    setIsExitPosModalOpen(false);
                    setIsCloseShiftModalOpen(true);
                  }}
                >
                  <Lock className="h-4 w-4 text-[#FF6B8B]" />
                  <span>Hacer corte y cerrar caja</span>
                </Button>

                <button
                  type="button"
                  onClick={() => setIsExitPosModalOpen(false)}
                  className="w-full rounded-xl py-2.5 text-sm font-bold text-[#52525B] transition-colors hover:bg-[#F8F9FA] hover:text-[#18181B]"
                >
                  Seguir vendiendo
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {isPosScannerOpen && (
        <BarcodeScannerModal
          title="Escanear para vender"
          subtitle="Apunta al código de barras para agregar la prenda al instante."
          onDetected={handlePosBarcodeScanned}
          onClose={() => setIsPosScannerOpen(false)}
        />
      )}

      {isPointHealthOpen && (
        <PointHealthModal onClose={() => setIsPointHealthOpen(false)} />
      )}

      {ticketOrder && (
        <PosTicketModal
          order={ticketOrder}
          onClose={() => setTicketOrder(null)}
        />
      )}
    </div>
  );
}
