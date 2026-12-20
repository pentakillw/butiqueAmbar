"use client";

import {
  AlertTriangle,
  Ban,
  CalendarClock,
  CheckCircle2,
  CreditCard,
  Link2,
  MessageCircle,
  PackageCheck,
  Phone,
  ReceiptText,
  Search,
  Settings2,
  User,
  Wallet,
} from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type {
  Branch,
  PosSaleItem,
  PosSaleWithDetails,
} from "@/domain/types/pos.types";
import { financialCalculatorService } from "@/services/financial-calculator.service";

interface PosLayawaysSectionProps {
  readonly sales: readonly PosSaleWithDetails[];
  readonly activeBranch: Branch | null;
  readonly defaultLayawayPercent: number;
  readonly layawayDaysLimit: number;
  readonly onCollectAbono: (sale: PosSaleWithDetails) => void;
  readonly onCancelLayaway: (sale: PosSaleWithDetails) => void;
  readonly onLinkItem: (sale: PosSaleWithDetails, item: PosSaleItem) => void;
}

type LayawayFilter = "activos" | "urgentes" | "liquidados";

function getDaysRemaining(dueDate: string | null): number | null {
  if (!dueDate) return null;
  const [year, month, day] = dueDate.split("-").map(Number);
  if (
    year === undefined ||
    month === undefined ||
    day === undefined ||
    !Number.isFinite(year) ||
    !Number.isFinite(month) ||
    !Number.isFinite(day)
  ) {
    return null;
  }
  const due = new Date(year, month - 1, day);
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const diffMs = due.getTime() - today.getTime();
  return Math.round(diffMs / (1000 * 60 * 60 * 24));
}

function formatDueDateDisplay(dueDate: string | null): string {
  if (!dueDate) return "Sin fecha límite";
  const [year, month, day] = dueDate.split("-").map(Number);
  if (
    year === undefined ||
    month === undefined ||
    day === undefined ||
    !Number.isFinite(year) ||
    !Number.isFinite(month) ||
    !Number.isFinite(day)
  ) {
    return dueDate;
  }
  return new Date(year, month - 1, day).toLocaleDateString("es-MX", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function buildWhatsAppReminderUrl(sale: PosSaleWithDetails): string {
  const cleanPhone = sale.customer_phone.replace(/\D/g, "");
  const itemsText = sale.pos_sale_items
    .map((item) => `• ${item.quantity}x ${item.product_name}`)
    .join("\n");

  const lines = [
    `Hola ${sale.customer_name} ✨`,
    `Te compartimos el resumen de tu apartado *${sale.folio}* en *Boutique Ámbar*:`,
    itemsText ? `\n*Artículos apartados:*\n${itemsText}` : "",
    `\n• Total: ${financialCalculatorService.formatMXN(Number(sale.total_amount))}`,
    `• Abonado: ${financialCalculatorService.formatMXN(Number(sale.amount_paid))}`,
    `• *Saldo restante: ${financialCalculatorService.formatMXN(Number(sale.balance_due))}*`,
    sale.due_date
      ? `• Fecha límite de liquidación: *${formatDueDateDisplay(sale.due_date)}*`
      : "",
    `\n¡Gracias por tu preferencia!`,
  ]
    .filter(Boolean)
    .join("\n");

  const encoded = encodeURIComponent(lines);
  if (!cleanPhone) {
    return `https://wa.me/?text=${encoded}`;
  }
  return `https://wa.me/${cleanPhone.length === 10 ? `52${cleanPhone}` : cleanPhone}?text=${encoded}`;
}

export function PosLayawaysSection({
  sales,
  activeBranch,
  defaultLayawayPercent,
  layawayDaysLimit,
  onCollectAbono,
  onCancelLayaway,
  onLinkItem,
}: PosLayawaysSectionProps) {
  const [filter, setFilter] = useState<LayawayFilter>("activos");
  const [search, setSearch] = useState("");

  const allLayaways = useMemo(
    () =>
      sales.filter(
        (s) => s.sale_type === "apartado" && s.status !== "Cancelada"
      ),
    [sales]
  );

  const activeLayaways = useMemo(
    () => allLayaways.filter((s) => s.status === "Apartado"),
    [allLayaways]
  );

  const urgentLayaways = useMemo(
    () =>
      activeLayaways.filter((s) => {
        const days = getDaysRemaining(s.due_date);
        return days !== null && days <= 3;
      }),
    [activeLayaways]
  );

  const completedLayaways = useMemo(
    () => allLayaways.filter((s) => s.status === "Completada"),
    [allLayaways]
  );

  const kpis = useMemo(() => {
    const totalBalanceDue = activeLayaways.reduce(
      (acc, s) => acc + Number(s.balance_due),
      0
    );
    const totalPaidActive = activeLayaways.reduce(
      (acc, s) => acc + Number(s.amount_paid),
      0
    );
    return {
      activeCount: activeLayaways.length,
      urgentCount: urgentLayaways.length,
      totalBalanceDue:
        financialCalculatorService.roundCurrency(totalBalanceDue),
      totalPaidActive:
        financialCalculatorService.roundCurrency(totalPaidActive),
    };
  }, [activeLayaways, urgentLayaways]);

  const visibleLayaways = useMemo(() => {
    const base =
      filter === "activos"
        ? activeLayaways
        : filter === "urgentes"
          ? urgentLayaways
          : completedLayaways;

    const q = search.trim().toLowerCase();
    if (!q) return base;

    return base.filter((sale) => {
      const matchesSale =
        sale.folio.toLowerCase().includes(q) ||
        sale.customer_name.toLowerCase().includes(q) ||
        sale.customer_phone.toLowerCase().includes(q);
      const matchesItems = sale.pos_sale_items.some(
        (item) =>
          item.product_name.toLowerCase().includes(q) ||
          item.product_sku.toLowerCase().includes(q)
      );
      return matchesSale || matchesItems;
    });
  }, [filter, activeLayaways, urgentLayaways, completedLayaways, search]);

  return (
    <section aria-label="Gestión de apartados" className="space-y-4">
      {/* Encabezado de reglas de sucursal + KPIs */}
      <div className="rounded-2xl border border-[#E4E4E7] bg-white p-4 shadow-xs sm:p-5">
        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-base font-extrabold text-[#18181B]">
              Zona de Apartados
            </h2>
            <p className="mt-0.5 text-xs text-[#52525B]">
              Regla activa{" "}
              {activeBranch ? (
                <>
                  en <strong className="text-[#18181B]">{activeBranch.name}</strong>
                </>
              ) : (
                "predeterminada"
              )}
              : anticipo mínimo{" "}
              <strong className="text-[#E11D62]">
                {defaultLayawayPercent}%
              </strong>{" "}
              · plazo de{" "}
              <strong className="text-[#18181B]">
                {layawayDaysLimit} {layawayDaysLimit === 1 ? "día" : "días"}
              </strong>
              . Los artículos se apartan y descuentan de inventario al crear el
              apartado.
            </p>
          </div>

          <Link
            href="/admin/equipo"
            className="inline-flex w-fit items-center gap-1.5 rounded-xl border border-[#E4E4E7] bg-[#F8F9FA] px-3 py-2 text-xs font-bold text-[#18181B] transition-colors hover:border-[#E11D62] hover:bg-[#FFF0F4] hover:text-[#E11D62]"
          >
            <Settings2 className="h-3.5 w-3.5" />
            <span>Configurar días / %</span>
          </Link>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-2.5 lg:grid-cols-4">
          <div className="rounded-xl bg-[#F8F9FA] p-3">
            <p className="text-[11px] font-bold text-[#52525B]">
              Apartados activos
            </p>
            <p className="tabular-nums mt-1 text-xl font-extrabold text-[#18181B]">
              {kpis.activeCount}
            </p>
          </div>

          <div className="rounded-xl border border-[#FECDD8] bg-[#FFF0F4]/70 p-3">
            <p className="text-[11px] font-bold text-[#E11D62]">
              Saldo por cobrar
            </p>
            <p className="tabular-nums mt-1 text-xl font-extrabold text-[#E11D62]">
              {financialCalculatorService.formatMXN(kpis.totalBalanceDue)}
            </p>
          </div>

          <div className="rounded-xl bg-emerald-50/70 p-3">
            <p className="text-[11px] font-bold text-emerald-700">
              Total abonado
            </p>
            <p className="tabular-nums mt-1 text-xl font-extrabold text-emerald-700">
              {financialCalculatorService.formatMXN(kpis.totalPaidActive)}
            </p>
          </div>

          <div
            className={`rounded-xl p-3 ${
              kpis.urgentCount > 0
                ? "border border-amber-200 bg-amber-50/80"
                : "bg-[#F8F9FA]"
            }`}
          >
            <p
              className={`text-[11px] font-bold ${
                kpis.urgentCount > 0 ? "text-amber-800" : "text-[#52525B]"
              }`}
            >
              Por vencer / Vencidos
            </p>
            <p
              className={`tabular-nums mt-1 text-xl font-extrabold ${
                kpis.urgentCount > 0 ? "text-amber-800" : "text-[#18181B]"
              }`}
            >
              {kpis.urgentCount}
            </p>
          </div>
        </div>
      </div>

      {/* Buscador y filtros accesibles */}
      <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1">
          <Search
            aria-hidden="true"
            className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400"
          />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            aria-label="Buscar apartado por clienta, teléfono, folio o artículo"
            placeholder="Buscar por clienta, teléfono, folio o artículo..."
            className="w-full rounded-xl border border-[#E4E4E7] bg-white py-2.5 pl-10 pr-4 text-sm text-[#18181B] focus:border-[#E11D62] focus:outline-none"
          />
        </div>

        <div
          role="tablist"
          aria-label="Filtrar apartados"
          className="grid grid-cols-3 gap-1.5 rounded-xl border border-[#E4E4E7] bg-white p-1"
        >
          {(
            [
              {
                id: "activos",
                label: `Activos (${activeLayaways.length})`,
              },
              {
                id: "urgentes",
                label: `Por vencer (${urgentLayaways.length})`,
              },
              {
                id: "liquidados",
                label: `Liquidados (${completedLayaways.length})`,
              },
            ] as const
          ).map((tab) => {
            const isSelected = filter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={isSelected}
                onClick={() => setFilter(tab.id)}
                className={`rounded-lg px-3 py-1.5 text-xs font-extrabold transition-colors ${
                  isSelected
                    ? "bg-[#18181B] text-white"
                    : "text-[#52525B] hover:bg-[#F8F9FA] hover:text-[#18181B]"
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Lista de apartados */}
      {visibleLayaways.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[#D4D4D8] bg-white p-10 text-center text-sm text-[#52525B]">
          <ReceiptText
            aria-hidden="true"
            className="mx-auto mb-2 h-8 w-8 text-zinc-400"
          />
          <p className="font-bold text-[#18181B]">
            {search.trim()
              ? `No se encontraron apartados para "${search}"`
              : filter === "activos"
                ? "Sin apartados activos por cobrar"
                : filter === "urgentes"
                  ? "No hay apartados próximos a vencer ni vencidos"
                  : "Aún no hay apartados liquidados"}
          </p>
          <p className="mt-1 text-xs">
            Para crear un apartado, agrega artículos en <strong>Vender</strong>,
            elige <strong>Apartado</strong> al cobrar y registra el nombre y
            teléfono de la clienta.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
          {visibleLayaways.map((sale) => {
            const total = Number(sale.total_amount) || 1;
            const paid = Number(sale.amount_paid) || 0;
            const balance = Math.max(0, Number(sale.balance_due) || 0);
            const percentPaid = Math.min(100, Math.round((paid / total) * 100));
            const daysRemaining = getDaysRemaining(sale.due_date);
            const isCompleted = sale.status === "Completada";
            const isOverdue =
              !isCompleted && daysRemaining !== null && daysRemaining < 0;
            const isDueSoon =
              !isCompleted &&
              daysRemaining !== null &&
              daysRemaining >= 0 &&
              daysRemaining <= 3;

            const sortedPayments = [...sale.layaway_payments].sort(
              (a, b) =>
                new Date(a.created_at).getTime() -
                new Date(b.created_at).getTime()
            );

            return (
              <article
                key={sale.id}
                aria-label={`Apartado ${sale.folio} de ${sale.customer_name}`}
                className={`flex flex-col justify-between rounded-2xl border bg-white p-4 shadow-xs transition-shadow hover:shadow-sm sm:p-5 ${
                  isOverdue
                    ? "border-red-300 ring-1 ring-red-100"
                    : isDueSoon
                      ? "border-amber-300 ring-1 ring-amber-100"
                      : "border-[#E4E4E7]"
                }`}
              >
                <div className="space-y-4">
                  {/* Cabecera */}
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0 space-y-1.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-base font-extrabold text-[#18181B] sm:text-lg">
                          {sale.folio}
                        </span>
                        {isCompleted ? (
                          <Badge variant="success">Liquidado</Badge>
                        ) : isOverdue ? (
                          <Badge variant="danger">
                            Vencido hace {Math.abs(daysRemaining)}d
                          </Badge>
                        ) : isDueSoon ? (
                          <Badge variant="warning">
                            {daysRemaining === 0
                              ? "Vence hoy"
                              : `Vence en ${daysRemaining}d`}
                          </Badge>
                        ) : (
                          <Badge variant="warning">Apartado activo</Badge>
                        )}

                        {sale.stock_deducted && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-zinc-100 px-2 py-0.5 text-[10px] font-bold text-zinc-700">
                            <PackageCheck className="h-3 w-3 text-emerald-600" />
                            {isCompleted ? "Stock entregado" : "Stock apartado"}
                          </span>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#52525B]">
                        <span className="inline-flex items-center gap-1 font-bold text-[#18181B]">
                          <User className="h-3.5 w-3.5 text-[#E11D62]" />
                          {sale.customer_name}
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <Phone className="h-3.5 w-3.5 text-zinc-400" />
                          {sale.customer_phone || "Sin teléfono"}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-[#52525B]">
                        <span className="inline-flex items-center gap-1">
                          <CalendarClock className="h-3.5 w-3.5 text-zinc-400" />
                          Límite:{" "}
                          <strong
                            className={
                              isOverdue
                                ? "text-red-600"
                                : isDueSoon
                                  ? "text-amber-700"
                                  : "text-[#18181B]"
                            }
                          >
                            {formatDueDateDisplay(sale.due_date)}
                          </strong>
                        </span>
                        <span>
                          Creado:{" "}
                          {new Date(sale.created_at).toLocaleDateString(
                            "es-MX"
                          )}
                        </span>
                      </div>
                    </div>

                    <div className="text-right">
                      <p className="text-[11px] font-semibold text-[#52525B]">
                        {isCompleted ? "Total pagado" : "Falta por pagar"}
                      </p>
                      <p
                        className={`tabular-nums text-xl font-extrabold ${
                          isCompleted ? "text-emerald-700" : "text-[#E11D62]"
                        }`}
                      >
                        {financialCalculatorService.formatMXN(
                          isCompleted ? total : balance
                        )}
                      </p>
                      <p className="tabular-nums text-[11px] text-emerald-700">
                        Abonado: {financialCalculatorService.formatMXN(paid)} de{" "}
                        {financialCalculatorService.formatMXN(total)}
                      </p>
                    </div>
                  </div>

                  {/* Barra de avance */}
                  <div>
                    <div className="mb-1 flex justify-between text-[11px] font-bold text-[#52525B]">
                      <span>Avance de pago</span>
                      <span className="tabular-nums text-emerald-700">
                        {percentPaid}%
                      </span>
                    </div>
                    <div
                      role="progressbar"
                      aria-label={`Avance de pago de ${sale.folio}`}
                      aria-valuenow={percentPaid}
                      aria-valuemin={0}
                      aria-valuemax={100}
                      className="h-2.5 w-full overflow-hidden rounded-full bg-[#F4F4F5]"
                    >
                      <div
                        className={`h-full rounded-full transition-all ${
                          isCompleted ? "bg-emerald-600" : "bg-[#E11D62]"
                        }`}
                        style={{ width: `${percentPaid}%` }}
                      />
                    </div>
                  </div>

                  {/* Artículos asociados */}
                  <div className="space-y-1.5 rounded-xl bg-[#F8F9FA] p-3">
                    <p className="text-[10px] font-extrabold uppercase tracking-wider text-[#52525B]">
                      Artículos apartados ({sale.pos_sale_items.length})
                    </p>
                    {sale.pos_sale_items.length === 0 ? (
                      <p className="text-xs text-[#52525B]">
                        Sin artículos detallados.
                      </p>
                    ) : (
                      <ul className="space-y-1.5">
                        {sale.pos_sale_items.map((item) => {
                          const isUnlinked = item.product_id === null;
                          return (
                            <li
                              key={item.id}
                              className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-white px-2.5 py-1.5 text-xs"
                            >
                              <div className="min-w-0">
                                <span className="font-bold text-[#18181B]">
                                  {item.quantity}x {item.product_name}
                                </span>
                                <span className="ml-1.5 text-[10px] font-semibold text-[#52525B]">
                                  [{item.product_sku}]
                                </span>
                              </div>
                              <div className="flex items-center gap-2">
                                <span className="tabular-nums font-extrabold text-[#18181B]">
                                  {financialCalculatorService.formatMXN(
                                    Number(item.line_subtotal)
                                  )}
                                </span>
                                {isUnlinked && (
                                  <button
                                    type="button"
                                    onClick={() => onLinkItem(sale, item)}
                                    className="inline-flex items-center gap-1 rounded-md border border-amber-300 bg-amber-50 px-2 py-0.5 text-[10px] font-extrabold text-amber-900 hover:border-[#E11D62] hover:bg-[#FFF0F4] hover:text-[#E11D62]"
                                  >
                                    <Link2 className="h-3 w-3" />
                                    Asociar
                                  </button>
                                )}
                              </div>
                            </li>
                          );
                        })}
                      </ul>
                    )}
                  </div>

                  {/* Transacciones separadas (Anticipo + Abonos) */}
                  <div className="space-y-1.5 rounded-xl border border-[#F4F4F5] p-3">
                    <div className="flex items-center justify-between">
                      <p className="text-[10px] font-extrabold uppercase tracking-wider text-[#52525B]">
                        Transacciones registradas ({sortedPayments.length})
                      </p>
                      <span className="text-[10px] font-semibold text-[#52525B]">
                        Anticipo y abonos por separado
                      </span>
                    </div>

                    {sortedPayments.length === 0 ? (
                      <p className="text-xs text-[#52525B]">
                        Sin transacciones registradas todavía.
                      </p>
                    ) : (
                      <ol className="space-y-1.5">
                        {sortedPayments.map((payment, idx) => (
                          <li
                            key={payment.id}
                            className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-[#F8F9FA] px-2.5 py-2 text-xs"
                          >
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="font-extrabold text-[#18181B]">
                                  {idx === 0
                                    ? "Anticipo inicial"
                                    : `Abono #${idx}`}
                                </span>
                                <span className="inline-flex items-center gap-1 rounded-full bg-white px-2 py-0.5 text-[10px] font-bold capitalize text-[#52525B] ring-1 ring-[#E4E4E7]">
                                  <CreditCard className="h-2.5 w-2.5 text-[#E11D62]" />
                                  {payment.payment_method}
                                </span>
                              </div>
                              <p className="mt-0.5 text-[11px] text-[#52525B]">
                                {new Date(payment.created_at).toLocaleString(
                                  "es-MX",
                                  {
                                    dateStyle: "short",
                                    timeStyle: "short",
                                  }
                                )}{" "}
                                · {payment.staff_name}
                                {payment.notes ? ` · ${payment.notes}` : ""}
                              </p>
                            </div>

                            <span className="tabular-nums font-extrabold text-emerald-700">
                              +
                              {financialCalculatorService.formatMXN(
                                Number(payment.amount)
                              )}
                            </span>
                          </li>
                        ))}
                      </ol>
                    )}
                  </div>

                  {isOverdue && (
                    <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                      <span>
                        Este apartado superó los {layawayDaysLimit} días límite.
                        Contacta a la clienta para liquidar o cancela con PIN
                        para regresar el artículo a inventario.
                      </span>
                    </div>
                  )}
                </div>

                {/* Acciones */}
                <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-[#F4F4F5] pt-3.5">
                  {!isCompleted ? (
                    <>
                      <Button
                        type="button"
                        size="sm"
                        className="flex-1 sm:flex-none"
                        onClick={() => onCollectAbono(sale)}
                      >
                        <Wallet className="h-3.5 w-3.5" />
                        <span>Cobrar abono / Liquidar</span>
                      </Button>

                      <a
                        href={buildWhatsAppReminderUrl(sale)}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label={`Enviar resumen por WhatsApp a ${sale.customer_name}`}
                        className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-800 transition-colors hover:bg-emerald-100"
                      >
                        <MessageCircle className="h-3.5 w-3.5" />
                        <span>WhatsApp</span>
                      </a>

                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => onCancelLayaway(sale)}
                      >
                        <Ban className="h-3.5 w-3.5 text-red-600" />
                        <span>Cancelar (PIN)</span>
                      </Button>
                    </>
                  ) : (
                    <div className="flex w-full items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-700">
                        <CheckCircle2 className="h-4 w-4" />
                        Apartado liquidado por completo
                      </span>
                      <a
                        href={buildWhatsAppReminderUrl(sale)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-bold text-emerald-800 hover:bg-emerald-100"
                      >
                        <MessageCircle className="h-3.5 w-3.5" />
                        <span>Comprobante</span>
                      </a>
                    </div>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
