import { NextResponse, type NextRequest } from "next/server";
import { getPointPaymentAdapter } from "@/lib/payments/point-adapter";
import { getAuthenticatedPosDbClient } from "@/lib/supabase/admin";
import {
  getPosOrderWithDetails,
  reconcilePointIntentUpdate,
} from "@/services/pos-checkout.service";

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await getAuthenticatedPosDbClient();
    if (!auth) {
      return NextResponse.json({ error: "No autorizado." }, { status: 401 });
    }

    const { id } = await context.params;
    let order = await getPosOrderWithDetails(auth.db, id);

    if (!order) {
      return NextResponse.json(
        { error: "Orden POS no encontrada." },
        { status: 404 }
      );
    }

    const shouldSyncPoint = request.nextUrl.searchParams.get("sync") === "1";
    let lateApprovalDetected = false;

    if (
      shouldSyncPoint &&
      order.active_point_intent_id &&
      (order.status === "pending_payment" || order.status === "partially_paid")
    ) {
      try {
        const adapter = getPointPaymentAdapter();
        const intentStatus = await adapter.getPaymentIntentStatus({
          intentId: order.active_point_intent_id,
          deviceId: order.active_point_device_id ?? "",
        });

        const reconciled = await reconcilePointIntentUpdate(
          auth.db,
          intentStatus,
          "polling"
        );
        if (reconciled.order) {
          order = reconciled.order;
        }
        lateApprovalDetected = reconciled.lateApprovalDetected;
      } catch {
        // Si el polling remoto falla transitoriamente, devolver último estado de BD
        // para no bloquear los botones de contingencia en la pantalla de caja.
      }
    }

    return NextResponse.json({
      order,
      lateApprovalDetected,
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Error al consultar orden POS.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
