import type { SupabaseClient } from "@supabase/supabase-js";
import type {
  DailyReconciliationBreakdown,
  PaymentRecord,
  PosOrder,
  PosOrderItem,
  PosOrderWithDetails,
  ReconciliationAlert,
} from "@/domain/types/pos-checkout.types";
import type { PointIntentResponse } from "@/lib/payments/point-adapter";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyDb = SupabaseClient<any, "public", any>;

export async function getPosOrderWithDetails(
  db: AnyDb,
  orderId: string
): Promise<PosOrderWithDetails | null> {
  const { data: order, error } = await db
    .from("pos_orders")
    .select("*")
    .eq("id", orderId)
    .maybeSingle();

  if (error) {
    throw new Error(`Error al consultar la orden POS: ${error.message}`);
  }
  if (!order) return null;

  const [itemsRes, paymentsRes, alertsRes] = await Promise.all([
    db
      .from("pos_order_items")
      .select("*")
      .eq("order_id", orderId)
      .order("created_at", { ascending: true }),
    db
      .from("payments")
      .select("*")
      .eq("order_id", orderId)
      .order("created_at", { ascending: false }),
    db
      .from("reconciliation_alerts")
      .select("*")
      .eq("order_id", orderId)
      .order("created_at", { ascending: false }),
  ]);

  if (itemsRes.error) {
    throw new Error(`Error al consultar items POS: ${itemsRes.error.message}`);
  }
  if (paymentsRes.error) {
    throw new Error(`Error al consultar pagos POS: ${paymentsRes.error.message}`);
  }

  return {
    ...(order as PosOrder),
    items: (itemsRes.data ?? []) as PosOrderItem[],
    payments: (paymentsRes.data ?? []) as PaymentRecord[],
    alerts: (alertsRes.data ?? []) as ReconciliationAlert[],
  };
}

/**
 * Procesa una actualización de estado de una intención de Point Smart 2
 * (desde webhook de Mercado Pago o desde polling de la caja).
 *
 * PROTECCIÓN CONTRA DOBLE COBRO / DOBLE DESCUENTO:
 * - Si el intento estaba cancelado/timeout o la orden ya está pagada por otro medio,
 *   NO descuenta stock dos veces: marca el pago como `late_approval` y crea una
 *   alerta en `reconciliation_alerts` para revisión/reembolso.
 */
export async function reconcilePointIntentUpdate(
  db: AnyDb,
  intentResult: PointIntentResponse,
  source: "webhook" | "polling"
): Promise<{
  readonly order: PosOrderWithDetails | null;
  readonly lateApprovalDetected: boolean;
  readonly alertId?: string;
}> {
  const { data: paymentRow, error: payErr } = await db
    .from("payments")
    .select("*")
    .eq("external_intent_id", intentResult.intentId)
    .maybeSingle();

  if (payErr) {
    throw new Error(`Error al buscar pago por intentId: ${payErr.message}`);
  }
  if (!paymentRow) {
    return { order: null, lateApprovalDetected: false };
  }

  const payment = paymentRow as PaymentRecord;
  const { data: orderRow, error: ordErr } = await db
    .from("pos_orders")
    .select("*")
    .eq("id", payment.order_id)
    .maybeSingle();

  if (ordErr || !orderRow) {
    throw new Error("Orden asociada al pago Point no encontrada.");
  }

  const order = orderRow as PosOrder;

  // 1. Caso de pago APROBADO
  if (intentResult.status === "approved") {
    const wasPreviouslyCancelledOrTimedOut =
      payment.status === "cancelled" || payment.status === "timeout";
    const orderAlreadySettledElsewhere =
      order.status === "paid" && payment.status !== "approved";

    if (wasPreviouslyCancelledOrTimedOut || orderAlreadySettledElsewhere) {
      // Idempotencia de alerta: evitar duplicar alertas para el mismo pago
      const { data: existingAlert } = await db
        .from("reconciliation_alerts")
        .select("id")
        .eq("payment_id", payment.id)
        .in("alert_type", [
          "late_approval_after_cancel",
          "duplicate_payment_detected",
        ])
        .maybeSingle();

      await db
        .from("payments")
        .update({
          status: "late_approval",
          external_payment_id:
            intentResult.mpPaymentId ?? payment.external_payment_id,
          card_last4: intentResult.cardLast4 ?? payment.card_last4,
          authorization_code:
            intentResult.authorizationCode ?? payment.authorization_code,
          confirmed_at: new Date().toISOString(),
          raw_provider_payload: {
            ...payment.raw_provider_payload,
            late_approval_source: source,
            provider_snapshot: intentResult.raw,
          },
        })
        .eq("id", payment.id);

      let alertId = existingAlert?.id as string | undefined;

      if (!alertId) {
        const alertType = wasPreviouslyCancelledOrTimedOut
          ? "late_approval_after_cancel"
          : "duplicate_payment_detected";

        const message = wasPreviouslyCancelledOrTimedOut
          ? `Pago tardío aprobado en Point (${order.folio}) después de haber cancelado el intento. Stock NO descontado dos veces. Revisar posible reembolso al cliente.`
          : `Se detectó un segundo cobro aprobado en Point para la orden ${order.folio} que ya estaba pagada (${order.payment_mode}). Stock NO descontado dos veces. Revisar reembolso.`;

        const { data: insertedAlert } = await db
          .from("reconciliation_alerts")
          .insert({
            order_id: order.id,
            payment_id: payment.id,
            alert_type: alertType,
            severity: "high",
            status: "open",
            external_intent_id: intentResult.intentId,
            external_payment_id: intentResult.mpPaymentId ?? null,
            amount: Number(payment.amount),
            message,
            metadata: {
              source,
              order_folio: order.folio,
              order_status_when_arrived: order.status,
              payment_status_before: payment.status,
              card_last4: intentResult.cardLast4 ?? null,
              authorization_code: intentResult.authorizationCode ?? null,
            },
          })
          .select("id")
          .single();

        alertId = insertedAlert?.id as string | undefined;
      }

      const fullOrder = await getPosOrderWithDetails(db, order.id);
      return {
        order: fullOrder,
        lateApprovalDetected: true,
        alertId,
      };
    }

    // Flujo normal: marcar pago aprobado y verificar si cubre el total de la orden
    if (payment.status !== "approved") {
      await db
        .from("payments")
        .update({
          status: "approved",
          external_payment_id:
            intentResult.mpPaymentId ?? payment.external_payment_id,
          card_last4: intentResult.cardLast4 ?? payment.card_last4,
          authorization_code:
            intentResult.authorizationCode ?? payment.authorization_code,
          confirmed_at: new Date().toISOString(),
          raw_provider_payload: {
            ...payment.raw_provider_payload,
            confirmed_source: source,
            provider_snapshot: intentResult.raw,
          },
        })
        .eq("id", payment.id);
    }

    const { data: approvedPayments } = await db
      .from("payments")
      .select("amount, method, change_given")
      .eq("order_id", order.id)
      .eq("status", "approved");

    const approvedSum = (approvedPayments ?? []).reduce(
      (acc: number, row: { amount: number }) => acc + Number(row.amount),
      0
    );
    const totalChange = (approvedPayments ?? []).reduce(
      (acc: number, row: { change_given?: number | null }) =>
        acc + Number(row.change_given ?? 0),
      0
    );

    if (approvedSum + 0.009 >= Number(order.total_amount)) {
      const methods = new Set(
        (approvedPayments ?? []).map((r: { method: string }) => r.method)
      );
      const finalMode = methods.size > 1 ? "mixed" : "point_api";

      const { error: rpcErr } = await db.rpc("finalize_pos_order_paid_atomic", {
        p_order_id: order.id,
        p_payment_mode: finalMode,
        p_amount_paid: Math.round(approvedSum * 100) / 100,
        p_change_given: Math.round(totalChange * 100) / 100,
        p_staff_name: order.staff_name,
      });

      if (rpcErr) {
        throw new Error(`Error al finalizar orden POS atómicamente: ${rpcErr.message}`);
      }
    } else {
      await db
        .from("pos_orders")
        .update({
          status: "partially_paid",
          amount_paid: Math.round(approvedSum * 100) / 100,
          active_point_intent_id: null,
        })
        .eq("id", order.id);
    }

    const fullOrder = await getPosOrderWithDetails(db, order.id);
    return { order: fullOrder, lateApprovalDetected: false };
  }

  // 2. Casos terminales no aprobados: rejected / cancelled / timeout
  if (
    intentResult.status === "rejected" ||
    intentResult.status === "cancelled" ||
    intentResult.status === "timeout"
  ) {
    if (payment.status === "pending" || payment.status === "processing") {
      await db
        .from("payments")
        .update({
          status: intentResult.status,
          failure_reason:
            intentResult.failureReason ??
            (intentResult.status === "timeout"
              ? "Tiempo de espera agotado en terminal Point."
              : intentResult.status === "cancelled"
                ? "Intento cancelado en terminal Point."
                : "Pago rechazado en terminal Point."),
          cancelled_at:
            intentResult.status === "cancelled"
              ? new Date().toISOString()
              : payment.cancelled_at,
          raw_provider_payload: {
            ...payment.raw_provider_payload,
            last_source: source,
            provider_snapshot: intentResult.raw,
          },
        })
        .eq("id", payment.id);

      if (order.active_point_intent_id === intentResult.intentId) {
        await db
          .from("pos_orders")
          .update({ active_point_intent_id: null })
          .eq("id", order.id);
      }
    }
  }

  const fullOrder = await getPosOrderWithDetails(db, order.id);
  return { order: fullOrder, lateApprovalDetected: false };
}

/**
 * Calcula el corte diario de caja separando:
 * Efectivo, Transferencia, Point vía API y Contingencia/Manual.
 */
export async function getDailyReconciliationSummary(
  db: AnyDb,
  targetDateIso?: string
): Promise<DailyReconciliationBreakdown> {
  const dateStr = targetDateIso ?? new Date().toISOString().slice(0, 10);
  const startOfDay = `${dateStr}T00:00:00.000Z`;
  const endOfDay = `${dateStr}T23:59:59.999Z`;

  const [paymentsRes, ordersRes, alertsRes] = await Promise.all([
    db
      .from("payments")
      .select("id, method, channel, status, amount, created_at")
      .eq("status", "approved")
      .gte("created_at", startOfDay)
      .lte("created_at", endOfDay),
    db
      .from("pos_orders")
      .select("id, status")
      .eq("status", "paid")
      .gte("created_at", startOfDay)
      .lte("created_at", endOfDay),
    db
      .from("reconciliation_alerts")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(50),
  ]);

  let cashTotal = 0;
  let cashCount = 0;
  let transferTotal = 0;
  let transferCount = 0;
  let pointApiTotal = 0;
  let pointApiCount = 0;
  let manualContingencyTotal = 0;
  let manualContingencyCount = 0;

  for (const row of (paymentsRes.data ?? []) as Array<{
    method: string;
    channel: string;
    amount: number;
  }>) {
    const amt = Number(row.amount) || 0;
    if (
      row.method === "manual_terminal" ||
      row.channel === "manual_contingency"
    ) {
      manualContingencyTotal += amt;
      manualContingencyCount += 1;
    } else if (row.method === "point_api") {
      pointApiTotal += amt;
      pointApiCount += 1;
    } else if (row.method === "transfer") {
      transferTotal += amt;
      transferCount += 1;
    } else if (row.method === "cash") {
      cashTotal += amt;
      cashCount += 1;
    }
  }

  const round2 = (n: number) => Math.round(n * 100) / 100;
  const alerts = (alertsRes.data ?? []) as ReconciliationAlert[];

  return {
    date: dateStr,
    cashTotal: round2(cashTotal),
    cashCount,
    transferTotal: round2(transferTotal),
    transferCount,
    pointApiTotal: round2(pointApiTotal),
    pointApiCount,
    manualContingencyTotal: round2(manualContingencyTotal),
    manualContingencyCount,
    grandTotal: round2(
      cashTotal + transferTotal + pointApiTotal + manualContingencyTotal
    ),
    paidOrdersCount: (ordersRes.data ?? []).length,
    openAlertsCount: alerts.filter((a) => a.status === "open").length,
    alerts,
  };
}
