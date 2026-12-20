import { NextResponse, type NextRequest } from "next/server";
import type { ManualPaymentLegInput } from "@/domain/types/pos-checkout.types";
import { getPointPaymentAdapter } from "@/lib/payments/point-adapter";
import { getAuthenticatedPosDbClient } from "@/lib/supabase/admin";
import { getPosOrderWithDetails } from "@/services/pos-checkout.service";

interface FallbackManualBody {
  readonly legs: readonly ManualPaymentLegInput[];
  readonly staff_name?: string;
  readonly contingency_reason?: string;
  readonly allow_partial?: boolean;
}

/**
 * Respaldo de caja (Acción C): Contingencia manual para no trabar la fila.
 * Permite cobrar la misma orden en efectivo, transferencia o cobro manual en terminal externa
 * (capturando opcionalmente últimos 4 dígitos / folio de autorización / referencia MP)
 * cuando la API de Point no responde o se cancela el intento.
 */
export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await getAuthenticatedPosDbClient();
    if (!auth) {
      return NextResponse.json({ error: "No autorizado." }, { status: 401 });
    }

    const { id: orderId } = await context.params;
    const body = (await request.json()) as Partial<FallbackManualBody>;

    if (!Array.isArray(body.legs) || body.legs.length === 0) {
      return NextResponse.json(
        { error: "Debes indicar al menos un método de pago de contingencia." },
        { status: 400 }
      );
    }

    const order = await getPosOrderWithDetails(auth.db, orderId);
    if (!order) {
      return NextResponse.json(
        { error: "Orden POS no encontrada." },
        { status: 404 }
      );
    }

    if (order.status === "paid") {
      return NextResponse.json(
        { error: "Esta orden ya se encuentra pagada.", order },
        { status: 409 }
      );
    }

    // 1. Intentar cancelar silenciosamente cualquier intento Point activo para reducir riesgo de doble cobro
    if (order.active_point_intent_id) {
      try {
        const adapter = getPointPaymentAdapter();
        await adapter.cancelPaymentIntent({
          intentId: order.active_point_intent_id,
          deviceId: order.active_point_device_id ?? "",
        });
      } catch {
        // Continuamos: si luego llega un webhook tardío, quedará protegido en reconciliation_alerts
      }

      await auth.db
        .from("payments")
        .update({
          status: "cancelled",
          cancelled_at: new Date().toISOString(),
          failure_reason:
            body.contingency_reason?.trim() ||
            "Sustituido por cobro de contingencia manual en caja.",
        })
        .eq("order_id", order.id)
        .eq("external_intent_id", order.active_point_intent_id)
        .in("status", ["pending", "processing"]);
    }

    const previouslyApproved = order.payments
      .filter((p) => p.status === "approved")
      .reduce((acc, p) => acc + Number(p.amount), 0);

    let newLegsSum = 0;
    let totalChangeGiven = 0;

    const paymentRows = body.legs.map((leg) => {
      const amount = Math.round(Number(leg.amount) * 100) / 100;
      if (!Number.isFinite(amount) || amount <= 0) {
        throw new Error("Todos los montos de pago deben ser mayores a $0.00.");
      }

      const cashReceived =
        leg.method === "cash" && leg.cash_received != null
          ? Math.round(Number(leg.cash_received) * 100) / 100
          : leg.method === "cash"
            ? amount
            : null;

      const changeGiven =
        leg.method === "cash" && cashReceived !== null
          ? Math.max(0, Math.round((cashReceived - amount) * 100) / 100)
          : 0;

      newLegsSum += amount;
      totalChangeGiven += changeGiven;

      return {
        order_id: order.id,
        method: leg.method,
        channel:
          leg.method === "manual_terminal"
            ? "manual_contingency"
            : "pos_app",
        status: "approved",
        amount,
        cash_received: cashReceived,
        change_given: changeGiven,
        card_last4: leg.card_last4?.trim().slice(-4) || null,
        authorization_code: leg.authorization_code?.trim() || null,
        external_reference: leg.external_reference?.trim() || null,
        transfer_reference: leg.transfer_reference?.trim() || null,
        provider_mode: "MANUAL",
        confirmed_at: new Date().toISOString(),
        raw_provider_payload: {
          contingency: true,
          reason: body.contingency_reason ?? "Contingencia de caja",
        },
      };
    });

    const totalCovered = Math.round((previouslyApproved + newLegsSum) * 100) / 100;
    const isFullyPaid = totalCovered + 0.009 >= Number(order.total_amount);

    if (!isFullyPaid && !body.allow_partial) {
      return NextResponse.json(
        {
          error: `El monto cubierto ($${totalCovered.toFixed(2)}) es menor al total de la orden ($${Number(order.total_amount).toFixed(2)}).`,
        },
        { status: 400 }
      );
    }

    const { error: insertErr } = await auth.db
      .from("payments")
      .insert(paymentRows);

    if (insertErr) {
      return NextResponse.json(
        { error: `Error al registrar pagos de contingencia: ${insertErr.message}` },
        { status: 500 }
      );
    }

    const distinctMethods = new Set([
      ...order.payments
        .filter((p) => p.status === "approved")
        .map((p) => p.method),
      ...body.legs.map((l) => l.method),
    ]);
    const finalPaymentMode =
      distinctMethods.size > 1
        ? "mixed"
        : (body.legs[0]?.method ?? "manual_terminal");

    if (isFullyPaid) {
      const { error: rpcErr } = await auth.db.rpc("finalize_pos_order_paid_atomic", {
        p_order_id: order.id,
        p_payment_mode: finalPaymentMode,
        p_amount_paid: totalCovered,
        p_change_given: Math.round(totalChangeGiven * 100) / 100,
        p_staff_name: body.staff_name ?? order.staff_name,
      });

      if (rpcErr) {
        return NextResponse.json({ error: rpcErr.message }, { status: 400 });
      }
    } else {
      await auth.db
        .from("pos_orders")
        .update({
          status: "partially_paid",
          payment_mode: finalPaymentMode,
          amount_paid: totalCovered,
          change_given: Math.round(totalChangeGiven * 100) / 100,
          active_point_intent_id: null,
        })
        .eq("id", order.id);
    }

    const updatedOrder = await getPosOrderWithDetails(auth.db, order.id);

    return NextResponse.json({
      order: updatedOrder,
      contingencyApplied: true,
    });
  } catch (err) {
    const message =
      err instanceof Error
        ? err.message
        : "Error al procesar pago de contingencia manual.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
