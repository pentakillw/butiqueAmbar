import { CashRegisterManager } from "@/components/admin/cash-register-manager";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { PosRepository } from "@/repositories/pos.repository";

export const dynamic = "force-dynamic";

export default async function AdminCashRegisterPage() {
  const supabase = await createSupabaseServerClient();
  const posRepository = new PosRepository(supabase);

  const [shifts, movements, sales] = await Promise.all([
    posRepository.findShifts(),
    posRepository.findCashMovements(),
    posRepository.findPosSalesWithDetails(),
  ]);

  return (
    <CashRegisterManager
      initialShifts={shifts}
      initialMovements={movements}
      initialSales={sales}
    />
  );
}
