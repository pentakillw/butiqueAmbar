import type { PaymentMethod } from "@/domain/types/order.types";

export type StaffRole = "admin" | "gerente" | "cajero";

export type CashShiftStatus = "abierto" | "cerrado";

export type PosSaleType = "contado" | "apartado";

export type PosSaleStatus = "Completada" | "Apartado" | "Cancelada";

export type CashMovementType = "salida" | "ingreso";

export type CashMovementCategory =
  | "pago_servicios"
  | "renta"
  | "proveedores"
  | "insumos"
  | "retiro_efectivo"
  | "otro";

export interface Branch {
  readonly id: string;
  readonly name: string;
  readonly address: string;
  readonly phone: string;
  readonly default_layaway_percent: number;
  readonly layaway_days_limit: number;
  readonly is_active: boolean;
  readonly created_at: string;
  readonly updated_at: string;
}

export interface StaffMember {
  readonly id: string;
  readonly full_name: string;
  readonly role: StaffRole;
  readonly branch_id: string | null;
  readonly avatar_url: string | null;
  readonly pin_code: string;
  readonly can_view_finances: boolean;
  readonly can_cancel_sales: boolean;
  readonly can_manage_inventory: boolean;
  readonly can_manage_expenses: boolean;
  readonly can_manage_staff: boolean;
  readonly can_close_shift: boolean;
  readonly is_active: boolean;
  readonly created_at: string;
  readonly updated_at: string;
}

export interface CashShift {
  readonly id: string;
  readonly branch_id: string | null;
  readonly staff_id: string | null;
  readonly staff_name: string;
  readonly status: CashShiftStatus;
  readonly opening_cash: number;
  readonly expected_cash: number;
  readonly counted_cash: number | null;
  readonly difference_amount: number | null;
  readonly total_cash_sales: number;
  readonly total_transfer_sales: number;
  readonly total_card_sales: number;
  readonly total_cash_expenses: number;
  readonly notes: string;
  readonly opened_at: string;
  readonly closed_at: string | null;
}

export interface PosSaleItem {
  readonly id: string;
  readonly sale_id: string;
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

export interface LayawayPayment {
  readonly id: string;
  readonly sale_id: string;
  readonly shift_id: string | null;
  readonly staff_id: string | null;
  readonly staff_name: string;
  readonly amount: number;
  readonly payment_method: PaymentMethod;
  readonly notes: string;
  readonly created_at: string;
}

export interface PosSale {
  readonly id: string;
  readonly folio: string;
  readonly branch_id: string | null;
  readonly shift_id: string | null;
  readonly staff_id: string | null;
  readonly staff_name: string;
  readonly sale_type: PosSaleType;
  readonly status: PosSaleStatus;
  readonly customer_name: string;
  readonly customer_phone: string;
  readonly payment_method: PaymentMethod;
  readonly subtotal: number;
  readonly total_amount: number;
  readonly amount_paid: number;
  readonly balance_due: number;
  readonly layaway_percent: number | null;
  readonly due_date: string | null;
  readonly total_cost: number;
  readonly total_commission: number;
  readonly net_profit: number;
  readonly stock_deducted: boolean;
  readonly cancel_reason: string | null;
  readonly cancelled_by_staff_name: string | null;
  readonly notes: string;
  readonly created_at: string;
  readonly updated_at: string;
}

export interface PosSaleWithDetails extends PosSale {
  readonly pos_sale_items: readonly PosSaleItem[];
  readonly layaway_payments: readonly LayawayPayment[];
}

export interface CashMovement {
  readonly id: string;
  readonly branch_id: string | null;
  readonly shift_id: string | null;
  readonly staff_id: string | null;
  readonly staff_name: string;
  readonly movement_type: CashMovementType;
  readonly category: CashMovementCategory;
  readonly concept: string;
  readonly amount: number;
  readonly payment_method: PaymentMethod;
  readonly authorized_by: string | null;
  readonly notes: string;
  readonly created_at: string;
}

export interface PosAuditLog {
  readonly id: string;
  readonly action: string;
  readonly entity_type: string;
  readonly entity_id: string | null;
  readonly requested_by: string;
  readonly authorized_by: string;
  readonly reason: string;
  readonly metadata: Record<string, unknown>;
  readonly created_at: string;
}

export type FinancePeriod = "today" | "week" | "month" | "year" | "all";

export interface IncomeStatementSummary {
  readonly webSalesRevenue: number;
  readonly posSalesRevenue: number;
  readonly totalRevenue: number;
  readonly costOfGoodsSold: number;
  readonly grossProfit: number;
  readonly grossMarginPercent: number;
  readonly operatingExpenses: number;
  readonly commissionsExpense: number;
  readonly netIncome: number;
  readonly netMarginPercent: number;
  readonly expensesByCategory: Record<CashMovementCategory, number>;
}

export interface BalanceSheetSummary {
  readonly cashAndBankBalance: number;
  readonly inventoryAssetValue: number;
  readonly accountsReceivableLayaways: number;
  readonly totalAssets: number;
  readonly pendingCommissionsLiability: number;
  readonly totalLiabilities: number;
  readonly ownerEquity: number;
}
