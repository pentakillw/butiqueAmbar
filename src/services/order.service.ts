import type {
  CartItem,
  CheckoutCustomerData,
  CreateOrderResult,
  Order,
  OrderStatus,
  OrderWithItems,
} from "@/domain/types/order.types";
import type { OrderRepository } from "@/repositories/order.repository";
import { WhatsAppOrderService } from "@/services/whatsapp-order.service";

export class OrderValidationError extends Error {
  public readonly fieldErrors: Partial<
    Record<keyof CheckoutCustomerData | "items", string>
  >;

  constructor(
    fieldErrors: Partial<Record<keyof CheckoutCustomerData | "items", string>>
  ) {
    super("Revisa los campos obligatorios del pedido antes de continuar.");
    this.name = "OrderValidationError";
    this.fieldErrors = fieldErrors;
  }
}

/**
 * Servicio de aplicación (DIP) que coordina validación de checkout,
 * persistencia atómica en Supabase y generación de enlace WhatsApp.
 */
export class OrderService {
  private readonly orderRepository: OrderRepository;
  private readonly whatsappService: WhatsAppOrderService;

  constructor(
    orderRepository: OrderRepository,
    whatsappService: WhatsAppOrderService = new WhatsAppOrderService()
  ) {
    this.orderRepository = orderRepository;
    this.whatsappService = whatsappService;
  }

  public async submitCustomerOrder(
    customer: CheckoutCustomerData,
    items: readonly CartItem[]
  ): Promise<CreateOrderResult> {
    const validation = this.whatsappService.validateCheckout(customer, items);
    if (!validation.isValid) {
      throw new OrderValidationError(validation.errors);
    }

    const created = await this.orderRepository.createOrderAtomic(
      customer,
      items
    );

    const whatsappUrl = this.whatsappService.buildStoreWhatsAppUrl({
      folio: created.folio,
      customer,
      items,
      totalAmount: created.totalAmount,
    });

    return {
      orderId: created.orderId,
      folio: created.folio,
      totalAmount: created.totalAmount,
      whatsappUrl,
    };
  }

  public async listOrders(): Promise<OrderWithItems[]> {
    return this.orderRepository.findAllWithItems();
  }

  public async changeOrderStatus(
    orderId: string,
    newStatus: OrderStatus
  ): Promise<Order> {
    return this.orderRepository.updateStatusAtomic(orderId, newStatus);
  }
}
