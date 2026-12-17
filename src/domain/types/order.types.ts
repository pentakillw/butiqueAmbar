import type { Product } from "@/domain/types/product.types";

export type ShippingMethod = "punto_de_venta" | "domicilio";

export type ShippingZone = "Cuautitlán" | "Cuautitlán Izcalli";

export type PaymentMethod = "efectivo" | "transferencia" | "tarjeta";

export type OrderStatus =
  | "Pendiente"
  | "Confirmado"
  | "Entregado"
  | "Cancelado";

export interface CartItem {
  readonly product: Product;
  readonly quantity: number;
}

export interface CheckoutCustomerData {
  readonly fullName: string;
  readonly email: string;
  readonly phone: string;
  readonly shippingMethod: ShippingMethod;
  readonly shippingZone?: ShippingZone | null;
  readonly shippingAddress?: string | null;
  readonly shippingReferences?: string | null;
  readonly paymentMethod: PaymentMethod;
  readonly notes?: string;
}

export interface OrderItem {
  readonly id: string;
  readonly order_id: string;
  readonly product_id: string | null;
  readonly product_name: string;
  readonly product_sku: string;
  readonly quantity: number;
  readonly unit_sale_price: number;
  readonly unit_cost_price: number;
  readonly unit_commission: number;
  readonly line_subtotal: number;
  readonly line_net_profit: number;
  readonly created_at: string;
}

export interface Order {
  readonly id: string;
  readonly folio: string;
  readonly customer_name: string;
  readonly customer_email: string;
  readonly customer_phone: string;
  readonly shipping_method: ShippingMethod;
  readonly shipping_zone: ShippingZone | null;
  readonly shipping_address: string | null;
  readonly shipping_references: string | null;
  readonly payment_method: PaymentMethod;
  readonly status: OrderStatus;
  readonly subtotal: number;
  readonly shipping_cost: number;
  readonly total_amount: number;
  readonly total_cost: number;
  readonly total_commission: number;
  readonly net_profit: number;
  readonly stock_deducted: boolean;
  readonly notes: string;
  readonly created_at: string;
  readonly updated_at: string;
}

export interface OrderWithItems extends Order {
  readonly order_items: readonly OrderItem[];
}

export interface CreateOrderResult {
  readonly orderId: string;
  readonly folio: string;
  readonly totalAmount: number;
  readonly whatsappUrl: string;
}

export interface DashboardFinancialMetrics {
  readonly currentInventoryInvestment: number;
  readonly historicalPurchasesTotal: number;
  readonly totalCapitalInvested: number;
  readonly estimatedInventorySaleValue: number;
  readonly projectedNetProfit: number;
  readonly projectedCommissions: number;
  readonly realizedRevenue: number;
  readonly realizedNetProfit: number;
  readonly realizedCommissions: number;
  readonly pendingOrdersCount: number;
  readonly totalUnitsInStock: number;
}
