import {
  AlertTriangle,
  ArrowUpRight,
  Coins,
  DollarSign,
  Package,
  ShoppingBag,
  TrendingUp,
  Wallet,
} from "lucide-react";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { OrderRepository } from "@/repositories/order.repository";
import { ProductRepository } from "@/repositories/product.repository";
import { PurchaseRepository } from "@/repositories/purchase.repository";
import { financialCalculatorService } from "@/services/financial-calculator.service";

export const dynamic = "force-dynamic";

export default async function AdminDashboardPage() {
  const supabase = await createSupabaseServerClient();
  const productRepository = new ProductRepository(supabase);
  const purchaseRepository = new PurchaseRepository(supabase);
  const orderRepository = new OrderRepository(supabase);

  const [products, purchases, orders] = await Promise.all([
    productRepository.findAllAdmin(),
    purchaseRepository.findAll(),
    orderRepository.findAllWithItems(),
  ]);

  const metrics = financialCalculatorService.calculateDashboardMetrics(
    products,
    purchases,
    orders
  );

  const lowStockProducts = products.filter((product) => product.stock <= 3);
  const recentOrders = orders.slice(0, 6);

  const kpiCards = [
    {
      title: "Inversión en Inventario",
      value: financialCalculatorService.formatMXN(
        metrics.currentInventoryInvestment
      ),
      subtitle: `Histórico de compras: ${financialCalculatorService.formatMXN(metrics.historicalPurchasesTotal)}`,
      icon: Wallet,
    },
    {
      title: "Valor Estimado de Venta",
      value: financialCalculatorService.formatMXN(
        metrics.estimatedInventorySaleValue
      ),
      subtitle: `${metrics.totalUnitsInStock} unidades activas en stock`,
      icon: DollarSign,
    },
    {
      title: "Ganancia Neta Proyectada",
      value: financialCalculatorService.formatMXN(metrics.projectedNetProfit),
      subtitle: `Ganancia realizada: ${financialCalculatorService.formatMXN(metrics.realizedNetProfit)}`,
      icon: TrendingUp,
    },
    {
      title: "Comisiones Generadas",
      value: financialCalculatorService.formatMXN(metrics.realizedCommissions),
      subtitle: `Proyectadas en stock: ${financialCalculatorService.formatMXN(metrics.projectedCommissions)}`,
      icon: Coins,
    },
  ] as const;

  return (
    <div className="space-y-8">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#E11D62]">
            Resumen Ejecutivo
          </p>
          <h1 className="mt-1 text-3xl font-extrabold text-[#18181B] sm:text-4xl">
            Dashboard Financiero
          </h1>
        </div>

        <div className="flex items-center gap-3">
          <Badge variant="amber">
            <ShoppingBag className="h-3.5 w-3.5" />
            <span>{metrics.pendingOrdersCount} pedidos pendientes</span>
          </Badge>
        </div>
      </div>

      {/* Tarjetas KPI limpias en blanco y fiusha */}
      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-4">
        {kpiCards.map((card) => {
          const Icon = card.icon;
          return (
            <div
              key={card.title}
              className="rounded-2xl border border-[#E4E4E7] bg-white p-6 shadow-xs transition-all hover:border-[#E11D62]/40 hover:shadow-md"
            >
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase tracking-wider text-[#52525B]">
                  {card.title}
                </span>
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#FFF0F4] text-[#E11D62]">
                  <Icon className="h-4 w-4" />
                </span>
              </div>
              <p className="mt-4 text-2xl font-extrabold text-[#18181B] sm:text-3xl">
                {card.value}
              </p>
              <p className="mt-2 text-xs text-[#52525B]">{card.subtitle}</p>
            </div>
          );
        })}
      </div>

      {/* Pedidos recientes y stock bajo */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <section className="rounded-2xl border border-[#E4E4E7] bg-white p-6 shadow-xs lg:col-span-7">
          <div className="mb-5 flex items-center justify-between">
            <div>
              <h2 className="text-xl font-bold text-[#18181B]">
                Pedidos Recientes
              </h2>
              <p className="text-xs text-[#52525B]">
                Ingresos confirmados/entregados:{" "}
                <strong className="text-[#18181B]">
                  {financialCalculatorService.formatMXN(
                    metrics.realizedRevenue
                  )}
                </strong>
              </p>
            </div>
            <Link
              href="/admin/pedidos"
              className="inline-flex items-center gap-1 text-xs font-bold uppercase tracking-wider text-[#E11D62] hover:text-[#BE124C]"
            >
              <span>Ver todos</span>
              <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          {recentOrders.length === 0 ? (
            <p className="py-10 text-center text-sm text-[#52525B]">
              Aún no se han recibido pedidos desde la tienda pública.
            </p>
          ) : (
            <div className="divide-y divide-[#F4F4F5]">
              {recentOrders.map((order) => (
                <div
                  key={order.id}
                  className="flex flex-wrap items-center justify-between gap-3 py-3.5"
                >
                  <div>
                    <p className="text-sm font-bold text-[#18181B]">
                      {order.folio} · {order.customer_name}
                    </p>
                    <p className="text-xs text-[#52525B]">
                      {order.shipping_method === "punto_de_venta"
                        ? "Punto de venta"
                        : `Domicilio (${order.shipping_zone ?? "Sin zona"})`}{" "}
                      · {order.payment_method}
                    </p>
                  </div>

                  <div className="flex items-center gap-3">
                    <span className="text-sm font-bold text-[#18181B]">
                      {financialCalculatorService.formatMXN(
                        Number(order.total_amount)
                      )}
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
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="rounded-2xl border border-[#E4E4E7] bg-white p-6 shadow-xs lg:col-span-5">
          <div className="mb-5 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 text-[#E11D62]" />
              <h2 className="text-xl font-bold text-[#18181B]">Stock Bajo</h2>
            </div>
            <Link
              href="/admin/inventario"
              className="inline-flex items-center gap-1 text-xs font-bold uppercase tracking-wider text-[#E11D62] hover:text-[#BE124C]"
            >
              <span>Gestionar</span>
              <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          {lowStockProducts.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-10 text-center text-sm text-[#52525B]">
              <Package className="mb-2 h-6 w-6 text-[#E11D62]" />
              <p>Todo el inventario cuenta con existencias saludables.</p>
            </div>
          ) : (
            <ul className="divide-y divide-[#F4F4F5]">
              {lowStockProducts.slice(0, 6).map((product) => (
                <li
                  key={product.id}
                  className="flex items-center justify-between py-3"
                >
                  <div className="min-w-0 pr-3">
                    <p className="truncate text-sm font-semibold text-[#18181B]">
                      {product.name}
                    </p>
                    <p className="text-xs text-[#52525B]">{product.sku}</p>
                  </div>
                  <Badge variant={product.stock === 0 ? "danger" : "warning"}>
                    {product.stock} uds.
                  </Badge>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
