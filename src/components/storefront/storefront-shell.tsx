"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { AtelierJourneyParallax } from "@/components/storefront/atelier-journey-parallax";
import { CampaignCarousel } from "@/components/storefront/campaign-carousel";
import { CartProvider } from "@/components/storefront/cart-context";
import { CartDrawer } from "@/components/storefront/cart-drawer";
import { CategoryShowcaseParallax } from "@/components/storefront/category-showcase-parallax";
import { EditorialStoryParallax } from "@/components/storefront/editorial-story-parallax";
import { HeroParallax } from "@/components/storefront/hero-parallax";
import { MobileCartBar } from "@/components/storefront/mobile-cart-bar";
import { ProductCatalog } from "@/components/storefront/product-catalog";
import { ScrollProgressBar } from "@/components/storefront/scroll-progress-bar";
import { StorefrontFooter } from "@/components/storefront/storefront-footer";
import { StorefrontNavbar } from "@/components/storefront/storefront-navbar";
import type { Campaign } from "@/domain/types/campaign.types";
import type { Product, ProductCategory } from "@/domain/types/product.types";

interface StorefrontShellProps {
  readonly initialCampaigns: readonly Campaign[];
  readonly initialProducts: readonly Product[];
}

export function StorefrontShell({
  initialCampaigns,
  initialProducts,
}: StorefrontShellProps) {
  const router = useRouter();
  const [selectedCategory, setSelectedCategory] = useState<
    ProductCategory | "todas"
  >("todas");

  return (
    <CartProvider>
      <div className="min-h-screen bg-[#FFFFFF]">
        <ScrollProgressBar />
        <StorefrontNavbar />

        <main>
          <HeroParallax />
          <CategoryShowcaseParallax onSelectCategory={setSelectedCategory} />
          <EditorialStoryParallax />
          <CampaignCarousel
            campaigns={initialCampaigns}
            onSelectCategory={setSelectedCategory}
          />
          <AtelierJourneyParallax />
          <ProductCatalog
            products={initialProducts}
            selectedCategory={selectedCategory}
            onSelectCategory={setSelectedCategory}
          />
        </main>

        <StorefrontFooter />

        <MobileCartBar />
        <CartDrawer onOrderCompleted={() => router.refresh()} />
      </div>
    </CartProvider>
  );
}
