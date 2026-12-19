import { NextResponse, type NextRequest } from "next/server";
import { getPointPaymentAdapter } from "@/lib/payments/point-adapter";
import { getAuthenticatedPosDbClient } from "@/lib/supabase/admin";
import { getPosOrderWithDetails } from "@/services/pos-checkout.service";

interface CancelPointBody {
  readonly intent_id?: string;
  readonly reason?: string;
}

/**
 * Respaldo de caja (Acción A): Cancelar intento en terminal Point Smart 2.
 * - Llama a cancelación remota en Mercado Pago.
 * - Libera el bloqueo/intento actual en BD sin perder el carrito.
 * - Si luego llega un webhook tardío de aprobación, el webhook lo detecta como `late_approval`.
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
    const body = (await request.json().catch(() => ({}))) as CancelPointBody;

    const order = await getPosOrderWithDetails(auth.db, orderId);
    if (!order) {
      return NextResponse.json(
        { error: "Orden POS no encontrada." },
        { status: 404 }
      );
    }

    const targetIntentId =
      body.intent_id?.trim() || order.active_point_intent_id;
    const targetDeviceId = order.active_point_device_id ?? "";

    let remoteCancelled = false;
    let remoteWarning: string | null = null;

    if (targetIntentId) {
      try {
        const adapter = getPointPaymentAdapter();
        const cancelRes = await adapter.cancelPaymentIntent({
          intentId: targetIntentId,
          deviceId: targetDeviceId,
        });
        remoteCancelled = cancelRes.cancelled;
      } catch (err) {
        // Aunque la API remota falle o dé timeout, SIEMPRE liberamos el bloqueo en caja
        // para no trabar la fila. Si MP aprueba tarde, el webhook registrará `reconciliation_alerts`.
        remoteWarning =
          err instanceof Error
            ? `No se pudo confirmar cancelación remota (${err.message}), pero se liberó el intento en caja. Si el cliente sí pasó tarjeta, llegará una alerta de conciliación.`
            : "Cancelación remota no confirmada; intento liberado en caja.";
      }

      await auth.db
        .from("payments")
        .update({
          status: "cancelled",
          cancelled_at: new Date().toISOString(),
          failure_reason:
            body.reason?.trim() || "Cancelado manualmente desde pantalla POS.",
        })
        .eq("order_id", order.id)
        .eq("external_intent_id", targetIntentId)
        .in("status", ["pending", "processing"]);
    }

    await auth.db
      .from("pos_orders")
      .update({
        active_point_intent_id: null,
      })
      .eq("id", order.id);

    const updatedOrder = await getPosOrderWithDetails(auth.db, order.id);

    return NextResponse.json({
      order: updatedOrder,
      remoteCancelled,
      warning: remoteWarning,
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Error al cancelar intento Point.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
