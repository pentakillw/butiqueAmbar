import { FinanceStatementsView } from "@/components/admin/finance-statements-view";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { OrderRepository } from "@/repositories/order.repository";
import { PosRepository } from "@/repositories/pos.repository";
import { ProductRepository } from "@/repositories/product.repository";

export const dynamic = "force-dynamic";

export default async function AdminFinancesPage() {
  const supabase = await createSupabaseServerClient();
  const productRepository = new ProductRepository(supabase);
  const orderRepository = new OrderRepository(supabase);
  const posRepository = new PosRepository(supabase);

  const [products, orders, posSales, cashMovements] = await Promise.all([
    productRepository.findAllAdmin(),
    orderRepository.findAllWithItems(),
    posRepository.findPosSalesWithDetails(),
    posRepository.findCashMovements(),
  ]);

  return (
    <FinanceStatementsView
      products={products}
      orders={orders}
      posSales={posSales}
      cashMovements={cashMovements}
    />
  );
}
