export type PosOrderStatus =
  | "draft"
  | "pending_payment"
  | "paid"
  | "partially_paid"
  | "cancelled"
  | "refunded";

export type PosPaymentMode =
  | "cash"
  | "point_api"
  | "transfer"
  | "manual_terminal"
  | "mixed";

export type PaymentMethodCode =
  | "cash"
  | "transfer"
  | "point_api"
  | "manual_terminal";

export type PaymentChannel =
  | "pos_app"
  | "mp_point_api"
  | "manual_contingency";

export type PaymentStatus =
  | "pending"
  | "processing"
  | "approved"
  | "rejected"
  | "cancelled"
  | "timeout"
  | "late_approval"
  | "refunded";

export type PaymentProviderMode = "MOCK" | "SANDBOX" | "PRODUCTION" | "MANUAL";

export type InventoryMovementType =
  | "sale_deduction"
  | "sale_reversal"
  | "manual_adjustment"
  | "purchase_in";

export type ReconciliationAlertType =
  | "late_approval_after_cancel"
  | "duplicate_payment_detected"
  | "amount_mismatch"
  | "manual_contingency_review";

export type ReconciliationAlertSeverity = "low" | "medium" | "high" | "critical";

export type ReconciliationAlertStatus =
  | "open"
  | "investigating"
  | "resolved"
  | "refunded";

export interface PosOrder {
  readonly id: string;
  readonly folio: string;
  readonly branch_id: string | null;
  readonly shift_id: string | null;
  readonly staff_id: string | null;
  readonly staff_name: string;
  readonly customer_name: string;
  readonly customer_phone: string;
  readonly status: PosOrderStatus;
  readonly payment_mode: PosPaymentMode;
  readonly subtotal: number;
  readonly discount_total: number;
  readonly total_amount: number;
  readonly amount_paid: number;
  readonly change_given: number;
  readonly stock_deducted: boolean;
  readonly stock_deducted_at: string | null;
  readonly active_point_intent_id: string | null;
  readonly active_point_device_id: string | null;
  readonly exchange_policy: string;
  readonly notes: string;
  readonly paid_at: string | null;
  readonly created_at: string;
  readonly updated_at: string;
}

export interface PosOrderItem {
  readonly id: string;
  readonly order_id: string;
  readonly product_id: string | null;
  readonly product_sku: string;
  readonly product_name: string;
  readonly product_size: string | null;
  readonly product_color: string | null;
  readonly quantity: number;
  readonly unit_price: number;
  readonly unit_cost: number;
  readonly discount_amount: number;
  readonly line_subtotal: number;
  readonly line_total: number;
  readonly created_at: string;
}

export interface PaymentRecord {
  readonly id: string;
  readonly order_id: string;
  readonly method: PaymentMethodCode;
  readonly channel: PaymentChannel;
  readonly status: PaymentStatus;
  readonly amount: number;
  readonly cash_received: number | null;
  readonly change_given: number | null;
  readonly idempotency_key: string | null;
  readonly point_device_id: string | null;
  readonly external_intent_id: string | null;
  readonly external_payment_id: string | null;
  readonly external_reference: string | null;
  readonly authorization_code: string | null;
  readonly card_last4: string | null;
  readonly transfer_reference: string | null;
  readonly provider_mode: PaymentProviderMode;
  readonly failure_reason: string | null;
  readonly raw_provider_payload: Record<string, unknown>;
  readonly confirmed_at: string | null;
  readonly cancelled_at: string | null;
  readonly created_at: string;
  readonly updated_at: string;
}

export interface InventoryMovement {
  readonly id: string;
  readonly product_id: string;
  readonly order_id: string | null;
  readonly movement_type: InventoryMovementType;
  readonly quantity_delta: number;
  readonly stock_before: number;
  readonly stock_after: number;
  readonly reason: string;
  readonly staff_name: string;
  readonly created_at: string;
}

export interface PointDevice {
  readonly id: string;
  readonly branch_id: string | null;
  readonly label: string;
  readonly mp_device_id: string;
  readonly mp_store_id: string | null;
  readonly mp_pos_external_id: string | null;
  readonly operating_mode: "PDV" | "STANDALONE";
  readonly is_active: boolean;
  readonly last_health_check_at: string | null;
  readonly last_health_status: string | null;
  readonly metadata: Record<string, unknown>;
  readonly created_at: string;
  readonly updated_at: string;
}

export interface ReconciliationAlert {
  readonly id: string;
  readonly order_id: string | null;
  readonly payment_id: string | null;
  readonly alert_type: ReconciliationAlertType;
  readonly severity: ReconciliationAlertSeverity;
  readonly status: ReconciliationAlertStatus;
  readonly external_intent_id: string | null;
  readonly external_payment_id: string | null;
  readonly amount: number;
  readonly message: string;
  readonly resolution_notes: string;
  readonly resolved_by: string | null;
  readonly resolved_at: string | null;
  readonly metadata: Record<string, unknown>;
  readonly created_at: string;
  readonly updated_at: string;
}

export interface PosOrderWithDetails extends PosOrder {
  readonly items: readonly PosOrderItem[];
  readonly payments: readonly PaymentRecord[];
  readonly alerts?: readonly ReconciliationAlert[];
}

export const QUICK_SALE_SKU = "VENTA-LIBRE" as const;

export interface CreatePosOrderItemPayload {
  readonly product_id?: string | null;
  readonly quantity: number;
  readonly discount_amount?: number;
  readonly size?: string | null;
  readonly color?: string | null;
  readonly custom_name?: string;
  readonly custom_unit_price?: number;
}

export interface CreatePosOrderPayload {
  readonly branch_id?: string | null;
  readonly shift_id?: string | null;
  readonly staff_id?: string | null;
  readonly staff_name?: string;
  readonly customer_name?: string;
  readonly customer_phone?: string;
  readonly payment_mode: PosPaymentMode;
  readonly global_discount?: number;
  readonly notes?: string;
  readonly items: readonly CreatePosOrderItemPayload[];
}

export interface ManualPaymentLegInput {
  readonly method: "cash" | "transfer" | "manual_terminal";
  readonly amount: number;
  readonly cash_received?: number;
  readonly transfer_reference?: string;
  readonly card_last4?: string;
  readonly authorization_code?: string;
  readonly external_reference?: string;
}

export interface DailyReconciliationBreakdown {
  readonly date: string;
  readonly cashTotal: number;
  readonly cashCount: number;
  readonly transferTotal: number;
  readonly transferCount: number;
  readonly pointApiTotal: number;
  readonly pointApiCount: number;
  readonly manualContingencyTotal: number;
  readonly manualContingencyCount: number;
  readonly grandTotal: number;
  readonly paidOrdersCount: number;
  readonly openAlertsCount: number;
  readonly alerts: readonly ReconciliationAlert[];
}
