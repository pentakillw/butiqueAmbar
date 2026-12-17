import { StaffBranchesManager } from "@/components/admin/staff-branches-manager";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { PosRepository } from "@/repositories/pos.repository";

export const dynamic = "force-dynamic";

export default async function AdminTeamPage() {
  const supabase = await createSupabaseServerClient();
  const posRepository = new PosRepository(supabase);

  const [branches, staff, auditLogs] = await Promise.all([
    posRepository.findBranches(),
    posRepository.findStaffMembers(),
    posRepository.findAuditLogs(),
  ]);

  return (
    <StaffBranchesManager
      initialBranches={branches}
      initialStaff={staff}
      initialAuditLogs={auditLogs}
    />
  );
}
