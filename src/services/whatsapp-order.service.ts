import {
  ALLOWED_SHIPPING_ZONES,
  STORE_COVERAGE_NOTICE,
} from "@/domain/constants/store.constants";
import type {
  CartItem,
  CheckoutCustomerData,
  Order,
  PaymentMethod,
  ShippingMethod,
} from "@/domain/types/order.types";
import { FinancialCalculatorService } from "@/services/financial-calculator.service";

export interface CheckoutValidationResult {
  readonly isValid: boolean;
  readonly errors: Partial<Record<keyof CheckoutCustomerData | "items", string>>;
}

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_DIGITS_MIN = 10;

/**
 * Servicio POO encargado de validar el checkout de clientes y construir
 * enlaces profesionales a la API oficial de WhatsApp (https://wa.me/...).
 */
export class WhatsAppOrderService {
  private readonly storePhoneNumber: string;
  private readonly storeName: string;
  private readonly financialCalculator: FinancialCalculatorService;

  constructor(
    storePhoneNumber?: string,
    storeName?: string,
    financialCalculator: FinancialCalculatorService = new FinancialCalculatorService()
  ) {
    const rawNumber =
      storePhoneNumber ??
      process.env.NEXT_PUBLIC_WHATSAPP_STORE_NUMBER ??
      "525500000000";

    this.storePhoneNumber = this.sanitizePhoneNumber(rawNumber);
    this.storeName =
      storeName ?? process.env.NEXT_PUBLIC_STORE_NAME ?? "Boutique Ámbar";
    this.financialCalculator = financialCalculator;
  }

  public validateCheckout(
    customer: CheckoutCustomerData,
    items: readonly CartItem[]
  ): CheckoutValidationResult {
    const errors: Partial<Record<keyof CheckoutCustomerData | "items", string>> =
      {};

    if (items.length === 0) {
      errors.items = "Tu pedido está vacío. Agrega al menos un artículo.";
    }

    if (!customer.fullName.trim() || customer.fullName.trim().length < 3) {
      errors.fullName = "Ingresa tu nombre completo.";
    }

    if (!EMAIL_REGEX.test(customer.email.trim())) {
      errors.email = "Ingresa un correo electrónico válido.";
    }

    const phoneDigits = this.sanitizePhoneNumber(customer.phone);
    if (phoneDigits.length < PHONE_DIGITS_MIN) {
      errors.phone = "Ingresa un número de teléfono o WhatsApp de al menos 10 dígitos.";
    }

    if (customer.shippingMethod === "domicilio") {
      if (
        !customer.shippingZone ||
        !ALLOWED_SHIPPING_ZONES.includes(customer.shippingZone)
      ) {
        errors.shippingZone = `${STORE_COVERAGE_NOTICE}. Selecciona tu municipio.`;
      }

      if (
        !customer.shippingAddress ||
        customer.shippingAddress.trim().length < 8
      ) {
        errors.shippingAddress =
          "Ingresa tu dirección completa (calle, número, colonia y código postal).";
      }
    }

    return {
      isValid: Object.keys(errors).length === 0,
      errors,
    };
  }

  public buildOrderMessage(params: {
    readonly folio: string;
    readonly customer: CheckoutCustomerData;
    readonly items: readonly CartItem[];
    readonly totalAmount: number;
  }): string {
    const { folio, customer, items, totalAmount } = params;

    const itemLines = items.map((item) => {
      const lineTotal = item.product.sale_price * item.quantity;
      return `- ${item.quantity}x ${item.product.name} (${item.product.sku}) — ${this.financialCalculator.formatMXN(lineTotal)}`;
    });

    const shippingLines: string[] = [
      `Método de envío: ${this.formatShippingMethod(customer.shippingMethod)}`,
    ];

    if (customer.shippingMethod === "domicilio") {
      shippingLines.push(`Zona: ${customer.shippingZone ?? "No especificada"}`);
      shippingLines.push(
        `Dirección: ${customer.shippingAddress?.trim() ?? "No especificada"}`
      );
      if (customer.shippingReferences?.trim()) {
        shippingLines.push(`Referencias: ${customer.shippingReferences.trim()}`);
      }
    } else {
      shippingLines.push("Costo de envío: $0.00 MXN (Recoger en tienda)");
    }

    const sections: string[] = [
      `Hola ${this.storeName}, deseo confirmar mi pedido.`,
      "",
      `FOLIO: ${folio}`,
      "",
      "DATOS DEL CLIENTE",
      `Nombre: ${customer.fullName.trim()}`,
      `Correo: ${customer.email.trim()}`,
      `Teléfono: ${customer.phone.trim()}`,
      "",
      "ARTÍCULOS DEL PEDIDO",
      ...itemLines,
      "",
      `TOTAL A PAGAR: ${this.financialCalculator.formatMXN(totalAmount)}`,
      "",
      "ENTREGA Y PAGO",
      ...shippingLines,
      `Método de pago: ${this.formatPaymentMethod(customer.paymentMethod)}`,
    ];

    if (customer.notes?.trim()) {
      sections.push("", `Notas adicionales: ${customer.notes.trim()}`);
    }

    sections.push("", "Quedo atenta a la confirmación. Gracias.");

    return sections.join("\n");
  }

  public buildStoreWhatsAppUrl(params: {
    readonly folio: string;
    readonly customer: CheckoutCustomerData;
    readonly items: readonly CartItem[];
    readonly totalAmount: number;
  }): string {
    const message = this.buildOrderMessage(params);
    return `https://wa.me/${this.storePhoneNumber}?text=${encodeURIComponent(message)}`;
  }

  public buildCustomerFollowUpUrl(order: Order): string {
    const sanitizedCustomerPhone = this.normalizeMexicanPhone(
      order.customer_phone
    );
    const message = [
      `Hola ${order.customer_name}, te escribimos de ${this.storeName} respecto a tu pedido con folio ${order.folio}.`,
      `Estado actual: ${order.status}.`,
      `Total: ${this.financialCalculator.formatMXN(Number(order.total_amount))}.`,
    ].join("\n");

    return `https://wa.me/${sanitizedCustomerPhone}?text=${encodeURIComponent(message)}`;
  }

  private sanitizePhoneNumber(phone: string): string {
    return phone.replace(/\D/g, "");
  }

  private normalizeMexicanPhone(phone: string): string {
    const digits = this.sanitizePhoneNumber(phone);
    if (digits.length === 10) {
      return `52${digits}`;
    }
    return digits;
  }

  private formatShippingMethod(method: ShippingMethod): string {
    return method === "punto_de_venta"
      ? "Punto de venta (Recoger en tienda)"
      : "Envío a domicilio (Cuautitlán / Cuautitlán Izcalli)";
  }

  private formatPaymentMethod(method: PaymentMethod): string {
    switch (method) {
      case "efectivo":
        return "Efectivo";
      case "transferencia":
        return "Transferencia bancaria";
      case "tarjeta":
        return "Tarjeta (terminal contra entrega / punto de venta)";
    }
  }
}

export const whatsappOrderService = new WhatsAppOrderService();
