"use client";

import {
  MapPin,
  MessageCircle,
  Package,
  Store,
  Truck,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import {
  ViewModeToggle,
  type AdminViewMode,
} from "@/components/admin/view-mode-toggle";
import { Badge } from "@/components/ui/badge";
import { ORDER_STATUSES } from "@/domain/constants/store.constants";
import type { OrderStatus, OrderWithItems } from "@/domain/types/order.types";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { OrderRepository } from "@/repositories/order.repository";
import { financialCalculatorService } from "@/services/financial-calculator.service";
import { OrderService } from "@/services/order.service";
import { whatsappOrderService } from "@/services/whatsapp-order.service";

interface OrdersManagerProps {
  readonly initialOrders: readonly OrderWithItems[];
}

export function OrdersManager({ initialOrders }: OrdersManagerProps) {
  const router = useRouter();
  const [orders, setOrders] = useState<OrderWithItems[]>([...initialOrders]);
  const [viewMode, setViewMode] = useState<AdminViewMode>("cards");
  const [statusFilter, setStatusFilter] = useState<OrderStatus | "Todos">(
    "Todos"
  );
  const [updatingId, setUpdatingId] = useState<string | null>(null);

  const filteredOrders = useMemo(() => {
    if (statusFilter === "Todos") {
      return orders;
    }
    return orders.filter((order) => order.status === statusFilter);
  }, [orders, statusFilter]);

  const handleStatusChange = async (
    order: OrderWithItems,
    newStatus: OrderStatus
  ) => {
    if (order.status === newStatus) {
      return;
    }

    if (newStatus === "Cancelado") {
      const confirmed = window.confirm(
        `¿Cancelar el pedido ${order.folio}? El stock de sus artículos se restaurará automáticamente al inventario.`
      );
      if (!confirmed) return;
    }

    setUpdatingId(order.id);
    try {
      const supabase = createSupabaseBrowserClient();
      const orderService = new OrderService(new OrderRepository(supabase));
      const updatedOrder = await orderService.changeOrderStatus(
        order.id,
        newStatus
      );

      setOrders((prev) =>
        prev.map((item) =>
          item.id === order.id ? { ...item, ...updatedOrder } : item
        )
      );
      router.refresh();
    } catch (error) {
      window.alert(
        error instanceof Error
          ? error.message
          : "No se pudo actualizar el estado del pedido."
      );
    } finally {
      setUpdatingId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.22em] text-[#E11D62]">
            Operación Comercial
          </p>
          <h1 className="mt-1 font-bold text-4xl font-semibold text-[#18181B]">
            Pedidos de Clientes
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {(["Todos", ...ORDER_STATUSES] as const).map((status) => (
            <button
              key={status}
              type="button"
              onClick={() => setStatusFilter(status)}
              className={`rounded-full px-4 py-1.5 text-xs font-semibold transition-colors ${
                statusFilter === status
                  ? "bg-[#18181B] text-[#F8F9FA]"
                  : "border border-[#E4E4E7] bg-white text-[#52525B] hover:border-[#E11D62]"
              }`}
            >
              {status}
            </button>
          ))}
          <ViewModeToggle mode={viewMode} onChange={setViewMode} />
        </div>
      </div>

      {filteredOrders.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[#D4D4D8] bg-white/70 p-14 text-center text-sm text-[#52525B]">
          No hay pedidos en esta vista todavía.
        </div>
      ) : viewMode === "list" ? (
        <div className="overflow-hidden rounded-2xl border border-[#E4E4E7] bg-white shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] text-left text-xs">
              <thead className="border-b border-[#E4E4E7] bg-[#F8F9FA] text-[11px] font-bold uppercase tracking-wider text-[#52525B]">
                <tr>
                  <th className="px-4 py-3">Folio</th>
                  <th className="px-4 py-3">Clienta</th>
                  <th className="px-4 py-3">Envío</th>
                  <th className="px-4 py-3">Total</th>
                  <th className="px-4 py-3">Estado</th>
                  <th className="px-4 py-3 text-right">Contacto</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F4F4F5]">
                {filteredOrders.map((order) => (
                  <tr key={order.id} className="hover:bg-[#F8F9FA]">
                    <td className="px-4 py-3 font-extrabold text-[#18181B]">
                      {order.folio}
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-bold text-[#18181B]">
                        {order.customer_name}
                      </p>
                      <p className="text-[#52525B]">{order.customer_phone}</p>
                    </td>
                    <td className="px-4 py-3 text-[#52525B]">
                      {order.shipping_method === "punto_de_venta"
                        ? "Punto de venta"
                        : `Domicilio (${order.shipping_zone ?? ""})`}
                    </td>
                    <td className="px-4 py-3 font-extrabold text-[#E11D62]">
                      {financialCalculatorService.formatMXN(
                        Number(order.total_amount)
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <select
                        value={order.status}
                        disabled={updatingId === order.id}
                        onChange={(e) =>
                          handleStatusChange(
                            order,
                            e.target.value as OrderStatus
                          )
                        }
                        className="rounded-lg border border-[#E4E4E7] bg-white px-2.5 py-1.5 text-xs font-bold"
                      >
                        {ORDER_STATUSES.map((st) => (
                          <option key={st} value={st}>
                            {st}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <a
                        href={whatsappOrderService.buildCustomerFollowUpUrl(
                          order
                        )}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 rounded-lg bg-[#059669] px-3 py-1.5 text-xs font-bold text-white"
                      >
                        <MessageCircle className="h-3.5 w-3.5" />
                        <span>WA</span>
                      </a>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          {filteredOrders.map((order) => (
            <article
              key={order.id}
              className="rounded-2xl border border-[#E4E4E7] bg-white p-6 shadow-xs"
            >
              <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#F4F4F5] pb-4">
                <div>
                  <div className="flex flex-wrap items-center gap-2.5">
                    <span className="font-bold text-2xl font-semibold text-[#18181B]">
                      {order.folio}
                    </span>
                    <Badge
                      variant={
                        order.status === "Entregado"
                          ? "success"
                          : order.status === "Confirmado"
                            ? "amber"
                            : order.status === "Cancelado"
                              ? "danger"
                              : "warning"
                      }
                    >
                      {order.status}
                    </Badge>
                    <Badge variant="neutral" className="capitalize">
                      {order.payment_method}
                    </Badge>
                  </div>

                  <p className="mt-2 text-sm font-medium text-[#18181B]">
                    {order.customer_name} ·{" "}
                    <span className="text-[#52525B]">{order.customer_phone}</span>{" "}
                    ·{" "}
                    <span className="text-[#52525B]">{order.customer_email}</span>
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <a
                    href={whatsappOrderService.buildCustomerFollowUpUrl(order)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-full bg-[#059669] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#047857]"
                  >
                    <MessageCircle className="h-3.5 w-3.5" />
                    <span>WhatsApp</span>
                  </a>

                  <select
                    aria-label={`Cambiar estado del pedido ${order.folio}`}
                    value={order.status}
                    disabled={updatingId === order.id}
                    onChange={(event) =>
                      handleStatusChange(
                        order,
                        event.target.value as OrderStatus
                      )
                    }
                    className="rounded-full border border-[#E4E4E7] bg-[#F8F9FA] px-4 py-2 text-xs font-semibold text-[#18181B] focus:border-[#E11D62] focus:outline-none disabled:opacity-50"
                  >
                    {ORDER_STATUSES.map((status) => (
                      <option key={status} value={status}>
                        {status}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="mt-4 grid grid-cols-1 gap-5 lg:grid-cols-12">
                {/* Artículos */}
                <div className="lg:col-span-7">
                  <p className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[#52525B]">
                    <Package className="h-3.5 w-3.5 text-[#E11D62]" />
                    <span>Artículos del pedido</span>
                  </p>
                  <ul className="space-y-1.5 text-sm">
                    {order.order_items.map((item) => (
                      <li
                        key={item.id}
                        className="flex items-center justify-between rounded-xl bg-[#F8F9FA] px-3.5 py-2"
                      >
                        <span>
                          <strong>{item.quantity}x</strong> {item.product_name}{" "}
                          <span className="text-xs text-[#52525B]">
                            ({item.product_sku})
                          </span>
                        </span>
                        <span className="font-semibold text-[#18181B]">
                          {financialCalculatorService.formatMXN(
                            Number(item.line_subtotal)
                          )}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>

                {/* Envío y totales */}
                <div className="space-y-3 rounded-xl border border-[#F4F4F5] bg-[#F8F9FA]/60 p-4 lg:col-span-5">
                  <div className="flex items-start gap-2 text-xs text-[#18181B]">
                    {order.shipping_method === "punto_de_venta" ? (
                      <>
                        <Store className="mt-0.5 h-4 w-4 shrink-0 text-[#E11D62]" />
                        <div>
                          <p className="font-semibold">
                            Punto de venta (Recoger en tienda)
                          </p>
                          <p className="text-[#52525B]">Costo de envío: $0.00</p>
                        </div>
                      </>
                    ) : (
                      <>
                        <Truck className="mt-0.5 h-4 w-4 shrink-0 text-[#E11D62]" />
                        <div>
                          <p className="font-semibold">
                            Envío a domicilio · {order.shipping_zone}
                          </p>
                          <p className="mt-0.5 flex items-start gap-1 text-[#52525B]">
                            <MapPin className="mt-0.5 h-3 w-3 shrink-0" />
                            <span>{order.shipping_address}</span>
                          </p>
                          {order.shipping_references && (
                            <p className="mt-1 text-[#52525B]">
                              Ref: {order.shipping_references}
                            </p>
                          )}
                        </div>
                      </>
                    )}
                  </div>

                  <div className="space-y-1 border-t border-[#E4E4E7] pt-3 text-xs">
                    <div className="flex justify-between text-[#52525B]">
                      <span>Total del pedido</span>
                      <strong className="text-sm text-[#18181B]">
                        {financialCalculatorService.formatMXN(
                          Number(order.total_amount)
                        )}
                      </strong>
                    </div>
                    <div className="flex justify-between text-[#52525B]">
                      <span>Comisión generada</span>
                      <span>
                        {financialCalculatorService.formatMXN(
                          Number(order.total_commission)
                        )}
                      </span>
                    </div>
                    <div className="flex justify-between text-[#059669]">
                      <span>Ganancia neta</span>
                      <strong>
                        {financialCalculatorService.formatMXN(
                          Number(order.net_profit)
                        )}
                      </strong>
                    </div>
                  </div>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
