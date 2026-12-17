import { StorefrontShell } from "@/components/storefront/storefront-shell";
import type { Campaign } from "@/domain/types/campaign.types";
import type { Product } from "@/domain/types/product.types";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { CampaignRepository } from "@/repositories/campaign.repository";
import { ProductRepository } from "@/repositories/product.repository";

export const dynamic = "force-dynamic";

async function loadStorefrontData(): Promise<{
  campaigns: Campaign[];
  products: Product[];
}> {
  if (
    !process.env.NEXT_PUBLIC_SUPABASE_URL ||
    !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  ) {
    return { campaigns: [], products: [] };
  }

  try {
    const supabase = await createSupabaseServerClient();
    const campaignRepository = new CampaignRepository(supabase);
    const productRepository = new ProductRepository(supabase);

    const [campaigns, products] = await Promise.all([
      campaignRepository.findActive(),
      productRepository.findAllActive(),
    ]);

    return { campaigns, products };
  } catch {
    return { campaigns: [], products: [] };
  }
}

export default async function HomePage() {
  const { campaigns, products } = await loadStorefrontData();

  return (
    <StorefrontShell
      initialCampaigns={campaigns}
      initialProducts={products}
    />
  );
}
