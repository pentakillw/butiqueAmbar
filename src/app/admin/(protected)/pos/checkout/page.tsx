import { UnifiedPosCheckout } from "@/components/admin/pos-checkout/unified-pos-checkout";
import type { PosOrder } from "@/domain/types/pos-checkout.types";
import { resolvePaymentRuntimeMode } from "@/lib/payments/mp-config";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { ProductRepository } from "@/repositories/product.repository";

export const dynamic = "force-dynamic";

export default async function AdminPosCheckoutPage() {
  const supabase = await createSupabaseServerClient();
  const productRepository = new ProductRepository(supabase);

  const products = await productRepository.findAllAdmin();

  // Cargar últimos tickets si la migración `pos_orders` ya fue ejecutada
  let recentOrders: PosOrder[] = [];
  try {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { data } = await (supabase as any)
      .from("pos_orders")
      .select("*")
      .eq("status", "paid")
      .order("created_at", { ascending: false })
      .limit(10);
    if (Array.isArray(data)) {
      recentOrders = data as PosOrder[];
    }
  } catch {
    recentOrders = [];
  }

  return (
    <UnifiedPosCheckout
      initialProducts={products}
      initialRecentOrders={recentOrders}
      paymentRuntimeMode={resolvePaymentRuntimeMode()}
    />
  );
}
