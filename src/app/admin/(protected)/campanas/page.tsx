import { CampaignsManager } from "@/components/admin/campaigns-manager";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { CampaignRepository } from "@/repositories/campaign.repository";

export const dynamic = "force-dynamic";

export default async function AdminCampaignsPage() {
  const supabase = await createSupabaseServerClient();
  const campaignRepository = new CampaignRepository(supabase);
  const campaigns = await campaignRepository.findAllAdmin();

  return <CampaignsManager initialCampaigns={campaigns} />;
}
