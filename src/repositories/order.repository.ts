import type {
  CartItem,
  CheckoutCustomerData,
  Order,
  OrderStatus,
  OrderWithItems,
} from "@/domain/types/order.types";
import { BaseRepository, RepositoryError } from "@/repositories/base.repository";

export interface CreatedOrderRpcRow {
  readonly orderId: string;
  readonly folio: string;
  readonly totalAmount: number;
}

export class OrderRepository extends BaseRepository {
  public async findAllWithItems(): Promise<OrderWithItems[]> {
    const { data, error } = await this.supabase
      .from("orders")
      .select(
        `
        *,
        order_items (*)
      `
      )
      .order("created_at", { ascending: false });

    if (error) {
      this.handleError(error, "No se pudieron consultar los pedidos");
    }

    return (data ?? []) as OrderWithItems[];
  }

  public async createOrderAtomic(
    customer: CheckoutCustomerData,
    items: readonly CartItem[]
  ): Promise<CreatedOrderRpcRow> {
    const serializedItems = items.map((item) => ({
      product_id: item.product.id,
      quantity: item.quantity,
    }));

    const { data, error } = await this.supabase.rpc("create_order_with_items", {
      p_customer_name: customer.fullName.trim(),
      p_customer_email: customer.email.trim(),
      p_customer_phone: customer.phone.trim(),
      p_shipping_method: customer.shippingMethod,
      p_shipping_zone:
        customer.shippingMethod === "domicilio"
          ? (customer.shippingZone ?? null)
          : null,
      p_shipping_address:
        customer.shippingMethod === "domicilio"
          ? (customer.shippingAddress?.trim() ?? null)
          : null,
      p_shipping_references:
        customer.shippingMethod === "domicilio"
          ? (customer.shippingReferences?.trim() ?? null)
          : null,
      p_payment_method: customer.paymentMethod,
      p_items: serializedItems,
      p_notes: customer.notes?.trim() ?? "",
    });

    if (error) {
      this.handleError(error, "No se pudo registrar el pedido");
    }

    const row = data?.[0];
    if (!row) {
      throw new RepositoryError(
        "La función de creación de pedido no devolvió un folio válido."
      );
    }

    return {
      orderId: row.order_id,
      folio: row.folio,
      totalAmount: Number(row.total_amount),
    };
  }

  public async updateStatusAtomic(
    orderId: string,
    newStatus: OrderStatus
  ): Promise<Order> {
    const { data, error } = await this.supabase.rpc("update_order_status", {
      p_order_id: orderId,
      p_new_status: newStatus,
    });

    if (error) {
      this.handleError(error, "No se pudo actualizar el estado del pedido");
    }

    return data;
  }
}
