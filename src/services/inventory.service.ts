import type { DashboardFinancialMetrics } from "@/domain/types/order.types";
import type {
  CreateProductInput,
  Product,
  UpdateProductInput,
} from "@/domain/types/product.types";
import type {
  CreateInventoryPurchaseInput,
  InventoryPurchase,
} from "@/domain/types/purchase.types";
import type { OrderRepository } from "@/repositories/order.repository";
import type { ProductRepository } from "@/repositories/product.repository";
import type { PurchaseRepository } from "@/repositories/purchase.repository";
import { FinancialCalculatorService } from "@/services/financial-calculator.service";

/**
 * Servicio de aplicación para la gestión integral de inventario,
 * compras de mercancía y cálculo consolidado de KPIs del dashboard.
 */
export class InventoryService {
  private readonly productRepository: ProductRepository;
  private readonly purchaseRepository: PurchaseRepository;
  private readonly orderRepository: OrderRepository;
  private readonly financialCalculator: FinancialCalculatorService;

  constructor(
    productRepository: ProductRepository,
    purchaseRepository: PurchaseRepository,
    orderRepository: OrderRepository,
    financialCalculator: FinancialCalculatorService = new FinancialCalculatorService()
  ) {
    this.productRepository = productRepository;
    this.purchaseRepository = purchaseRepository;
    this.orderRepository = orderRepository;
    this.financialCalculator = financialCalculator;
  }

  public async getDashboardMetrics(): Promise<DashboardFinancialMetrics> {
    const [products, purchases, orders] = await Promise.all([
      this.productRepository.findAllAdmin(),
      this.purchaseRepository.findAll(),
      this.orderRepository.findAllWithItems(),
    ]);

    return this.financialCalculator.calculateDashboardMetrics(
      products,
      purchases,
      orders
    );
  }

  public async saveProduct(
    input: CreateProductInput,
    imageFile?: File | null
  ): Promise<Product> {
    let imageUrl = input.image_url ?? null;
    if (imageFile) {
      imageUrl = await this.productRepository.uploadImage(imageFile);
    }

    return this.productRepository.create({
      ...input,
      image_url: imageUrl,
    });
  }

  public async updateProduct(
    id: string,
    input: UpdateProductInput,
    imageFile?: File | null
  ): Promise<Product> {
    let imageUrl = input.image_url;
    if (imageFile) {
      imageUrl = await this.productRepository.uploadImage(imageFile);
    }

    return this.productRepository.update(id, {
      ...input,
      ...(imageUrl !== undefined ? { image_url: imageUrl } : {}),
    });
  }

  public async recordPurchase(
    input: CreateInventoryPurchaseInput
  ): Promise<InventoryPurchase> {
    return this.purchaseRepository.registerPurchase(input);
  }
}
