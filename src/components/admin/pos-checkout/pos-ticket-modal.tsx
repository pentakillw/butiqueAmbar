"use client";

import {
  Check,
  Copy,
  MessageCircle,
  Printer,
  ReceiptText,
  X,
} from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import type {
  PaymentRecord,
  PosOrderWithDetails,
} from "@/domain/types/pos-checkout.types";

interface PosTicketModalProps {
  readonly order: PosOrderWithDetails;
  readonly storeName?: string;
  readonly onClose: () => void;
}

const METHOD_LABELS: Record<PaymentRecord["method"], string> = {
  cash: "Efectivo",
  transfer: "Transferencia",
  point_api: "Tarjeta (Point Smart 2)",
  manual_terminal: "Terminal Externa (Manual)",
};

function formatMxn(amount: number): string {
  return new Intl.NumberFormat("es-MX", {
    style: "currency",
    currency: "MXN",
  }).format(Number(amount) || 0);
}

export function PosTicketModal({
  order,
  storeName = process.env.NEXT_PUBLIC_STORE_NAME || "Boutique Ámbar",
  onClose,
}: PosTicketModalProps) {
  const [paperWidth, setPaperWidth] = useState<"58mm" | "80mm">("80mm");
  const [copied, setCopied] = useState(false);

  const approvedPayments = order.payments.filter((p) => p.status === "approved");
  const paidDate = new Date(order.paid_at ?? order.created_at);
  const formattedDate = paidDate.toLocaleString("es-MX", {
    dateStyle: "short",
    timeStyle: "short",
  });

  const buildPlainTextTicket = (): string => {
    const lines: string[] = [
      `✨ *${storeName}* ✨`,
      `Ticket: *${order.folio}*`,
      `Fecha: ${formattedDate}`,
      `Cajero: ${order.staff_name}`,
      `Cliente: ${order.customer_name}`,
      `----------------------------`,
      `*Artículos:*`,
    ];

    for (const item of order.items) {
      const variant = [item.product_size, item.product_color]
        .filter(Boolean)
        .join(" / ");
      lines.push(
        `• ${item.quantity}x ${item.product_name}${variant ? ` (${variant})` : ""} [${item.product_sku}] - ${formatMxn(item.line_total)}`
      );
      if (Number(item.discount_amount) > 0) {
        lines.push(`  Desc: -${formatMxn(item.discount_amount)}`);
      }
    }

    lines.push(`----------------------------`);
    lines.push(`Subtotal: ${formatMxn(order.subtotal)}`);
    if (Number(order.discount_total) > 0) {
      lines.push(`Descuento: -${formatMxn(order.discount_total)}`);
    }
    lines.push(`*TOTAL: ${formatMxn(order.total_amount)}*`);
    lines.push(`----------------------------`);
    lines.push(`*Pagos:*`);

    for (const p of approvedPayments) {
      const ref =
        p.external_payment_id ||
        p.transfer_reference ||
        p.authorization_code ||
        p.external_reference ||
        "";
      const last4 = p.card_last4 ? ` ••••${p.card_last4}` : "";
      lines.push(
        `• ${METHOD_LABELS[p.method]}${last4}: ${formatMxn(p.amount)}${ref ? ` (Ref: ${ref})` : ""}`
      );
      if (p.method === "cash" && p.cash_received != null) {
        lines.push(
          `  Recibido: ${formatMxn(p.cash_received)} | Cambio: ${formatMxn(p.change_given ?? 0)}`
        );
      }
    }

    if (Number(order.change_given) > 0) {
      lines.push(`Cambio entregado: ${formatMxn(order.change_given)}`);
    }

    lines.push(`----------------------------`);
    lines.push(`Política de cambios: ${order.exchange_policy}`);
    lines.push(`¡Gracias por tu compra en ${storeName}!`);
    return lines.join("\n");
  };

  const handleCopyText = async () => {
    try {
      await navigator.clipboard.writeText(buildPlainTextTicket());
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Fallback silencioso
    }
  };

  const handleWhatsAppShare = () => {
    const cleanPhone = order.customer_phone.replace(/\D/g, "");
    const text = encodeURIComponent(buildPlainTextTicket());
    const url = cleanPhone
      ? `https://wa.me/${cleanPhone.length === 10 ? `52${cleanPhone}` : cleanPhone}?text=${text}`
      : `https://wa.me/?text=${text}`;
    window.open(url, "_blank", "noopener,noreferrer");
  };

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-[max(1rem,env(safe-area-inset-top))] backdrop-blur-xs print:static print:bg-white print:p-0">
      <div className="flex max-h-[calc(100dvh-env(safe-area-inset-top)-env(safe-area-inset-bottom)-2rem)] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-2xl print:max-h-none print:max-w-none print:rounded-none print:border-0 print:shadow-none">
        {/* Header (no se imprime) */}
        <div className="flex items-center justify-between border-b border-zinc-200 px-5 py-3.5 print:hidden">
          <div className="flex items-center gap-2">
            <ReceiptText className="h-5 w-5 text-[#E11D62]" />
            <div>
              <h3 className="text-sm font-bold text-zinc-900">
                Ticket de Venta Unificado
              </h3>
              <p className="text-xs text-zinc-500">
                Folio {order.folio} • Impresión térmica 58mm / 80mm o PDF
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <div className="flex rounded-lg border border-zinc-200 bg-zinc-50 p-0.5 text-xs font-semibold">
              <button
                type="button"
                onClick={() => setPaperWidth("58mm")}
                className={`rounded-md px-2.5 py-1 transition ${
                  paperWidth === "58mm"
                    ? "bg-zinc-900 text-white"
                    : "text-zinc-600 hover:text-zinc-900"
                }`}
              >
                58mm
              </button>
              <button
                type="button"
                onClick={() => setPaperWidth("80mm")}
                className={`rounded-md px-2.5 py-1 transition ${
                  paperWidth === "80mm"
                    ? "bg-zinc-900 text-white"
                    : "text-zinc-600 hover:text-zinc-900"
                }`}
              >
                80mm
              </button>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Cerrar ticket"
              className="rounded-lg p-1.5 text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Vista previa imprimible */}
        <div className="flex-1 overflow-y-auto bg-zinc-100 p-5 print:overflow-visible print:bg-white print:p-0">
          <div
            data-paper-width={paperWidth}
            className={`pos-thermal-ticket mx-auto rounded-lg border border-dashed border-zinc-300 bg-white p-4 font-mono text-zinc-900 shadow-xs print:mx-0 print:rounded-none print:border-0 print:p-0 print:shadow-none ${
              paperWidth === "58mm"
                ? "w-[230px] text-[11px]"
                : "w-[310px] text-[12px]"
            }`}
          >
            {/* Encabezado tienda */}
            <div className="border-b border-dashed border-zinc-400 pb-2 text-center">
              <p className="text-sm font-extrabold uppercase tracking-wider">
                {storeName}
              </p>
              <p className="text-[10px] text-zinc-600">
                Comprobante interno de venta
              </p>
              <p className="mt-1 font-bold">FOLIO: {order.folio}</p>
              <p className="text-[10px] text-zinc-600">{formattedDate}</p>
            </div>

            {/* Datos generales */}
            <div className="space-y-0.5 border-b border-dashed border-zinc-400 py-2 text-[11px]">
              <div className="flex justify-between">
                <span className="text-zinc-600">Atendió:</span>
                <span className="font-semibold">{order.staff_name}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-zinc-600">Cliente:</span>
                <span className="font-semibold">{order.customer_name}</span>
              </div>
            </div>

            {/* Artículos */}
            <div className="border-b border-dashed border-zinc-400 py-2">
              <div className="mb-1 flex justify-between text-[10px] font-bold uppercase text-zinc-600">
                <span>Artículo</span>
                <span>Importe</span>
              </div>
              <div className="space-y-1.5">
                {order.items.map((item) => {
                  const variant = [item.product_size, item.product_color]
                    .filter(Boolean)
                    .join(" • ");
                  return (
                    <div key={item.id} className="leading-tight">
                      <div className="flex justify-between gap-2">
                        <span className="font-semibold">
                          {item.quantity}x {item.product_name}
                        </span>
                        <span className="shrink-0 tabular-nums">
                          {formatMxn(item.line_total)}
                        </span>
                      </div>
                      <div className="flex justify-between text-[10px] text-zinc-500">
                        <span>
                          SKU: {item.product_sku}
                          {variant ? ` (${variant})` : ""}
                        </span>
                        <span>{formatMxn(item.unit_price)} c/u</span>
                      </div>
                      {Number(item.discount_amount) > 0 && (
                        <div className="text-[10px] text-zinc-600">
                          Descuento línea: -{formatMxn(item.discount_amount)}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Totales */}
            <div className="space-y-1 border-b border-dashed border-zinc-400 py-2 tabular-nums">
              <div className="flex justify-between">
                <span>Subtotal:</span>
                <span>{formatMxn(order.subtotal)}</span>
              </div>
              {Number(order.discount_total) > 0 && (
                <div className="flex justify-between">
                  <span>Descuentos:</span>
                  <span>-{formatMxn(order.discount_total)}</span>
                </div>
              )}
              <div className="flex justify-between pt-1 text-sm font-extrabold">
                <span>TOTAL:</span>
                <span>{formatMxn(order.total_amount)}</span>
              </div>
            </div>

            {/* Desglose de pagos */}
            <div className="space-y-1.5 border-b border-dashed border-zinc-400 py-2 text-[11px]">
              <p className="text-[10px] font-bold uppercase text-zinc-600">
                Desglose de pago
              </p>
              {approvedPayments.map((p) => (
                <div key={p.id} className="space-y-0.5">
                  <div className="flex justify-between font-semibold tabular-nums">
                    <span>
                      {METHOD_LABELS[p.method]}
                      {p.card_last4 ? ` ••••${p.card_last4}` : ""}
                    </span>
                    <span>{formatMxn(p.amount)}</span>
                  </div>
                  {p.method === "cash" && p.cash_received != null && (
                    <div className="flex justify-between text-[10px] text-zinc-600 tabular-nums">
                      <span>Recibido: {formatMxn(p.cash_received)}</span>
                      <span>Cambio: {formatMxn(p.change_given ?? 0)}</span>
                    </div>
                  )}
                  {p.transfer_reference && (
                    <p className="text-[10px] text-zinc-600">
                      Folio/Ref: {p.transfer_reference}
                    </p>
                  )}
                  {p.external_payment_id && (
                    <p className="text-[10px] text-zinc-600">
                      ID MP: {p.external_payment_id}
                    </p>
                  )}
                  {p.authorization_code && (
                    <p className="text-[10px] text-zinc-600">
                      Autorización: {p.authorization_code}
                    </p>
                  )}
                  {p.external_reference && p.method === "manual_terminal" && (
                    <p className="text-[10px] text-zinc-600">
                      Ref. Terminal: {p.external_reference}
                    </p>
                  )}
                </div>
              ))}
            </div>

            {/* Políticas de cambio */}
            <div className="pt-2 text-center text-[10px] leading-snug text-zinc-600">
              <p className="font-bold uppercase text-zinc-800">
                Política de cambios
              </p>
              <p className="mt-0.5">{order.exchange_policy}</p>
              <p className="mt-2 font-bold text-zinc-900">
                ¡Gracias por tu preferencia!
              </p>
            </div>
          </div>
        </div>

        {/* Acciones (no se imprimen) */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-zinc-200 bg-white px-5 py-3.5 print:hidden">
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleCopyText}
              className="gap-1.5"
            >
              {copied ? (
                <Check className="h-3.5 w-3.5 text-emerald-600" />
              ) : (
                <Copy className="h-3.5 w-3.5" />
              )}
              {copied ? "Copiado" : "Copiar"}
            </Button>

            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleWhatsAppShare}
              className="gap-1.5 border-emerald-200 text-emerald-700 hover:bg-emerald-50"
            >
              <MessageCircle className="h-3.5 w-3.5" />
              WhatsApp
            </Button>
          </div>

          <div className="flex items-center gap-2">
            <Button
              type="button"
              onClick={handlePrint}
              className="gap-1.5 bg-[#E11D62] text-white hover:bg-[#BE124C]"
            >
              <Printer className="h-4 w-4" />
              Imprimir / PDF
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
