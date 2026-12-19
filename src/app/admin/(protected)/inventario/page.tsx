import { Suspense } from "react";
import { InventoryManager } from "@/components/admin/inventory-manager";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { ProductRepository } from "@/repositories/product.repository";

export const dynamic = "force-dynamic";

export default async function AdminInventoryPage() {
  const supabase = await createSupabaseServerClient();
  const productRepository = new ProductRepository(supabase);
  const products = await productRepository.findAllAdmin();

  return (
    <Suspense fallback={null}>
      <InventoryManager initialProducts={products} />
    </Suspense>
  );
}
