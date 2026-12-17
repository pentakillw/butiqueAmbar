import { PurchasesManager } from "@/components/admin/purchases-manager";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { ProductRepository } from "@/repositories/product.repository";
import { PurchaseRepository } from "@/repositories/purchase.repository";

export const dynamic = "force-dynamic";

export default async function AdminPurchasesPage() {
  const supabase = await createSupabaseServerClient();
  const purchaseRepository = new PurchaseRepository(supabase);
  const productRepository = new ProductRepository(supabase);

  const [purchases, products] = await Promise.all([
    purchaseRepository.findAll(),
    productRepository.findAllAdmin(),
  ]);

  return <PurchasesManager initialPurchases={purchases} products={products} />;
}
