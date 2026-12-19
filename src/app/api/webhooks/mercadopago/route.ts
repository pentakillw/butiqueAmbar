import { NextResponse, type NextRequest } from "next/server";
import { getMercadoPagoServerConfig } from "@/lib/payments/mp-config";
import { verifyMercadoPagoWebhookSignature } from "@/lib/payments/mp-webhook-signature";
import {
  getMockPointAdapterForSimulation,
  getPointPaymentAdapter,
  type NormalizedPointIntentStatus,
} from "@/lib/payments/point-adapter";
import {
  createSupabaseAdminClient,
  getAuthenticatedPosDbClient,
} from "@/lib/supabase/admin";
import { reconcilePointIntentUpdate } from "@/services/pos-checkout.service";

interface MercadoPagoWebhookPayload {
  readonly id?: string | number;
  readonly type?: string;
  readonly topic?: string;
  readonly action?: string;
  readonly data?: {
    readonly id?: string;
  };
  // Campos opcionales exclusivamente para simulación en modo MOCK
  readonly mock_intent_id?: string;
  readonly mock_status?: NormalizedPointIntentStatus;
  readonly mock_mp_payment_id?: string;
  readonly mock_card_last4?: string;
  readonly mock_authorization_code?: string;
}

/**
 * Webhook oficial de Mercado Pago (`/api/webhooks/mercadopago`).
 * - En SANDBOX/PRODUCTION valida firma HMAC-SHA256 (`x-signature`).
 * - Consulta el estado real del payment-intent contra el adaptador (never trust raw webhook alone).
 * - Si el pago fue aprobado normalmente -> marca `paid` y descuenta stock atómicamente.
 * - Si llegó un pago tardío tras cancelar o tras contingencia manual -> NO descuenta stock
 *   dos veces y crea una alerta en `reconciliation_alerts`.
 */
export async function POST(request: NextRequest) {
  try {
    const config = getMercadoPagoServerConfig();
    const payload = (await request.json().catch(() => ({}))) as MercadoPagoWebhookPayload;

    const queryDataId =
      request.nextUrl.searchParams.get("data.id") ??
      request.nextUrl.searchParams.get("id");
    const dataId =
      payload.mock_intent_id ??
      payload.data?.id ??
      queryDataId ??
      (payload.id ? String(payload.id) : null);

    // 1. Validación estricta de firma HMAC fuera de modo MOCK
    if (config.mode !== "MOCK") {
      const sigResult = verifyMercadoPagoWebhookSignature({
        xSignature: request.headers.get("x-signature"),
        xRequestId: request.headers.get("x-request-id"),
        dataId,
        secret: config.webhookSecret,
      });

      if (!sigResult.valid) {
        return NextResponse.json(
          { error: `Firma de webhook inválida: ${sigResult.reason}` },
          { status: 401 }
        );
      }
    }

    if (!dataId) {
      return NextResponse.json(
        { received: true, ignored: true, reason: "Evento sin data.id" },
        { status: 200 }
      );
    }

    // 2. Obtener cliente de BD privilegiado (en MOCK permite fallback a sesión cookie si falta SERVICE_ROLE)
    let db;
    if (process.env.SUPABASE_SERVICE_ROLE_KEY) {
      db = createSupabaseAdminClient();
    } else if (config.mode === "MOCK") {
      const auth = await getAuthenticatedPosDbClient();
      if (!auth) {
        return NextResponse.json(
          {
            error:
              "Configura SUPABASE_SERVICE_ROLE_KEY para procesar webhooks sin sesión.",
          },
          { status: 500 }
        );
      }
      db = auth.db;
    } else {
      return NextResponse.json(
        { error: "SUPABASE_SERVICE_ROLE_KEY es obligatoria en producción." },
        { status: 500 }
      );
    }

    // 3. Consultar estado normalizado en el adaptador
    let intentResult;
    if (config.mode === "MOCK" && payload.mock_status) {
      const mockAdapter = getMockPointAdapterForSimulation();
      const forced = mockAdapter.forceIntentState(dataId, payload.mock_status, {
        mpPaymentId: payload.mock_mp_payment_id,
        cardLast4: payload.mock_card_last4,
        authorizationCode: payload.mock_authorization_code,
      });

      intentResult = forced ?? {
        intentId: dataId,
        deviceId: config.deviceId ?? "MOCK_PAX_A910_01",
        externalReference: "",
        status: payload.mock_status,
        mpPaymentId:
          payload.mock_mp_payment_id ??
          `MOCK-WEBHOOK-${Date.now().toString().slice(-6)}`,
        cardLast4: payload.mock_card_last4 ?? "4242",
        authorizationCode: payload.mock_authorization_code ?? "MOCK99",
        raw: { simulated_webhook: true, status: payload.mock_status },
      };
    } else {
      const adapter = getPointPaymentAdapter();
      intentResult = await adapter.getPaymentIntentStatus({
        intentId: dataId,
        deviceId: config.deviceId ?? "",
      });
    }

    const result = await reconcilePointIntentUpdate(db, intentResult, "webhook");

    return NextResponse.json({
      received: true,
      intentId: dataId,
      status: intentResult.status,
      lateApprovalDetected: result.lateApprovalDetected,
      alertId: result.alertId ?? null,
      orderStatus: result.order?.status ?? null,
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Error al procesar webhook de Mercado Pago.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
