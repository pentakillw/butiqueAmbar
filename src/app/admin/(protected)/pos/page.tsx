import { Suspense } from "react";
import { PosTerminal } from "@/components/admin/pos-terminal";
import { resolvePaymentRuntimeMode } from "@/lib/payments/mp-config";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { PosRepository } from "@/repositories/pos.repository";
import { ProductRepository } from "@/repositories/product.repository";

export const dynamic = "force-dynamic";

export default async function AdminPosPage() {
  const supabase = await createSupabaseServerClient();
  const productRepository = new ProductRepository(supabase);
  const posRepository = new PosRepository(supabase);

  const [products, sales, shifts, movements] = await Promise.all([
    productRepository.findAllAdmin(),
    posRepository.findPosSalesWithDetails(),
    posRepository.findShifts(),
    posRepository.findCashMovements(),
  ]);

  return (
    <Suspense fallback={null}>
      <PosTerminal
        initialProducts={products}
        initialSales={sales}
        initialShifts={shifts}
        initialMovements={movements}
        paymentRuntimeMode={resolvePaymentRuntimeMode()}
      />
    </Suspense>
  );
}
