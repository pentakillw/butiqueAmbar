import { OrdersManager } from "@/components/admin/orders-manager";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { OrderRepository } from "@/repositories/order.repository";

export const dynamic = "force-dynamic";

export default async function AdminOrdersPage() {
  const supabase = await createSupabaseServerClient();
  const orderRepository = new OrderRepository(supabase);
  const orders = await orderRepository.findAllWithItems();

  return <OrdersManager initialOrders={orders} />;
}
