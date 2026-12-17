import type { Order } from "@/domain/types/order.types";
import type {
  BalanceSheetSummary,
  CashMovement,
  CashMovementCategory,
  FinancePeriod,
  IncomeStatementSummary,
  PosSale,
} from "@/domain/types/pos.types";
import type { Product } from "@/domain/types/product.types";
import { FinancialCalculatorService } from "@/services/financial-calculator.service";

export const CASH_MOVEMENT_CATEGORY_LABELS: Record<
  CashMovementCategory,
  string
> = {
  pago_servicios: "Pago de servicios (luz, agua, internet)",
  renta: "Renta del local",
  proveedores: "Pago a proveedores",
  insumos: "Insumos, bolsas y limpieza",
  retiro_efectivo: "Retiro de efectivo (dueño)",
  otro: "Otros gastos",
};

/**
 * Servicio POO que construye el Estado de Resultados y el Balance General
 * simplificado a partir de ventas web, ventas POS, apartados, inventario y gastos.
 */
export class FinanceStatementService {
  private readonly calculator: FinancialCalculatorService;

  constructor(
    calculator: FinancialCalculatorService = new FinancialCalculatorService()
  ) {
    this.calculator = calculator;
  }

  public isWithinPeriod(isoDate: string, period: FinancePeriod): boolean {
    if (period === "all") {
      return true;
    }

    const date = new Date(isoDate);
    const now = new Date();

    if (period === "today") {
      return (
        date.getFullYear() === now.getFullYear() &&
        date.getMonth() === now.getMonth() &&
        date.getDate() === now.getDate()
      );
    }

    if (period === "week") {
      const sevenDaysAgo = new Date(now);
      sevenDaysAgo.setDate(now.getDate() - 7);
      return date >= sevenDaysAgo;
    }

    if (period === "month") {
      return (
        date.getFullYear() === now.getFullYear() &&
        date.getMonth() === now.getMonth()
      );
    }

    return date.getFullYear() === now.getFullYear();
  }

  public buildIncomeStatement(params: {
    readonly orders: readonly Order[];
    readonly posSales: readonly PosSale[];
    readonly cashMovements: readonly CashMovement[];
    readonly period: FinancePeriod;
  }): IncomeStatementSummary {
    const { orders, posSales, cashMovements, period } = params;

    let webSalesRevenue = 0;
    let posSalesRevenue = 0;
    let costOfGoodsSold = 0;
    let commissionsExpense = 0;

    for (const order of orders) {
      if (
        (order.status === "Confirmado" || order.status === "Entregado") &&
        this.isWithinPeriod(order.created_at, period)
      ) {
        webSalesRevenue += Number(order.total_amount);
        costOfGoodsSold += Number(order.total_cost);
        commissionsExpense += Number(order.total_commission);
      }
    }

    for (const sale of posSales) {
      if (
        sale.status !== "Cancelada" &&
        this.isWithinPeriod(sale.created_at, period)
      ) {
        // Se cuenta el monto efectivamente cobrado (en contado es 100%, en apartado lo abonado)
        posSalesRevenue += Number(sale.amount_paid);
        // Costo proporcional al porcentaje cobrado para no distorsionar la utilidad
        const ratio =
          Number(sale.total_amount) > 0
            ? Number(sale.amount_paid) / Number(sale.total_amount)
            : 1;
        costOfGoodsSold += Number(sale.total_cost) * ratio;
        commissionsExpense += Number(sale.total_commission) * ratio;
      }
    }

    const expensesByCategory: Record<CashMovementCategory, number> = {
      pago_servicios: 0,
      renta: 0,
      proveedores: 0,
      insumos: 0,
      retiro_efectivo: 0,
      otro: 0,
    };

    let operatingExpenses = 0;
    for (const movement of cashMovements) {
      if (
        movement.movement_type === "salida" &&
        this.isWithinPeriod(movement.created_at, period)
      ) {
        const amount = Number(movement.amount);
        expensesByCategory[movement.category] += amount;
        // Los retiros del dueño no son gasto operativo del negocio; el resto sí
        if (movement.category !== "retiro_efectivo") {
          operatingExpenses += amount;
        }
      }
    }

    const totalRevenue = this.calculator.roundCurrency(
      webSalesRevenue + posSalesRevenue
    );
    const roundedCogs = this.calculator.roundCurrency(costOfGoodsSold);
    const grossProfit = this.calculator.roundCurrency(
      totalRevenue - roundedCogs
    );
    const grossMarginPercent =
      totalRevenue > 0
        ? this.calculator.roundCurrency((grossProfit / totalRevenue) * 100)
        : 0;

    const roundedExpenses = this.calculator.roundCurrency(operatingExpenses);
    const roundedCommissions =
      this.calculator.roundCurrency(commissionsExpense);
    const netIncome = this.calculator.roundCurrency(
      grossProfit - roundedExpenses - roundedCommissions
    );
    const netMarginPercent =
      totalRevenue > 0
        ? this.calculator.roundCurrency((netIncome / totalRevenue) * 100)
        : 0;

    return {
      webSalesRevenue: this.calculator.roundCurrency(webSalesRevenue),
      posSalesRevenue: this.calculator.roundCurrency(posSalesRevenue),
      totalRevenue,
      costOfGoodsSold: roundedCogs,
      grossProfit,
      grossMarginPercent,
      operatingExpenses: roundedExpenses,
      commissionsExpense: roundedCommissions,
      netIncome,
      netMarginPercent,
      expensesByCategory,
    };
  }

  public buildBalanceSheet(params: {
    readonly products: readonly Product[];
    readonly orders: readonly Order[];
    readonly posSales: readonly PosSale[];
    readonly cashMovements: readonly CashMovement[];
  }): BalanceSheetSummary {
    const { products, orders, posSales, cashMovements } = params;

    // 1. Inventario actual al costo de inversión
    const inventoryAssetValue = this.calculator.roundCurrency(
      products.reduce(
        (acc, product) =>
          acc + Math.max(0, product.stock) * Number(product.cost_price),
        0
      )
    );

    // 2. Cuentas por cobrar (saldos pendientes de apartados activos)
    const accountsReceivableLayaways = this.calculator.roundCurrency(
      posSales
        .filter((sale) => sale.status === "Apartado")
        .reduce((acc, sale) => acc + Number(sale.balance_due), 0)
    );

    // 3. Efectivo y bancos acumulados (ingresos cobrados - salidas registradas)
    const webCashIn = orders
      .filter((o) => o.status === "Confirmado" || o.status === "Entregado")
      .reduce((acc, o) => acc + Number(o.total_amount), 0);

    const posCashIn = posSales
      .filter((s) => s.status !== "Cancelada")
      .reduce((acc, s) => acc + Number(s.amount_paid), 0);

    const cashOut = cashMovements
      .filter((m) => m.movement_type === "salida")
      .reduce((acc, m) => acc + Number(m.amount), 0);

    const cashInExtra = cashMovements
      .filter((m) => m.movement_type === "ingreso")
      .reduce((acc, m) => acc + Number(m.amount), 0);

    const cashAndBankBalance = this.calculator.roundCurrency(
      webCashIn + posCashIn + cashInExtra - cashOut
    );

    const totalAssets = this.calculator.roundCurrency(
      Math.max(0, cashAndBankBalance) +
        inventoryAssetValue +
        accountsReceivableLayaways
    );

    // Pasivos: comisiones acumuladas por liquidar de pedidos/ventas activas
    const webCommissions = orders
      .filter((o) => o.status === "Confirmado" || o.status === "Entregado")
      .reduce((acc, o) => acc + Number(o.total_commission), 0);

    const posCommissions = posSales
      .filter((s) => s.status !== "Cancelada")
      .reduce((acc, s) => acc + Number(s.total_commission), 0);

    const pendingCommissionsLiability = this.calculator.roundCurrency(
      webCommissions + posCommissions
    );

    const totalLiabilities = pendingCommissionsLiability;
    const ownerEquity = this.calculator.roundCurrency(
      totalAssets - totalLiabilities
    );

    return {
      cashAndBankBalance,
      inventoryAssetValue,
      accountsReceivableLayaways,
      totalAssets,
      pendingCommissionsLiability,
      totalLiabilities,
      ownerEquity,
    };
  }
}

export const financeStatementService = new FinanceStatementService();
