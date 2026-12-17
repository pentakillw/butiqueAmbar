import type { ProductCategory } from "@/domain/types/product.types";

export interface Campaign {
  readonly id: string;
  readonly title: string;
  readonly subtitle: string;
  readonly description: string;
  readonly discount_label: string;
  readonly image_url: string;
  readonly target_category: ProductCategory | null;
  readonly is_active: boolean;
  readonly display_order: number;
  readonly starts_at: string | null;
  readonly ends_at: string | null;
  readonly created_at: string;
  readonly updated_at: string;
}

export interface CreateCampaignInput {
  readonly title: string;
  readonly subtitle?: string;
  readonly description?: string;
  readonly discount_label?: string;
  readonly image_url: string;
  readonly target_category?: ProductCategory | null;
  readonly is_active?: boolean;
  readonly display_order?: number;
  readonly starts_at?: string | null;
  readonly ends_at?: string | null;
}

export interface UpdateCampaignInput {
  readonly title?: string;
  readonly subtitle?: string;
  readonly description?: string;
  readonly discount_label?: string;
  readonly image_url?: string;
  readonly target_category?: ProductCategory | null;
  readonly is_active?: boolean;
  readonly display_order?: number;
  readonly starts_at?: string | null;
  readonly ends_at?: string | null;
}
