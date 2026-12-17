import type { ProductCategory } from "@/domain/types/product.types";
import type {
  OrderStatus,
  PaymentMethod,
  ShippingMethod,
  ShippingZone,
} from "@/domain/types/order.types";

export const PRODUCT_CATEGORIES: readonly {
  readonly value: ProductCategory;
  readonly label: string;
  readonly description: string;
  readonly imagePath: string;
}[] = [
  {
    value: "ropa",
    label: "Ropa",
    description: "Prendas fluidas en lino, seda y tonos tierra atemporales.",
    imagePath: "/images/cat-ropa.webp",
  },
  {
    value: "joyeria",
    label: "Joyería",
    description: "Piezas en chapa de oro de diseño minimalista y luminoso.",
    imagePath: "/images/cat-joyeria.webp",
  },
  {
    value: "perfumes",
    label: "Perfumes",
    description: "Fragancias femeninas con notas cálidas, florales y ambarinas.",
    imagePath: "/images/cat-perfumes.webp",
  },
  {
    value: "accesorios",
    label: "Accesorios",
    description: "Bolsos, mascadas y detalles curados para elevar cada look.",
    imagePath: "/images/cat-accesorios.webp",
  },
] as const;

export const SHIPPING_METHODS: readonly {
  readonly value: ShippingMethod;
  readonly label: string;
  readonly helperText: string;
}[] = [
  {
    value: "punto_de_venta",
    label: "Punto de venta",
    helperText: "Recoger directamente en tienda — Costo $0.",
  },
  {
    value: "domicilio",
    label: "Enviar a domicilio",
    helperText: "Cobertura exclusiva en Cuautitlán y Cuautitlán Izcalli.",
  },
] as const;

export const ALLOWED_SHIPPING_ZONES: readonly ShippingZone[] = [
  "Cuautitlán",
  "Cuautitlán Izcalli",
] as const;

export const PAYMENT_METHODS: readonly {
  readonly value: PaymentMethod;
  readonly label: string;
  readonly helperText: string;
}[] = [
  {
    value: "efectivo",
    label: "Efectivo",
    helperText: "Pago en efectivo al recibir o recoger en tienda.",
  },
  {
    value: "transferencia",
    label: "Transferencia",
    helperText: "Transferencia bancaria SPEI al confirmar por WhatsApp.",
  },
  {
    value: "tarjeta",
    label: "Tarjeta",
    helperText: "Terminal bancaria contra entrega o en punto de venta.",
  },
] as const;

export const ORDER_STATUSES: readonly OrderStatus[] = [
  "Pendiente",
  "Confirmado",
  "Entregado",
  "Cancelado",
] as const;

export const STORAGE_BUCKETS = {
  PRODUCTS: "products",
  CAMPAIGNS: "campaigns",
} as const;

export const STORE_COVERAGE_NOTICE =
  "Cobertura exclusiva en Cuautitlán y Cuautitlán Izcalli";
