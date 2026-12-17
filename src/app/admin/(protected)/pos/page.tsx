import { PosTerminal } from "@/components/admin/pos-terminal";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { PosRepository } from "@/repositories/pos.repository";
import { ProductRepository } from "@/repositories/product.repository";

export const dynamic = "force-dynamic";

export default async function AdminPosPage() {
  const supabase = await createSupabaseServerClient();
  const productRepository = new ProductRepository(supabase);
  const posRepository = new PosRepository(supabase);

  const [products, sales, shifts] = await Promise.all([
    productRepository.findAllAdmin(),
    posRepository.findPosSalesWithDetails(),
    posRepository.findShifts(),
  ]);

  const openShift = shifts.find((shift) => shift.status === "abierto") ?? null;

  return (
    <PosTerminal
      initialProducts={products}
      initialSales={sales}
      openShift={openShift}
    />
  );
}
