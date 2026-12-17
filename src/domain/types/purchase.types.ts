export interface InventoryPurchase {
  readonly id: string;
  readonly supplier_name: string;
  readonly purchase_date: string;
  readonly total_amount: number;
  readonly quantity: number | null;
  readonly unit_cost: number | null;
  readonly product_id: string | null;
  readonly notes: string;
  readonly created_at: string;
}

export interface CreateInventoryPurchaseInput {
  readonly supplier_name: string;
  readonly purchase_date: string;
  readonly total_amount: number;
  readonly quantity?: number | null;
  readonly product_id?: string | null;
  readonly notes?: string;
}

export interface InventoryPurchaseWithProduct extends InventoryPurchase {
  readonly product?: {
    readonly id: string;
    readonly name: string;
    readonly sku: string;
  } | null;
}
