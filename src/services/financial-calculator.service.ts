import type {
  DashboardFinancialMetrics,
  Order,
} from "@/domain/types/order.types";
import type {
  CommissionType,
  Product,
  ProductFinancialBreakdown,
  ProductFinancialInput,
} from "@/domain/types/product.types";
import type { InventoryPurchase } from "@/domain/types/purchase.types";

/**
 * Servicio POO encargado de toda la matemática financiera de Boutique Ámbar.
 * Aplica SRP (Single Responsibility Principle) y se comparte entre:
 *  - Vista en vivo del formulario de inventario (/admin/inventario)
 *  - Dashboard financiero de métricas KPI (/admin)
 *  - Cálculos de costo promedio ponderado al registrar compras (/admin/compras)
 */
export class FinancialCalculatorService {
  private readonly currencyFormatter: Intl.NumberFormat;

  constructor(locale = "es-MX", currency = "MXN") {
    this.currencyFormatter = new Intl.NumberFormat(locale, {
      style: "currency",
      currency,
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
  }

  public roundCurrency(amount: number): number {
    if (!Number.isFinite(amount)) {
      return 0;
    }
    return Math.round((amount + Number.EPSILON) * 100) / 100;
  }

  public formatMXN(amount: number): string {
    return this.currencyFormatter.format(this.roundCurrency(amount));
  }

  public calculateCommission(
    salePrice: number,
    commissionType: CommissionType,
    commissionValue: number
  ): number {
    const safeSalePrice = Math.max(0, Number.isFinite(salePrice) ? salePrice : 0);
    const safeValue = Math.max(
      0,
      Number.isFinite(commissionValue) ? commissionValue : 0
    );

    if (commissionType === "percentage") {
      return this.roundCurrency((safeSalePrice * safeValue) / 100);
    }

    return this.roundCurrency(safeValue);
  }

  public calculateProductBreakdown(
    input: ProductFinancialInput
  ): ProductFinancialBreakdown {
    const costPrice = this.roundCurrency(Math.max(0, input.costPrice));
    const salePrice = this.roundCurrency(Math.max(0, input.salePrice));
    const commissionAmount = this.calculateCommission(
      salePrice,
      input.commissionType,
      input.commissionValue
    );

    const grossProfit = this.roundCurrency(salePrice - costPrice);
    const netProfit = this.roundCurrency(salePrice - costPrice - commissionAmount);

    const netMarginPercent =
      salePrice > 0 ? this.roundCurrency((netProfit / salePrice) * 100) : 0;

    const roiPercent =
      costPrice > 0 ? this.roundCurrency((netProfit / costPrice) * 100) : 0;

    return {
      costPrice,
      salePrice,
      commissionAmount,
      grossProfit,
      netProfit,
      netMarginPercent,
      roiPercent,
      isProfitable: netProfit > 0,
    };
  }

  public calculateWeightedAverageCost(
    currentStock: number,
    currentUnitCost: number,
    addedQuantity: number,
    totalPurchaseAmount: number
  ): number {
    const safeCurrentStock = Math.max(0, currentStock);
    const safeCurrentCost = Math.max(0, currentUnitCost);
    const safeAddedQty = Math.max(0, addedQuantity);
    const safeTotalPurchase = Math.max(0, totalPurchaseAmount);

    const totalUnits = safeCurrentStock + safeAddedQty;
    if (totalUnits <= 0) {
      return 0;
    }

    const totalValue =
      safeCurrentStock * safeCurrentCost + safeTotalPurchase;
    return this.roundCurrency(totalValue / totalUnits);
  }

  public calculateDashboardMetrics(
    products: readonly Product[],
    purchases: readonly InventoryPurchase[],
    orders: readonly Order[]
  ): DashboardFinancialMetrics {
    let currentInventoryInvestment = 0;
    let estimatedInventorySaleValue = 0;
    let projectedNetProfit = 0;
    let projectedCommissions = 0;
    let totalUnitsInStock = 0;

    for (const product of products) {
      if (product.stock <= 0) {
        continue;
      }

      const breakdown = this.calculateProductBreakdown({
        costPrice: Number(product.cost_price),
        salePrice: Number(product.sale_price),
        commissionType: product.commission_type,
        commissionValue: Number(product.commission_value),
      });

      totalUnitsInStock += product.stock;
      currentInventoryInvestment += breakdown.costPrice * product.stock;
      estimatedInventorySaleValue += breakdown.salePrice * product.stock;
      projectedCommissions += breakdown.commissionAmount * product.stock;
      projectedNetProfit += breakdown.netProfit * product.stock;
    }

    const historicalPurchasesTotal = purchases.reduce(
      (acc, purchase) => acc + Number(purchase.total_amount),
      0
    );

    let realizedRevenue = 0;
    let realizedNetProfit = 0;
    let realizedCommissions = 0;
    let pendingOrdersCount = 0;

    for (const order of orders) {
      if (order.status === "Pendiente") {
        pendingOrdersCount += 1;
      }

      if (order.status === "Confirmado" || order.status === "Entregado") {
        realizedRevenue += Number(order.total_amount);
        realizedNetProfit += Number(order.net_profit);
        realizedCommissions += Number(order.total_commission);
      }
    }

    const roundedInventoryInvestment = this.roundCurrency(
      currentInventoryInvestment
    );
    const roundedHistoricalPurchases = this.roundCurrency(
      historicalPurchasesTotal
    );

    return {
      currentInventoryInvestment: roundedInventoryInvestment,
      historicalPurchasesTotal: roundedHistoricalPurchases,
      totalCapitalInvested: this.roundCurrency(
        roundedInventoryInvestment + roundedHistoricalPurchases
      ),
      estimatedInventorySaleValue: this.roundCurrency(
        estimatedInventorySaleValue
      ),
      projectedNetProfit: this.roundCurrency(projectedNetProfit),
      projectedCommissions: this.roundCurrency(projectedCommissions),
      realizedRevenue: this.roundCurrency(realizedRevenue),
      realizedNetProfit: this.roundCurrency(realizedNetProfit),
      realizedCommissions: this.roundCurrency(realizedCommissions),
      pendingOrdersCount,
      totalUnitsInStock,
    };
  }
}

export const financialCalculatorService = new FinancialCalculatorService();
