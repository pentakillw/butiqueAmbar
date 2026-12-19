import crypto from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { getMercadoPagoServerConfig } from "@/lib/payments/mp-config";
import {
  getPointPaymentAdapter,
  type MockSimulationScenario,
} from "@/lib/payments/point-adapter";
import { getAuthenticatedPosDbClient } from "@/lib/supabase/admin";
import { getPosOrderWithDetails } from "@/services/pos-checkout.service";

interface PointChargeRequestBody {
  readonly amount?: number;
  readonly device_id?: string;
  readonly idempotency_key?: string;
  readonly retry?: boolean;
  readonly print_on_terminal?: boolean;
  readonly mock_scenario?: MockSimulationScenario;
}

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
    const body = (await request.json().catch(() => ({}))) as PointChargeRequestBody;

    const order = await getPosOrderWithDetails(auth.db, orderId);
    if (!order) {
      return NextResponse.json(
        { error: "Orden POS no encontrada." },
        { status: 404 }
      );
    }

    if (order.status === "paid") {
      return NextResponse.json(
        { error: "Esta orden ya fue pagada completamente.", order },
        { status: 409 }
      );
    }

    if (order.status === "cancelled" || order.status === "refunded") {
      return NextResponse.json(
        { error: "No se puede cobrar en Point una orden cancelada o reembolsada." },
        { status: 409 }
      );
    }

    const approvedAlready = order.payments
      .filter((p) => p.status === "approved")
      .reduce((acc, p) => acc + Number(p.amount), 0);

    const remainingAmount = Math.round((Number(order.total_amount) - approvedAlready) * 100) / 100;
    const chargeAmount =
      body.amount && body.amount > 0
        ? Math.min(remainingAmount, Math.round(body.amount * 100) / 100)
        : remainingAmount;

    if (chargeAmount <= 0) {
      return NextResponse.json(
        { error: "El saldo pendiente de la orden es $0.00." },
        { status: 400 }
      );
    }

    const mpConfig = getMercadoPagoServerConfig();
    const deviceId =
      body.device_id?.trim() ||
      mpConfig.deviceId ||
      (mpConfig.mode === "MOCK" ? "MOCK_PAX_A910_01" : "");

    if (!deviceId) {
      return NextResponse.json(
        {
          error:
            "No hay MP_DEVICE_ID configurado para enviar el cobro a Point Smart 2.",
        },
        { status: 400 }
      );
    }

    const adapter = getPointPaymentAdapter();

    // Si es un reintento explícito tras timeout/red pero existía un intento previo en curso,
    // reutilizar la misma idempotency_key si el cliente la envía; si el intento previo fue cancelado/rechazado,
    // generar una nueva llave segura.
    const activePendingPayment = order.payments.find(
      (p) =>
        p.method === "point_api" &&
        (p.status === "pending" || p.status === "processing")
    );

    if (activePendingPayment && !body.retry) {
      return NextResponse.json({
        order,
        payment: activePendingPayment,
        reusedActiveIntent: true,
      });
    }

    const idempotencyKey =
      body.idempotency_key?.trim() ||
      (body.retry && activePendingPayment?.idempotency_key
        ? activePendingPayment.idempotency_key
        : `pos-${order.id}-${crypto.randomUUID().slice(0, 12)}`);

    // Verificar si ya existe un pago en BD con esa misma idempotency_key (protección contra doble clic)
    const { data: existingByKey } = await auth.db
      .from("payments")
      .select("*")
      .eq("idempotency_key", idempotencyKey)
      .maybeSingle();

    if (existingByKey && existingByKey.status !== "cancelled" && existingByKey.status !== "rejected" && existingByKey.status !== "timeout") {
      // Consultar estado en terminal si ya existe
      const intentStatus = await adapter.createPaymentIntent({
        orderId: order.id,
        orderFolio: order.folio,
        amount: chargeAmount,
        description: `Boutique Ámbar ${order.folio}`,
        deviceId,
        idempotencyKey,
        printOnTerminal: Boolean(body.print_on_terminal ?? false),
        mockScenario: body.mock_scenario,
      });

      return NextResponse.json({
        order,
        payment: existingByKey,
        intent: intentStatus,
        idempotentReplay: true,
      });
    }

    const intent = await adapter.createPaymentIntent({
      orderId: order.id,
      orderFolio: order.folio,
      amount: chargeAmount,
      description: `Boutique Ámbar ${order.folio}`,
      deviceId,
      idempotencyKey,
      printOnTerminal: Boolean(body.print_on_terminal ?? false),
      mockScenario: body.mock_scenario,
    });

    const { data: insertedPayment, error: insertPayErr } = await auth.db
      .from("payments")
      .insert({
        order_id: order.id,
        method: "point_api",
        channel: "mp_point_api",
        status: intent.status === "approved" ? "approved" : "processing",
        amount: chargeAmount,
        idempotency_key: idempotencyKey,
        point_device_id: intent.deviceId,
        external_intent_id: intent.intentId,
        external_reference: order.folio,
        provider_mode: adapter.mode,
        raw_provider_payload: intent.raw,
      })
      .select("*")
      .single();

    if (insertPayErr) {
      return NextResponse.json(
        { error: `No se pudo registrar el intento Point en BD: ${insertPayErr.message}` },
        { status: 500 }
      );
    }

    await auth.db
      .from("pos_orders")
      .update({
        active_point_intent_id: intent.intentId,
        active_point_device_id: intent.deviceId,
        payment_mode: approvedAlready > 0 ? "mixed" : "point_api",
      })
      .eq("id", order.id);

    const updatedOrder = await getPosOrderWithDetails(auth.db, order.id);

    return NextResponse.json({
      order: updatedOrder,
      payment: insertedPayment,
      intent,
    });
  } catch (err) {
    const message =
      err instanceof Error
        ? err.message
        : "Error al enviar el cobro a Mercado Pago Point Smart 2.";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
