import { NextResponse, type NextRequest } from "next/server";
import type { ManualPaymentLegInput } from "@/domain/types/pos-checkout.types";
import { getAuthenticatedPosDbClient } from "@/lib/supabase/admin";
import { getPosOrderWithDetails } from "@/services/pos-checkout.service";

interface ConfirmManualBody {
  readonly legs: readonly ManualPaymentLegInput[];
  readonly staff_name?: string;
  readonly allow_partial?: boolean;
}

/**
 * Confirma pagos directos desde la app POS sin depender de la terminal Point:
 * - Efectivo (con monto recibido y cambio calculado)
 * - Transferencia (con folio/referencia bancaria)
 * - Cobro manual en terminal externa (opcionalmente últimos 4 dígitos / autorización)
 * - Pagos mixtos (combinación de los anteriores; si `allow_partial: true` registra la
 *   parte en efectivo/transferencia y deja el saldo pendiente listo para enviar a Point).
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
    const body = (await request.json()) as Partial<ConfirmManualBody>;

    if (!Array.isArray(body.legs) || body.legs.length === 0) {
      return NextResponse.json(
        { error: "Debes incluir al menos un pago a confirmar." },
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
        { error: "Esta orden ya está pagada.", order },
        { status: 409 }
      );
    }

    const previouslyApproved = order.payments
      .filter((p) => p.status === "approved")
      .reduce((acc, p) => acc + Number(p.amount), 0);

    let newLegsSum = 0;
    let totalChangeGiven = 0;

    const rowsToInsert = body.legs.map((leg) => {
      const amount = Math.round(Number(leg.amount) * 100) / 100;
      if (!Number.isFinite(amount) || amount <= 0) {
        throw new Error("Cada tramo de pago debe ser mayor a $0.00.");
      }

      const cashReceived =
        leg.method === "cash" && leg.cash_received != null
          ? Math.round(Number(leg.cash_received) * 100) / 100
          : leg.method === "cash"
            ? amount
            : null;

      if (
        leg.method === "cash" &&
        cashReceived !== null &&
        cashReceived + 0.009 < amount
      ) {
        throw new Error(
          `El efectivo recibido ($${cashReceived.toFixed(2)}) es menor al monto a cubrir ($${amount.toFixed(2)}).`
        );
      }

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
          leg.method === "manual_terminal" ? "manual_contingency" : "pos_app",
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
        raw_provider_payload: { manual_confirmation: true },
      };
    });

    const totalCovered = Math.round((previouslyApproved + newLegsSum) * 100) / 100;
    const isFullyPaid = totalCovered + 0.009 >= Number(order.total_amount);

    if (!isFullyPaid && !body.allow_partial) {
      return NextResponse.json(
        {
          error: `El pago recibido ($${totalCovered.toFixed(2)}) no cubre el total de la orden ($${Number(order.total_amount).toFixed(2)}).`,
        },
        { status: 400 }
      );
    }

    const { error: insertErr } = await auth.db
      .from("payments")
      .insert(rowsToInsert);

    if (insertErr) {
      return NextResponse.json(
        { error: `Error al registrar pagos: ${insertErr.message}` },
        { status: 500 }
      );
    }

    if (isFullyPaid) {
      const distinctMethods = new Set([
        ...order.payments
          .filter((p) => p.status === "approved")
          .map((p) => p.method),
        ...body.legs.map((l) => l.method),
      ]);
      const finalPaymentMode =
        distinctMethods.size > 1
          ? "mixed"
          : (body.legs[0]?.method ?? "cash");

      const { error: rpcErr } = await auth.db.rpc(
        "finalize_pos_order_paid_atomic",
        {
          p_order_id: order.id,
          p_payment_mode: finalPaymentMode,
          p_amount_paid: totalCovered,
          p_change_given: Math.round(totalChangeGiven * 100) / 100,
          p_staff_name: body.staff_name ?? order.staff_name,
        }
      );

      if (rpcErr) {
        return NextResponse.json({ error: rpcErr.message }, { status: 400 });
      }
    } else {
      await auth.db
        .from("pos_orders")
        .update({
          status: "partially_paid",
          payment_mode: "mixed",
          amount_paid: totalCovered,
          change_given: Math.round(totalChangeGiven * 100) / 100,
        })
        .eq("id", order.id);
    }

    const updatedOrder = await getPosOrderWithDetails(auth.db, order.id);

    return NextResponse.json({
      order: updatedOrder,
      fullyPaid: isFullyPaid,
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Error al confirmar pago manual.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
