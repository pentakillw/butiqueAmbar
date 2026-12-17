import type {
  CreateInventoryPurchaseInput,
  InventoryPurchase,
  InventoryPurchaseWithProduct,
} from "@/domain/types/purchase.types";
import { BaseRepository } from "@/repositories/base.repository";

export class PurchaseRepository extends BaseRepository {
  public async findAll(): Promise<InventoryPurchaseWithProduct[]> {
    const { data, error } = await this.supabase
      .from("inventory_purchases")
      .select(
        `
        *,
        product:products (
          id,
          name,
          sku
        )
      `
      )
      .order("purchase_date", { ascending: false })
      .order("created_at", { ascending: false });

    if (error) {
      this.handleError(error, "No se pudo consultar el historial de compras");
    }

    return (data ?? []) as InventoryPurchaseWithProduct[];
  }

  public async registerPurchase(
    input: CreateInventoryPurchaseInput
  ): Promise<InventoryPurchase> {
    const { data, error } = await this.supabase.rpc(
      "register_inventory_purchase",
      {
        p_supplier_name: input.supplier_name.trim(),
        p_purchase_date: input.purchase_date,
        p_total_amount: input.total_amount,
        p_quantity: input.quantity ?? null,
        p_product_id: input.product_id ?? null,
        p_notes: input.notes?.trim() ?? "",
      }
    );

    if (error) {
      this.handleError(error, "No se pudo registrar la compra de mercancía");
    }

    return data;
  }

  public async delete(id: string): Promise<void> {
    const { error } = await this.supabase
      .from("inventory_purchases")
      .delete()
      .eq("id", id);

    if (error) {
      this.handleError(error, "No se pudo eliminar el registro de compra");
    }
  }
}
