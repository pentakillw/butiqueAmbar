import { jsPDF } from "jspdf";
import autoTable, { type RowInput } from "jspdf-autotable";
import {
  computeProfitSplit,
  type ProfitSplitSummary,
} from "@/components/admin/profit-split-card";
import type { PaymentMethod } from "@/domain/types/order.types";
import type {
  Branch,
  CashMovement,
  CashShift,
  PosSaleWithDetails,
} from "@/domain/types/pos.types";
import { CASH_MOVEMENT_CATEGORY_LABELS } from "@/services/finance-statement.service";
import { financialCalculatorService } from "@/services/financial-calculator.service";

type JsPdfWithAutoTable = jsPDF & {
  lastAutoTable?: { finalY: number };
};

export interface DenominationEntry {
  readonly value: number;
  readonly quantity: number;
  readonly subtotal: number;
}

export interface ShiftOperationRow {
  readonly time: string;
  readonly folio: string;
  readonly typeLabel: string;
  readonly detail: string;
  readonly paymentMethod: PaymentMethod;
  readonly amount: number;
}

export interface CashCloseReportData {
  readonly shift: CashShift;
  readonly isPartial: boolean;
  readonly folio: string;
  readonly storeName: string;
  readonly branch: Branch | null;
  readonly openingCash: number;
  readonly cashSales: number;
  readonly cardSales: number;
  readonly transferSales: number;
  readonly totalRevenue: number;
  readonly cashExpenses: number;
  readonly operatingExpenses: number;
  readonly expectedCash: number;
  readonly countedCash: number | null;
  readonly differenceAmount: number | null;
  readonly cashOpsCount: number;
  readonly cardOpsCount: number;
  readonly transferOpsCount: number;
  readonly totalOpsCount: number;
  readonly contadoCount: number;
  readonly layawayPaymentCount: number;
  readonly unlinkedQuickItemsCount: number;
  readonly profitSplit: ProfitSplitSummary;
  readonly shiftMovements: readonly CashMovement[];
  readonly operations: readonly ShiftOperationRow[];
  readonly denominations?: readonly DenominationEntry[];
}

const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  efectivo: "Efectivo",
  tarjeta: "Tarjeta",
  transferencia: "Transferencia",
};

const SHORT_CATEGORY_LABELS: Record<CashMovement["category"], string> = {
  pago_servicios: "Servicios",
  renta: "Renta",
  proveedores: "Proveedores",
  insumos: "Insumos",
  retiro_efectivo: "Retiro efectivo",
  otro: "Otros",
};

// Paleta de marca Boutique Ámbar (RGB)
const COLOR_CARBON: [number, number, number] = [24, 24, 27];
const COLOR_FUCHSIA: [number, number, number] = [225, 29, 98];
const COLOR_FUCHSIA_SOFT: [number, number, number] = [255, 240, 244];
const COLOR_FUCHSIA_BORDER: [number, number, number] = [254, 205, 216];
const COLOR_SURFACE: [number, number, number] = [248, 249, 250];
const COLOR_BORDER: [number, number, number] = [228, 228, 231];
const COLOR_MUTED: [number, number, number] = [82, 82, 91];
const COLOR_SUBTLE: [number, number, number] = [113, 113, 122];
const COLOR_WHITE: [number, number, number] = [255, 255, 255];

const COLOR_EMERALD_TEXT: [number, number, number] = [4, 120, 87];
const COLOR_EMERALD_BG: [number, number, number] = [236, 253, 245];
const COLOR_EMERALD_BORDER: [number, number, number] = [167, 243, 208];

const COLOR_AMBER_TEXT: [number, number, number] = [180, 83, 9];
const COLOR_AMBER_BG: [number, number, number] = [255, 251, 235];
const COLOR_AMBER_BORDER: [number, number, number] = [253, 230, 138];

const COLOR_RED_TEXT: [number, number, number] = [220, 38, 38];
const COLOR_RED_BG: [number, number, number] = [254, 242, 242];
const COLOR_RED_BORDER: [number, number, number] = [254, 202, 202];

function fmtMxn(value: number): string {
  return financialCalculatorService.formatMXN(Number(value) || 0);
}

function fmtDateTime(iso: string | null): string {
  if (!iso) return "En curso";
  return new Date(iso).toLocaleString("es-MX", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function fmtTime(iso: string): string {
  return new Date(iso).toLocaleTimeString("es-MX", {
    hour: "2-digit",
    minute: "2-digit",
  });
}

function fmtDuration(startIso: string, endIso: string | null): string {
  const start = new Date(startIso).getTime();
  const end = endIso ? new Date(endIso).getTime() : Date.now();
  const diffMin = Math.max(0, Math.round((end - start) / 60000));
  const hours = Math.floor(diffMin / 60);
  const mins = diffMin % 60;
  if (hours === 0) return `${mins} min`;
  return `${hours}h ${mins}m`;
}

function buildShiftFolio(shift: CashShift): string {
  const refDate = new Date(shift.closed_at ?? shift.opened_at);
  const y = refDate.getFullYear();
  const m = String(refDate.getMonth() + 1).padStart(2, "0");
  const d = String(refDate.getDate()).padStart(2, "0");
  const shortId = shift.id.replace(/[^a-zA-Z0-9]/g, "").slice(0, 4).toUpperCase();
  return `CC-${y}${m}${d}-${shortId || "0001"}`;
}

function buildFileName(data: CashCloseReportData): string {
  const refDate = new Date(data.shift.closed_at ?? Date.now());
  const y = refDate.getFullYear();
  const m = String(refDate.getMonth() + 1).padStart(2, "0");
  const d = String(refDate.getDate()).padStart(2, "0");
  const hh = String(refDate.getHours()).padStart(2, "0");
  const mm = String(refDate.getMinutes()).padStart(2, "0");
  const prefix = data.isPartial ? "Corte-Parcial" : "Corte-Caja";
  return `${prefix}-Boutique-Ambar-${y}-${m}-${d}-${hh}${mm}.pdf`;
}

/**
 * Construye los datos completos y exactos de cualquier corte de caja
 * (cerrado o abierto/parcial) a partir del turno, ventas y movimientos.
 */
export function buildCashCloseReportData(params: {
  readonly shift: CashShift;
  readonly sales: readonly PosSaleWithDetails[];
  readonly movements: readonly CashMovement[];
  readonly branch?: Branch | null;
  readonly denominations?: readonly DenominationEntry[];
}): CashCloseReportData {
  const { shift, sales, movements, branch = null, denominations } = params;
  const isPartial = shift.status !== "cerrado";

  let calcCashSales = 0;
  let calcTransferSales = 0;
  let calcCardSales = 0;
  let cashOpsCount = 0;
  let cardOpsCount = 0;
  let transferOpsCount = 0;
  let contadoCount = 0;
  let layawayPaymentCount = 0;
  let totalCostToReinvest = 0;
  let unlinkedQuickItemsCount = 0;

  const operations: { sortKey: number; row: ShiftOperationRow }[] = [];

  for (const sale of sales) {
    if (sale.status === "Cancelada") continue;

    if (sale.sale_type === "contado" && sale.shift_id === shift.id) {
      const amt = Number(sale.amount_paid);
      contadoCount += 1;
      totalCostToReinvest += Number(sale.total_cost);
      unlinkedQuickItemsCount += sale.pos_sale_items.filter(
        (i) => i.product_id === null
      ).length;

      if (sale.payment_method === "efectivo") {
        calcCashSales += amt;
        cashOpsCount += 1;
      } else if (sale.payment_method === "transferencia") {
        calcTransferSales += amt;
        transferOpsCount += 1;
      } else if (sale.payment_method === "tarjeta") {
        calcCardSales += amt;
        cardOpsCount += 1;
      }

      const itemsSummary = sale.pos_sale_items
        .map((i) => `${i.quantity}x ${i.product_name}`)
        .join(", ");
      const detail =
        sale.customer_name && sale.customer_name !== "Cliente mostrador"
          ? `${sale.customer_name} - ${itemsSummary}`
          : itemsSummary || "Venta en mostrador";

      operations.push({
        sortKey: new Date(sale.created_at).getTime(),
        row: {
          time: fmtTime(sale.created_at),
          folio: sale.folio || sale.id.slice(0, 8).toUpperCase(),
          typeLabel: "Contado",
          detail: detail.length > 62 ? `${detail.slice(0, 59)}...` : detail,
          paymentMethod: sale.payment_method,
          amount: amt,
        },
      });
    }

    if (sale.sale_type === "apartado") {
      let hadShiftPayment = false;
      const saleTotal = Number(sale.total_amount) || 0;
      const saleCost = Number(sale.total_cost) || 0;

      for (const payment of sale.layaway_payments) {
        if (payment.shift_id !== shift.id) continue;
        hadShiftPayment = true;
        layawayPaymentCount += 1;
        const paymentAmt = Number(payment.amount);

        if (saleTotal > 0) {
          totalCostToReinvest += saleCost * (paymentAmt / saleTotal);
        }

        if (payment.payment_method === "efectivo") {
          calcCashSales += paymentAmt;
          cashOpsCount += 1;
        } else if (payment.payment_method === "transferencia") {
          calcTransferSales += paymentAmt;
          transferOpsCount += 1;
        } else if (payment.payment_method === "tarjeta") {
          calcCardSales += paymentAmt;
          cardOpsCount += 1;
        }

        const detail = `${sale.customer_name || "Cliente"} (Abono)`;
        operations.push({
          sortKey: new Date(payment.created_at).getTime(),
          row: {
            time: fmtTime(payment.created_at),
            folio: sale.folio || sale.id.slice(0, 8).toUpperCase(),
            typeLabel: "Abono",
            detail: detail.length > 62 ? `${detail.slice(0, 59)}...` : detail,
            paymentMethod: payment.payment_method,
            amount: paymentAmt,
          },
        });
      }

      if (hadShiftPayment) {
        unlinkedQuickItemsCount += sale.pos_sale_items.filter(
          (i) => i.product_id === null
        ).length;
      }
    }
  }

  operations.sort((a, b) => a.sortKey - b.sortKey);

  const shiftMovements = movements
    .filter((m) => m.shift_id === shift.id && m.movement_type === "salida")
    .sort(
      (a, b) =>
        new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
    );

  const calcCashExpenses = shiftMovements
    .filter((m) => m.payment_method === "efectivo")
    .reduce((acc, m) => acc + Number(m.amount), 0);

  const operatingExpenses = financialCalculatorService.roundCurrency(
    shiftMovements
      .filter((m) => m.category !== "retiro_efectivo")
      .reduce((acc, m) => acc + Number(m.amount), 0)
  );

  // Para cortes cerrados respetamos las cifras auditadas guardadas en el registro del turno
  const openingCash = financialCalculatorService.roundCurrency(
    Number(shift.opening_cash)
  );
  const cashSales = financialCalculatorService.roundCurrency(
    isPartial ? calcCashSales : Number(shift.total_cash_sales)
  );
  const transferSales = financialCalculatorService.roundCurrency(
    isPartial ? calcTransferSales : Number(shift.total_transfer_sales)
  );
  const cardSales = financialCalculatorService.roundCurrency(
    isPartial ? calcCardSales : Number(shift.total_card_sales)
  );
  const cashExpenses = financialCalculatorService.roundCurrency(
    isPartial ? calcCashExpenses : Number(shift.total_cash_expenses)
  );
  const expectedCash = financialCalculatorService.roundCurrency(
    isPartial
      ? openingCash + cashSales - cashExpenses
      : Number(shift.expected_cash)
  );
  const countedCash =
    !isPartial && shift.counted_cash !== null
      ? financialCalculatorService.roundCurrency(Number(shift.counted_cash))
      : null;
  const differenceAmount =
    !isPartial && shift.difference_amount !== null
      ? financialCalculatorService.roundCurrency(
          Number(shift.difference_amount)
        )
      : null;

  const totalRevenue = financialCalculatorService.roundCurrency(
    cashSales + cardSales + transferSales
  );

  const profitSplit = computeProfitSplit({
    revenue: totalRevenue,
    costToReinvest: financialCalculatorService.roundCurrency(totalCostToReinvest),
    expenses: operatingExpenses,
  });

  return {
    shift,
    isPartial,
    folio: buildShiftFolio(shift),
    storeName: process.env.NEXT_PUBLIC_STORE_NAME || "Boutique Ámbar",
    branch,
    openingCash,
    cashSales,
    cardSales,
    transferSales,
    totalRevenue,
    cashExpenses,
    operatingExpenses,
    expectedCash,
    countedCash,
    differenceAmount,
    cashOpsCount,
    cardOpsCount,
    transferOpsCount,
    totalOpsCount: contadoCount + layawayPaymentCount,
    contadoCount,
    layawayPaymentCount,
    unlinkedQuickItemsCount,
    profitSplit,
    shiftMovements,
    operations: operations.map((o) => o.row),
    denominations,
  };
}

/**
 * Crea el documento jsPDF profesional y estilizado de Boutique Ámbar.
 */
export function createCashClosePdfDocument(data: CashCloseReportData): jsPDF {
  const doc = new jsPDF({
    orientation: "portrait",
    unit: "mm",
    format: "letter",
  }) as JsPdfWithAutoTable;

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = 14;
  const contentWidth = pageWidth - marginX * 2;
  const bottomLimit = pageHeight - 20;

  let y = 0;

  const ensureSpace = (neededMm: number) => {
    if (y + neededMm > bottomLimit) {
      doc.addPage();
      y = 20;
    }
  };

  const drawSectionHeader = (title: string, subtitle?: string) => {
    ensureSpace(16);
    // Pastilla vertical fucsia
    doc.setFillColor(...COLOR_FUCHSIA);
    doc.roundedRect(marginX, y, 2.2, 5.2, 0.8, 0.8, "F");

    doc.setFont("helvetica", "bold");
    doc.setFontSize(10.5);
    doc.setTextColor(...COLOR_CARBON);
    doc.text(title.toUpperCase(), marginX + 4.8, y + 4.1);

    if (subtitle) {
      doc.setFont("helvetica", "normal");
      doc.setFontSize(8);
      doc.setTextColor(...COLOR_SUBTLE);
      doc.text(subtitle, pageWidth - marginX, y + 4.1, { align: "right" });
    }

    y += 7.5;
  };

  // =========================================================================
  // 1. ENCABEZADO CORPORATIVO (BOUTIQUE ÁMBAR)
  // =========================================================================
  doc.setFillColor(...COLOR_CARBON);
  doc.rect(0, 0, pageWidth, 30, "F");

  // Franja inferior fucsia
  doc.setFillColor(...COLOR_FUCHSIA);
  doc.rect(0, 30, pageWidth, 2, "F");

  // Monograma geométrico
  doc.setFillColor(...COLOR_FUCHSIA);
  doc.roundedRect(marginX, 7.5, 14, 14, 3, 3, "F");
  doc.setFont("helvetica", "bold");
  doc.setFontSize(12);
  doc.setTextColor(...COLOR_WHITE);
  doc.text("BÁ", marginX + 7, 16.2, { align: "center" });

  // Nombre de la boutique y sucursal
  doc.setFont("helvetica", "bold");
  doc.setFontSize(15.5);
  doc.setTextColor(...COLOR_WHITE);
  doc.text(data.storeName.toUpperCase(), marginX + 18, 13.5);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.2);
  doc.setTextColor(212, 212, 216);
  const branchLine = data.branch
    ? [data.branch.name, data.branch.address, data.branch.phone]
        .filter(Boolean)
        .join("  •  ")
    : "Punto de Venta y Control Administrativo";
  doc.text(
    branchLine.length > 68 ? `${branchLine.slice(0, 65)}...` : branchLine,
    marginX + 18,
    19.2
  );

  // Lado derecho: Título del documento, Folio y Estatus
  doc.setFont("helvetica", "bold");
  doc.setFontSize(12.5);
  doc.setTextColor(...COLOR_WHITE);
  doc.text(
    data.isPartial ? "CORTE PARCIAL DE CAJA" : "CORTE DE CAJA",
    pageWidth - marginX,
    12.5,
    { align: "right" }
  );

  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  doc.setTextColor(255, 182, 200);
  doc.text(`Folio: ${data.folio}`, pageWidth - marginX, 17.5, {
    align: "right",
  });

  // Pill de estado
  let statusLabel = "TURNO ABIERTO";
  let statusBg: [number, number, number] = COLOR_FUCHSIA;
  let statusTxt: [number, number, number] = COLOR_WHITE;

  if (!data.isPartial) {
    const diff = data.differenceAmount ?? 0;
    if (diff === 0) {
      statusLabel = "CUADRADO";
      statusBg = [16, 185, 129];
      statusTxt = COLOR_WHITE;
    } else if (diff > 0) {
      statusLabel = "SOBRANTE";
      statusBg = [245, 158, 11];
      statusTxt = COLOR_CARBON;
    } else {
      statusLabel = "FALTANTE";
      statusBg = [239, 68, 68];
      statusTxt = COLOR_WHITE;
    }
  }

  const pillWidth = 30;
  doc.setFillColor(...statusBg);
  doc.roundedRect(
    pageWidth - marginX - pillWidth,
    20.2,
    pillWidth,
    6,
    2,
    2,
    "F"
  );
  doc.setFont("helvetica", "bold");
  doc.setFontSize(7.5);
  doc.setTextColor(...statusTxt);
  doc.text(statusLabel, pageWidth - marginX - pillWidth / 2, 24.2, {
    align: "center",
  });

  y = 37;

  // =========================================================================
  // 2. DATOS DEL TURNO (METADATOS EN TARJETA LIMPIA)
  // =========================================================================
  doc.setFillColor(...COLOR_SURFACE);
  doc.setDrawColor(...COLOR_BORDER);
  doc.setLineWidth(0.3);
  doc.roundedRect(marginX, y, contentWidth, 16, 2.5, 2.5, "FD");

  const metaColW = contentWidth / 4;
  const metaItems = [
    { label: "RESPONSABLE", value: data.shift.staff_name || "Sin asignar" },
    { label: "APERTURA", value: fmtDateTime(data.shift.opened_at) },
    {
      label: "CIERRE",
      value: data.isPartial ? "Turno abierto" : fmtDateTime(data.shift.closed_at),
    },
    {
      label: "DURACIÓN / OPS.",
      value: `${fmtDuration(data.shift.opened_at, data.shift.closed_at)}  •  ${data.totalOpsCount} ops.`,
    },
  ];

  metaItems.forEach((item, idx) => {
    const colX = marginX + idx * metaColW + 3.5;
    if (idx > 0) {
      doc.setDrawColor(...COLOR_BORDER);
      doc.line(marginX + idx * metaColW, y + 3, marginX + idx * metaColW, y + 13);
    }
    doc.setFont("helvetica", "bold");
    doc.setFontSize(6.8);
    doc.setTextColor(...COLOR_SUBTLE);
    doc.text(item.label, colX, y + 5.8);

    doc.setFont("helvetica", "bold");
    doc.setFontSize(8.5);
    doc.setTextColor(...COLOR_CARBON);
    const val =
      item.value.length > 24 ? `${item.value.slice(0, 22)}...` : item.value;
    doc.text(val, colX, y + 11.8);
  });

  y += 21;

  // =========================================================================
  // 3. TARJETAS KPI EJECUTIVAS (4 COLUMNAS)
  // =========================================================================
  const kpiGap = 3;
  const kpiWidth = (contentWidth - kpiGap * 3) / 4;
  const kpiHeight = 20;

  const diffVal = data.differenceAmount ?? 0;
  const resultColors = data.isPartial
    ? { bg: COLOR_SURFACE, border: COLOR_BORDER, text: COLOR_MUTED }
    : diffVal === 0
      ? {
          bg: COLOR_EMERALD_BG,
          border: COLOR_EMERALD_BORDER,
          text: COLOR_EMERALD_TEXT,
        }
      : diffVal > 0
        ? {
            bg: COLOR_AMBER_BG,
            border: COLOR_AMBER_BORDER,
            text: COLOR_AMBER_TEXT,
          }
        : { bg: COLOR_RED_BG, border: COLOR_RED_BORDER, text: COLOR_RED_TEXT };

  const kpis = [
    {
      label: "TOTAL COBRADO",
      value: fmtMxn(data.totalRevenue),
      sub: `${data.contadoCount} contado · ${data.layawayPaymentCount} abonos`,
      bg: COLOR_SURFACE,
      border: COLOR_BORDER,
      valColor: COLOR_CARBON,
      labelColor: COLOR_MUTED,
    },
    {
      label: "EFECTIVO ESPERADO",
      value: fmtMxn(data.expectedCash),
      sub: "Fondo + Efectivo - Salidas",
      bg: COLOR_FUCHSIA_SOFT,
      border: COLOR_FUCHSIA_BORDER,
      valColor: COLOR_CARBON,
      labelColor: COLOR_FUCHSIA,
    },
    {
      label: "EFECTIVO CONTADO",
      value:
        data.countedCash !== null ? fmtMxn(data.countedCash) : "Pendiente",
      sub: "Conteo físico en caja",
      bg: COLOR_SURFACE,
      border: COLOR_BORDER,
      valColor: data.countedCash !== null ? COLOR_FUCHSIA : COLOR_SUBTLE,
      labelColor: COLOR_MUTED,
    },
    {
      label: "RESULTADO CUADRE",
      value: data.isPartial
        ? "En curso"
        : diffVal === 0
          ? "$0.00"
          : `${diffVal > 0 ? "+" : ""}${fmtMxn(diffVal)}`,
      sub: data.isPartial
        ? "Turno aún abierto"
        : diffVal === 0
          ? "Cuadre exacto"
          : diffVal > 0
            ? "Sobrante en caja"
            : "Faltante en caja",
      bg: resultColors.bg,
      border: resultColors.border,
      valColor: resultColors.text,
      labelColor: resultColors.text,
    },
  ];

  kpis.forEach((kpi, idx) => {
    const x = marginX + idx * (kpiWidth + kpiGap);
    doc.setFillColor(...kpi.bg);
    doc.setDrawColor(...kpi.border);
    doc.setLineWidth(0.35);
    doc.roundedRect(x, y, kpiWidth, kpiHeight, 2.5, 2.5, "FD");

    doc.setFont("helvetica", "bold");
    doc.setFontSize(6.8);
    doc.setTextColor(...kpi.labelColor);
    doc.text(kpi.label, x + 3.2, y + 5.5);

    doc.setFont("helvetica", "bold");
    doc.setFontSize(12);
    doc.setTextColor(...kpi.valColor);
    doc.text(kpi.value, x + 3.2, y + 12.6);

    doc.setFont("helvetica", "normal");
    doc.setFontSize(6.8);
    doc.setTextColor(...COLOR_SUBTLE);
    doc.text(kpi.sub, x + 3.2, y + 17.4);
  });

  y += kpiHeight + 7;

  // =========================================================================
  // 4. SECCIÓN 1: ARQUEO DE EFECTIVO EN CAJA
  // =========================================================================
  drawSectionHeader(
    "1. Arqueo de Efectivo en Caja",
    "Verificación paso a paso del dinero físico"
  );

  const cashFlowBody: RowInput[] = [
    [
      "Fondo inicial de caja",
      "Cambio / efectivo con el que se abrió el turno",
      fmtMxn(data.openingCash),
    ],
    [
      "(+) Ventas y abonos en efectivo",
      `${data.cashOpsCount} operación(es) cobradas en efectivo`,
      {
        content: `+${fmtMxn(data.cashSales)}`,
        styles: { textColor: COLOR_EMERALD_TEXT, fontStyle: "bold" },
      },
    ],
    [
      "(-) Salidas y gastos en efectivo",
      `${data.shiftMovements.filter((m) => m.payment_method === "efectivo").length} salida(s) tomadas de caja`,
      {
        content: `-${fmtMxn(data.cashExpenses)}`,
        styles: { textColor: COLOR_RED_TEXT, fontStyle: "bold" },
      },
    ],
    [
      {
        content: "(=) Efectivo esperado en caja",
        styles: {
          fontStyle: "bold",
          fillColor: COLOR_FUCHSIA_SOFT,
          textColor: COLOR_CARBON,
        },
      },
      {
        content: "Fondo inicial + Ventas efectivo - Salidas efectivo",
        styles: {
          fillColor: COLOR_FUCHSIA_SOFT,
          textColor: COLOR_MUTED,
        },
      },
      {
        content: fmtMxn(data.expectedCash),
        styles: {
          fontStyle: "bold",
          fillColor: COLOR_FUCHSIA_SOFT,
          textColor: COLOR_FUCHSIA,
          fontSize: 9.5,
        },
      },
    ],
  ];

  if (!data.isPartial && data.countedCash !== null) {
    cashFlowBody.push([
      {
        content: "Efectivo contado físicamente",
        styles: { fontStyle: "bold", textColor: COLOR_CARBON },
      },
      "Dinero físico verificado al momento del corte",
      {
        content: fmtMxn(data.countedCash),
        styles: { fontStyle: "bold", textColor: COLOR_CARBON, fontSize: 9.5 },
      },
    ]);

    const diffLabelText =
      diffVal === 0
        ? "Cuadre exacto ($0.00 de diferencia)"
        : diffVal > 0
          ? "Sobrante registrado en caja"
          : "Faltante registrado en caja";

    cashFlowBody.push([
      {
        content: "Diferencia del corte",
        styles: {
          fontStyle: "bold",
          fillColor: resultColors.bg,
          textColor: resultColors.text,
        },
      },
      {
        content: diffLabelText,
        styles: {
          fillColor: resultColors.bg,
          textColor: resultColors.text,
        },
      },
      {
        content:
          diffVal === 0
            ? "$0.00"
            : `${diffVal > 0 ? "+" : ""}${fmtMxn(diffVal)}`,
        styles: {
          fontStyle: "bold",
          fillColor: resultColors.bg,
          textColor: resultColors.text,
          fontSize: 9.5,
        },
      },
    ]);
  }

  autoTable(doc, {
    startY: y,
    margin: { left: marginX, right: marginX },
    head: [["Concepto", "Detalle", "Importe"]],
    body: cashFlowBody,
    theme: "grid",
    styles: {
      font: "helvetica",
      fontSize: 8.5,
      cellPadding: { top: 2.6, bottom: 2.6, left: 3.2, right: 3.2 },
      lineColor: COLOR_BORDER,
      lineWidth: 0.25,
      textColor: COLOR_CARBON,
    },
    headStyles: {
      fillColor: COLOR_CARBON,
      textColor: COLOR_WHITE,
      fontStyle: "bold",
      fontSize: 8,
    },
    columnStyles: {
      0: { cellWidth: 62 },
      1: { cellWidth: "auto", textColor: COLOR_MUTED },
      2: { cellWidth: 36, halign: "right" },
    },
  });

  y = (doc.lastAutoTable?.finalY ?? y) + 6;

  // Desglose opcional de billetes y monedas (cuando se cerró con el contador)
  const usedDenoms = (data.denominations ?? []).filter((d) => d.quantity > 0);
  if (usedDenoms.length > 0) {
    ensureSpace(22);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(8.2);
    doc.setTextColor(...COLOR_MUTED);
    doc.text("Desglose de conteo físico (billetes y monedas):", marginX, y);
    y += 2.5;

    autoTable(doc, {
      startY: y,
      margin: { left: marginX, right: marginX },
      head: [["Denominación", "Cantidad", "Subtotal"]],
      body: usedDenoms.map((d) => [
        fmtMxn(d.value),
        String(d.quantity),
        fmtMxn(d.subtotal),
      ]),
      theme: "striped",
      styles: {
        font: "helvetica",
        fontSize: 8,
        cellPadding: { top: 1.8, bottom: 1.8, left: 3, right: 3 },
        lineColor: COLOR_BORDER,
        lineWidth: 0.2,
      },
      headStyles: {
        fillColor: COLOR_SURFACE,
        textColor: COLOR_CARBON,
        fontStyle: "bold",
      },
      columnStyles: {
        0: { cellWidth: 50, fontStyle: "bold" },
        1: { cellWidth: 40, halign: "center" },
        2: { cellWidth: "auto", halign: "right", fontStyle: "bold" },
      },
    });
    y = (doc.lastAutoTable?.finalY ?? y) + 6;
  }

  // =========================================================================
  // 5. SECCIÓN 2: RESUMEN POR MÉTODO DE PAGO
  // =========================================================================
  drawSectionHeader(
    "2. Resumen por Método de Pago",
    `Total cobrado: ${fmtMxn(data.totalRevenue)}`
  );

  const pct = (part: number) =>
    data.totalRevenue > 0
      ? `${((part / data.totalRevenue) * 100).toFixed(1)}%`
      : "0.0%";

  autoTable(doc, {
    startY: y,
    margin: { left: marginX, right: marginX },
    head: [["Método de Pago", "Operaciones", "% del Total", "Importe"]],
    body: [
      ["Efectivo", String(data.cashOpsCount), pct(data.cashSales), fmtMxn(data.cashSales)],
      ["Tarjeta", String(data.cardOpsCount), pct(data.cardSales), fmtMxn(data.cardSales)],
      [
        "Transferencia bancaria",
        String(data.transferOpsCount),
        pct(data.transferSales),
        fmtMxn(data.transferSales),
      ],
      [
        {
          content: "TOTAL RECAUDADO EN EL TURNO",
          styles: {
            fontStyle: "bold",
            fillColor: COLOR_SURFACE,
            textColor: COLOR_CARBON,
          },
        },
        {
          content: String(data.totalOpsCount),
          styles: {
            fontStyle: "bold",
            fillColor: COLOR_SURFACE,
            halign: "center",
          },
        },
        {
          content: data.totalRevenue > 0 ? "100.0%" : "0.0%",
          styles: {
            fontStyle: "bold",
            fillColor: COLOR_SURFACE,
            halign: "right",
          },
        },
        {
          content: fmtMxn(data.totalRevenue),
          styles: {
            fontStyle: "bold",
            fillColor: COLOR_SURFACE,
            textColor: COLOR_FUCHSIA,
            halign: "right",
            fontSize: 9.5,
          },
        },
      ],
    ],
    theme: "grid",
    styles: {
      font: "helvetica",
      fontSize: 8.5,
      cellPadding: { top: 2.4, bottom: 2.4, left: 3.2, right: 3.2 },
      lineColor: COLOR_BORDER,
      lineWidth: 0.25,
      textColor: COLOR_CARBON,
    },
    headStyles: {
      fillColor: COLOR_CARBON,
      textColor: COLOR_WHITE,
      fontStyle: "bold",
      fontSize: 8,
    },
    columnStyles: {
      0: { cellWidth: "auto" },
      1: { cellWidth: 28, halign: "center" },
      2: { cellWidth: 28, halign: "right" },
      3: { cellWidth: 36, halign: "right", fontStyle: "bold" },
    },
  });

  y = (doc.lastAutoTable?.finalY ?? y) + 7;

  // =========================================================================
  // 6. SECCIÓN 3: INVERSIÓN Y REPARTO DE GANANCIAS (÷ 3)
  // =========================================================================
  ensureSpace(58);
  drawSectionHeader(
    "3. Inversión y Reparto de Ganancias (÷ 3)",
    "Costo para resurtir + utilidad dividida en 3 partes"
  );

  const ps = data.profitSplit;
  const revBase = ps.revenue > 0 ? ps.revenue : 1;
  const costPct =
    ps.revenue > 0 ? Math.round((ps.costToReinvest / revBase) * 1000) / 10 : 0;
  const expPct =
    ps.revenue > 0 ? Math.round((ps.expenses / revBase) * 1000) / 10 : 0;
  const profPct =
    ps.revenue > 0 ? Math.round((ps.netProfit / revBase) * 1000) / 10 : 0;

  // Fila superior: 3 cajas (Inversión / Gastos / Ganancia Neta)
  const splitGap = 3;
  const splitCardW = (contentWidth - splitGap * 2) / 3;
  const topCardH = 17.5;

  const topCards = [
    {
      title: `INVERSIÓN (COSTO) · ${costPct}%`,
      value: fmtMxn(ps.costToReinvest),
      note: "Se aparta para resurtir mercancía",
      bg: [39, 39, 42] as [number, number, number],
      border: [39, 39, 42] as [number, number, number],
      titleColor: [212, 212, 216] as [number, number, number],
      valColor: COLOR_WHITE,
      noteColor: [161, 161, 170] as [number, number, number],
    },
    {
      title: `GASTOS OPERATIVOS · ${expPct}%`,
      value: fmtMxn(ps.expenses),
      note: "Servicios, insumos y pagos del turno",
      bg: COLOR_RED_BG,
      border: COLOR_RED_BORDER,
      titleColor: COLOR_RED_TEXT,
      valColor: COLOR_RED_TEXT,
      noteColor: [153, 27, 27] as [number, number, number],
    },
    {
      title: `GANANCIA NETA (÷ 3) · ${profPct}%`,
      value: fmtMxn(ps.netProfit),
      note:
        ps.netProfit >= 0
          ? "Utilidad neta disponible a repartir"
          : "Gastos y costo superan lo cobrado",
      bg: ps.netProfit >= 0 ? COLOR_EMERALD_BG : COLOR_RED_BG,
      border: ps.netProfit >= 0 ? COLOR_EMERALD_BORDER : COLOR_RED_BORDER,
      titleColor: ps.netProfit >= 0 ? COLOR_EMERALD_TEXT : COLOR_RED_TEXT,
      valColor: ps.netProfit >= 0 ? COLOR_EMERALD_TEXT : COLOR_RED_TEXT,
      noteColor: COLOR_MUTED,
    },
  ];

  topCards.forEach((c, idx) => {
    const x = marginX + idx * (splitCardW + splitGap);
    doc.setFillColor(...c.bg);
    doc.setDrawColor(...c.border);
    doc.setLineWidth(0.3);
    doc.roundedRect(x, y, splitCardW, topCardH, 2.2, 2.2, "FD");

    doc.setFont("helvetica", "bold");
    doc.setFontSize(6.8);
    doc.setTextColor(...c.titleColor);
    doc.text(c.title, x + 3.2, y + 5);

    doc.setFont("helvetica", "bold");
    doc.setFontSize(11.5);
    doc.setTextColor(...c.valColor);
    doc.text(c.value, x + 3.2, y + 11.4);

    doc.setFont("helvetica", "normal");
    doc.setFontSize(6.7);
    doc.setTextColor(...c.noteColor);
    doc.text(c.note, x + 3.2, y + 15.4);
  });

  y += topCardH + 3;

  // Fila de 3 partes iguales
  const shareH = 14;
  const shares = [
    {
      label: "1. Socia 1 (1/3)",
      amount: fmtMxn(ps.sharePartner1),
      bg: COLOR_SURFACE,
      border: COLOR_BORDER,
      labelColor: COLOR_MUTED,
      valColor: COLOR_EMERALD_TEXT,
    },
    {
      label: "2. Socia 2 (1/3)",
      amount: fmtMxn(ps.sharePartner2),
      bg: COLOR_SURFACE,
      border: COLOR_BORDER,
      labelColor: COLOR_MUTED,
      valColor: COLOR_EMERALD_TEXT,
    },
    {
      label: "3. Fondo Empresa (1/3)",
      amount: fmtMxn(ps.shareCompanyFund),
      bg: COLOR_FUCHSIA_SOFT,
      border: COLOR_FUCHSIA_BORDER,
      labelColor: COLOR_FUCHSIA,
      valColor: COLOR_CARBON,
    },
  ];

  shares.forEach((s, idx) => {
    const x = marginX + idx * (splitCardW + splitGap);
    doc.setFillColor(...s.bg);
    doc.setDrawColor(...s.border);
    doc.setLineWidth(0.3);
    doc.roundedRect(x, y, splitCardW, shareH, 2.2, 2.2, "FD");

    doc.setFont("helvetica", "bold");
    doc.setFontSize(7.5);
    doc.setTextColor(...s.labelColor);
    doc.text(s.label, x + 3.2, y + 5.2);

    doc.setFont("helvetica", "bold");
    doc.setFontSize(11);
    doc.setTextColor(...s.valColor);
    doc.text(s.amount, x + 3.2, y + 11.3);
  });

  y += shareH + 3;

  // Barra resumen de total a guardar en boutique + comprobación exacta
  doc.setFillColor(244, 244, 245);
  doc.setDrawColor(...COLOR_BORDER);
  doc.roundedRect(marginX, y, contentWidth, 12.5, 2, 2, "FD");

  doc.setFont("helvetica", "bold");
  doc.setFontSize(8.5);
  doc.setTextColor(...COLOR_CARBON);
  doc.text(
    "Total a guardar en boutique (Inversión + Fondo Empresa):",
    marginX + 3.5,
    y + 5.5
  );
  doc.setFontSize(10);
  doc.setTextColor(...COLOR_FUCHSIA);
  doc.text(fmtMxn(ps.totalToReinvest), pageWidth - marginX - 3.5, y + 5.5, {
    align: "right",
  });

  doc.setFont("helvetica", "normal");
  doc.setFontSize(7.2);
  doc.setTextColor(...COLOR_SUBTLE);
  doc.text(
    `Comprobación contable: ${fmtMxn(ps.costToReinvest)} (Inversión) + ${fmtMxn(ps.expenses)} (Gastos) + ${fmtMxn(ps.netProfit)} (Ganancia) = ${fmtMxn(ps.revenue)}`,
    marginX + 3.5,
    y + 10.2
  );

  y += 15;

  if (data.unlinkedQuickItemsCount > 0) {
    doc.setFont("helvetica", "italic");
    doc.setFontSize(7.5);
    doc.setTextColor(...COLOR_AMBER_TEXT);
    doc.text(
      `* Nota: Hay ${data.unlinkedQuickItemsCount} cobro(s) rápido(s) sin artículo asociado; el costo de inversión se actualizará al vincularlos.`,
      marginX,
      y + 1
    );
    y += 5;
  }

  y += 3;

  // =========================================================================
  // 7. SECCIÓN 4: SALIDAS DE DINERO Y GASTOS DEL TURNO
  // =========================================================================
  drawSectionHeader(
    "4. Salidas de Dinero y Gastos del Turno",
    `${data.shiftMovements.length} registro(s)`
  );

  if (data.shiftMovements.length === 0) {
    ensureSpace(12);
    doc.setFillColor(...COLOR_SURFACE);
    doc.setDrawColor(...COLOR_BORDER);
    doc.roundedRect(marginX, y, contentWidth, 9.5, 2, 2, "FD");
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8.2);
    doc.setTextColor(...COLOR_SUBTLE);
    doc.text(
      "Sin salidas de dinero ni gastos registrados en este turno.",
      pageWidth / 2,
      y + 6,
      { align: "center" }
    );
    y += 14;
  } else {
    const totalMovements = data.shiftMovements.reduce(
      (sum, m) => sum + Number(m.amount),
      0
    );

    const movementRows: RowInput[] = [
      ...data.shiftMovements.map((m): RowInput => [
        fmtTime(m.created_at),
        SHORT_CATEGORY_LABELS[m.category] ??
          CASH_MOVEMENT_CATEGORY_LABELS[m.category],
        m.notes ? `${m.concept} (${m.notes})` : m.concept,
        PAYMENT_METHOD_LABELS[m.payment_method] ?? m.payment_method,
        m.authorized_by || m.staff_name || "—",
        {
          content: `-${fmtMxn(Number(m.amount))}`,
          styles: { textColor: COLOR_RED_TEXT, fontStyle: "bold" },
        },
      ]),
      [
        {
          content: "TOTAL DE SALIDAS DEL TURNO",
          colSpan: 5,
          styles: {
            fontStyle: "bold",
            fillColor: COLOR_SURFACE,
            halign: "right",
          },
        },
        {
          content: `-${fmtMxn(totalMovements)}`,
          styles: {
            fontStyle: "bold",
            fillColor: COLOR_SURFACE,
            textColor: COLOR_RED_TEXT,
            halign: "right",
          },
        },
      ],
    ];

    autoTable(doc, {
      startY: y,
      margin: { left: marginX, right: marginX },
      head: [["Hora", "Categoría", "Concepto", "Método", "Autorizó", "Importe"]],
      body: movementRows,
      theme: "grid",
      styles: {
        font: "helvetica",
        fontSize: 8,
        cellPadding: { top: 2.2, bottom: 2.2, left: 2.5, right: 2.5 },
        lineColor: COLOR_BORDER,
        lineWidth: 0.2,
        textColor: COLOR_CARBON,
      },
      headStyles: {
        fillColor: COLOR_CARBON,
        textColor: COLOR_WHITE,
        fontStyle: "bold",
        fontSize: 7.8,
      },
      columnStyles: {
        0: { cellWidth: 16 },
        1: { cellWidth: 26 },
        2: { cellWidth: "auto" },
        3: { cellWidth: 24 },
        4: { cellWidth: 26 },
        5: { cellWidth: 26, halign: "right" },
      },
    });
    y = (doc.lastAutoTable?.finalY ?? y) + 7;
  }

  // =========================================================================
  // 8. SECCIÓN 5: DETALLE DE OPERACIONES DEL TURNO (VENTAS Y ABONOS)
  // =========================================================================
  drawSectionHeader(
    "5. Detalle de Operaciones del Turno",
    `${data.operations.length} operación(es)`
  );

  if (data.operations.length === 0) {
    ensureSpace(12);
    doc.setFillColor(...COLOR_SURFACE);
    doc.setDrawColor(...COLOR_BORDER);
    doc.roundedRect(marginX, y, contentWidth, 9.5, 2, 2, "FD");
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8.2);
    doc.setTextColor(...COLOR_SUBTLE);
    doc.text(
      "No se registraron ventas ni abonos durante este turno.",
      pageWidth / 2,
      y + 6,
      { align: "center" }
    );
    y += 14;
  } else {
    autoTable(doc, {
      startY: y,
      margin: { left: marginX, right: marginX },
      head: [["Hora", "Folio", "Tipo", "Cliente / Artículos", "Método", "Importe"]],
      body: data.operations.map((op) => [
        op.time,
        op.folio,
        op.typeLabel,
        op.detail,
        PAYMENT_METHOD_LABELS[op.paymentMethod] ?? op.paymentMethod,
        fmtMxn(op.amount),
      ]),
      theme: "striped",
      styles: {
        font: "helvetica",
        fontSize: 7.8,
        cellPadding: { top: 2, bottom: 2, left: 2.4, right: 2.4 },
        lineColor: COLOR_BORDER,
        lineWidth: 0.2,
        textColor: COLOR_CARBON,
      },
      headStyles: {
        fillColor: COLOR_CARBON,
        textColor: COLOR_WHITE,
        fontStyle: "bold",
        fontSize: 7.8,
      },
      alternateRowStyles: {
        fillColor: [250, 250, 251],
      },
      columnStyles: {
        0: { cellWidth: 16 },
        1: { cellWidth: 24, fontStyle: "bold" },
        2: { cellWidth: 18 },
        3: { cellWidth: "auto" },
        4: { cellWidth: 24 },
        5: { cellWidth: 26, halign: "right", fontStyle: "bold" },
      },
    });
    y = (doc.lastAutoTable?.finalY ?? y) + 7;
  }

  // =========================================================================
  // 9. SECCIÓN 6: OBSERVACIONES Y FIRMAS DE CONFORMIDAD
  // =========================================================================
  const cleanNotes = (data.shift.notes ?? "").trim();
  if (cleanNotes) {
    const noteLines = doc.splitTextToSize(cleanNotes, contentWidth - 8);
    const notesBoxH = Math.max(14, noteLines.length * 4.2 + 8.5);
    ensureSpace(notesBoxH + 28);

    doc.setFillColor(...COLOR_SURFACE);
    doc.setDrawColor(...COLOR_BORDER);
    doc.roundedRect(marginX, y, contentWidth, notesBoxH, 2.2, 2.2, "FD");

    doc.setFont("helvetica", "bold");
    doc.setFontSize(7.5);
    doc.setTextColor(...COLOR_MUTED);
    doc.text("OBSERVACIONES Y AUDITORÍA DEL CORTE", marginX + 4, y + 5.2);

    doc.setFont("helvetica", "normal");
    doc.setFontSize(8.3);
    doc.setTextColor(...COLOR_CARBON);
    doc.text(noteLines, marginX + 4, y + 10);

    y += notesBoxH + 8;
  } else {
    ensureSpace(26);
    y += 4;
  }

  // Bloque de firmas
  const sigLineW = (contentWidth - 18) / 2;
  const sigY = y + 12;

  doc.setDrawColor(161, 161, 170);
  doc.setLineWidth(0.35);
  doc.line(marginX, sigY, marginX + sigLineW, sigY);
  doc.line(pageWidth - marginX - sigLineW, sigY, pageWidth - marginX, sigY);

  doc.setFont("helvetica", "bold");
  doc.setFontSize(8.2);
  doc.setTextColor(...COLOR_CARBON);
  doc.text("Responsable de Caja", marginX + sigLineW / 2, sigY + 4.5, {
    align: "center",
  });
  doc.text(
    "Autorizó / Revisión Administrativa",
    pageWidth - marginX - sigLineW / 2,
    sigY + 4.5,
    { align: "center" }
  );

  doc.setFont("helvetica", "normal");
  doc.setFontSize(7.5);
  doc.setTextColor(...COLOR_SUBTLE);
  doc.text(
    data.shift.staff_name || "Nombre y firma",
    marginX + sigLineW / 2,
    sigY + 8.5,
    { align: "center" }
  );
  doc.text(
    "Nombre y firma",
    pageWidth - marginX - sigLineW / 2,
    sigY + 8.5,
    { align: "center" }
  );

  // =========================================================================
  // 10. ENCABEZADO DE CONTINUACIÓN Y PIE DE PÁGINA EN TODAS LAS PÁGINAS
  // =========================================================================
  const totalPages = doc.getNumberOfPages();
  const printedAt = new Date().toLocaleString("es-MX", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });

  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);

    if (p > 1) {
      doc.setFillColor(...COLOR_FUCHSIA);
      doc.rect(0, 0, pageWidth, 2, "F");
      doc.setFont("helvetica", "bold");
      doc.setFontSize(8);
      doc.setTextColor(...COLOR_MUTED);
      doc.text(
        `${data.storeName.toUpperCase()}  •  CORTE DE CAJA  (${data.folio})`,
        marginX,
        11
      );
      doc.setDrawColor(...COLOR_BORDER);
      doc.setLineWidth(0.25);
      doc.line(marginX, 13.5, pageWidth - marginX, 13.5);
    }

    // Pie de página
    const footerY = pageHeight - 10;
    doc.setDrawColor(...COLOR_BORDER);
    doc.setLineWidth(0.25);
    doc.line(marginX, footerY - 4, pageWidth - marginX, footerY - 4);

    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.2);
    doc.setTextColor(...COLOR_SUBTLE);
    doc.text(
      `${data.storeName} · Comprobante de corte de caja · Generado el ${printedAt}`,
      marginX,
      footerY
    );
    doc.text(`Página ${p} de ${totalPages}`, pageWidth - marginX, footerY, {
      align: "right",
    });
  }

  return doc;
}

/**
 * Descarga directamente el PDF profesional del corte de caja.
 */
export function downloadCashClosePdf(data: CashCloseReportData): void {
  const doc = createCashClosePdfDocument(data);
  doc.save(buildFileName(data));
}

/**
 * Abre el diálogo de impresión del PDF profesional del corte de caja.
 * Usa iframe oculto en escritorio y pestaña nueva en dispositivos móviles/iOS.
 */
export function printCashClosePdf(data: CashCloseReportData): void {
  const doc = createCashClosePdfDocument(data);
  doc.autoPrint();
  const blob = doc.output("blob");
  const blobUrl = URL.createObjectURL(blob);

  const isMobileOrIos =
    typeof navigator !== "undefined" &&
    /iPad|iPhone|iPod|Android/i.test(navigator.userAgent);

  if (isMobileOrIos) {
    const opened = window.open(blobUrl, "_blank", "noopener,noreferrer");
    if (!opened) {
      // Fallback si el navegador móvil bloqueó la ventana emergente
      doc.save(buildFileName(data));
    }
    setTimeout(() => URL.revokeObjectURL(blobUrl), 60_000);
    return;
  }

  const iframe = document.createElement("iframe");
  iframe.style.position = "fixed";
  iframe.style.right = "0";
  iframe.style.bottom = "0";
  iframe.style.width = "0";
  iframe.style.height = "0";
  iframe.style.border = "0";
  iframe.src = blobUrl;

  iframe.onload = () => {
    try {
      iframe.contentWindow?.focus();
      iframe.contentWindow?.print();
    } catch {
      window.open(blobUrl, "_blank", "noopener,noreferrer");
    }
  };

  document.body.appendChild(iframe);

  setTimeout(() => {
    if (iframe.parentNode) {
      iframe.parentNode.removeChild(iframe);
    }
    URL.revokeObjectURL(blobUrl);
  }, 60_000);
}
