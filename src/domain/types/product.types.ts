export type ProductCategory = "ropa" | "joyeria" | "perfumes" | "accesorios";

export type CommissionType = "percentage" | "fixed";

export interface Product {
  readonly id: string;
  readonly sku: string;
  readonly name: string;
  readonly description: string;
  readonly category: ProductCategory;
  readonly image_url: string | null;
  readonly cost_price: number;
  readonly sale_price: number;
  readonly commission_type: CommissionType;
  readonly commission_value: number;
  readonly stock: number;
  readonly size?: string | null;
  readonly color?: string | null;
  readonly promo_badge: string | null;
  readonly is_active: boolean;
  readonly created_at: string;
  readonly updated_at: string;
}

export interface CreateProductInput {
  readonly sku: string;
  readonly name: string;
  readonly description: string;
  readonly category: ProductCategory;
  readonly image_url?: string | null;
  readonly cost_price: number;
  readonly sale_price: number;
  readonly commission_type: CommissionType;
  readonly commission_value: number;
  readonly stock: number;
  readonly size?: string | null;
  readonly color?: string | null;
  readonly promo_badge?: string | null;
  readonly is_active?: boolean;
}

export interface UpdateProductInput {
  readonly sku?: string;
  readonly name?: string;
  readonly description?: string;
  readonly category?: ProductCategory;
  readonly image_url?: string | null;
  readonly cost_price?: number;
  readonly sale_price?: number;
  readonly commission_type?: CommissionType;
  readonly commission_value?: number;
  readonly stock?: number;
  readonly size?: string | null;
  readonly color?: string | null;
  readonly promo_badge?: string | null;
  readonly is_active?: boolean;
}

export interface ProductFinancialInput {
  readonly costPrice: number;
  readonly salePrice: number;
  readonly commissionType: CommissionType;
  readonly commissionValue: number;
}

export interface ProductFinancialBreakdown {
  readonly costPrice: number;
  readonly salePrice: number;
  readonly commissionAmount: number;
  readonly grossProfit: number;
  readonly netProfit: number;
  readonly netMarginPercent: number;
  readonly roiPercent: number;
  readonly isProfitable: boolean;
}
