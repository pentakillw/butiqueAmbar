import crypto from "node:crypto";
import { validateMercadoPagoEnv } from "@/lib/payments/mp-config";
import type {
  CancelPointIntentParams,
  CancelPointIntentResponse,
  CreatePointIntentParams,
  GetPointIntentStatusParams,
  MockSimulationScenario,
  NormalizedPointIntentStatus,
  PointDeviceInfo,
  PointHealthCheckResult,
  PointIntentResponse,
  PointPaymentAdapter,
} from "@/lib/payments/point-adapter";

interface MockIntentRecord {
  intentId: string;
  deviceId: string;
  externalReference: string;
  idempotencyKey: string;
  amount: number;
  status: NormalizedPointIntentStatus;
  scenario: MockSimulationScenario;
  mpPaymentId: string | null;
  cardLast4: string | null;
  authorizationCode: string | null;
  failureReason: string | null;
  createdAtMs: number;
  expiresAt: string;
}

const globalForMockPoint = globalThis as unknown as {
  __ambarMockPointIntents?: Map<string, MockIntentRecord>;
  __ambarMockIdempotencyIndex?: Map<string, string>;
};

function getMockStore() {
  if (!globalForMockPoint.__ambarMockPointIntents) {
    globalForMockPoint.__ambarMockPointIntents = new Map();
  }
  if (!globalForMockPoint.__ambarMockIdempotencyIndex) {
    globalForMockPoint.__ambarMockIdempotencyIndex = new Map();
  }
  return {
    intents: globalForMockPoint.__ambarMockPointIntents,
    byIdempotency: globalForMockPoint.__ambarMockIdempotencyIndex,
  };
}

/**
 * Adaptador MOCK para desarrollo y pruebas de caja sin terminal física.
 * - Si `mockScenario === "timeout"` (o el monto termina en `.99`), simula timeout de terminal.
 * - Si `mockScenario === "rejected"` (o el monto termina en `.88`), simula tarjeta rechazada.
 * - Si `mockScenario === "manual_wait"`, permanece en `processing` hasta que el cajero
 *   cancele, use contingencia, o dispare un webhook simulado (incluyendo `late_approval`).
 * - Por defecto (`auto_approve`), aprueba automáticamente tras ~4 segundos al hacer polling.
 */
export class MockPointAdapter implements PointPaymentAdapter {
  readonly mode = "MOCK" as const;

  async createPaymentIntent(
    params: CreatePointIntentParams
  ): Promise<PointIntentResponse> {
    const store = getMockStore();

    // Idempotencia: evitar doble intento con la misma llave
    const existingIntentId = store.byIdempotency.get(params.idempotencyKey);
    if (existingIntentId) {
      const existing = store.intents.get(existingIntentId);
      if (existing) {
        return this.toResponse(existing);
      }
    }

    const cents = Math.round((params.amount % 1) * 100);
    const inferredScenario: MockSimulationScenario =
      params.mockScenario ??
      (cents === 99
        ? "timeout"
        : cents === 88
          ? "rejected"
          : "manual_wait");

    const intentId = `MOCK-INTENT-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;
    const expiresAt = new Date(Date.now() + 2 * 60 * 1000).toISOString();

    const record: MockIntentRecord = {
      intentId,
      deviceId: params.deviceId || "MOCK_PAX_A910_01",
      externalReference: params.orderFolio,
      idempotencyKey: params.idempotencyKey,
      amount: params.amount,
      status: "processing",
      scenario: inferredScenario,
      mpPaymentId: null,
      cardLast4: null,
      authorizationCode: null,
      failureReason: null,
      createdAtMs: Date.now(),
      expiresAt,
    };

    store.intents.set(intentId, record);
    store.byIdempotency.set(params.idempotencyKey, intentId);

    return this.toResponse(record);
  }

  async getPaymentIntentStatus(
    params: GetPointIntentStatusParams
  ): Promise<PointIntentResponse> {
    const store = getMockStore();
    const record = store.intents.get(params.intentId);

    if (!record) {
      return {
        intentId: params.intentId,
        deviceId: params.deviceId,
        externalReference: "",
        status: "pending",
        raw: { mock: true, note: "Intent no encontrado en memoria local (puede haberse reiniciado dev server)." },
      };
    }

    const elapsedMs = Date.now() - record.createdAtMs;

    if (record.status === "processing") {
      if (record.scenario === "auto_approve" && elapsedMs >= 3500) {
        record.status = "approved";
        record.mpPaymentId = `MOCK-PAY-${Date.now().toString().slice(-8)}`;
        record.cardLast4 = "4242";
        record.authorizationCode = "AUTH" + Math.floor(100000 + Math.random() * 900000);
      } else if (record.scenario === "rejected" && elapsedMs >= 2500) {
        record.status = "rejected";
        record.failureReason = "Fondos insuficientes (simulación MOCK)";
      } else if (record.scenario === "timeout" && elapsedMs >= 4000) {
        record.status = "timeout";
        record.failureReason =
          "La terminal Point Smart 2 no respondió a tiempo (simulación timeout MOCK).";
      }
    }

    return this.toResponse(record);
  }

  async cancelPaymentIntent(
    params: CancelPointIntentParams
  ): Promise<CancelPointIntentResponse> {
    const store = getMockStore();
    const record = store.intents.get(params.intentId);

    if (record && (record.status === "pending" || record.status === "processing")) {
      record.status = "cancelled";
    }

    return {
      intentId: params.intentId,
      cancelled: true,
      status: "cancelled",
      raw: { mock: true, cancelled_at: new Date().toISOString() },
    };
  }

  async listDevices(): Promise<readonly PointDeviceInfo[]> {
    return [
      {
        id: process.env.MP_DEVICE_ID?.trim() || "MOCK_PAX_A910_01",
        posId: "MOCK-POS-01",
        storeId: process.env.MP_STORE_ID?.trim() || "MOCK-STORE-01",
        externalPosId: process.env.MP_POS_EXTERNAL_ID?.trim() || "CAJA_PRINCIPAL",
        operatingMode: "PDV",
      },
    ];
  }

  async healthCheck(): Promise<PointHealthCheckResult> {
    const started = Date.now();
    const env = validateMercadoPagoEnv();
    const devices = await this.listDevices();

    return {
      ok: true,
      mode: "MOCK",
      checkedAt: new Date().toISOString(),
      latencyMs: Date.now() - started,
      envAllRequiredValid: env.allRequiredValid,
      envChecks: env.checks,
      connectivity: {
        tested: true,
        userMeOk: true,
        devicesOk: true,
        configuredDeviceFound: true,
        devicesCount: devices.length,
      },
      warnings: env.warnings,
    };
  }

  /**
   * Permite forzar un estado en modo MOCK desde la UI de pruebas o endpoint de simulación.
   */
  forceIntentState(
    intentId: string,
    status: NormalizedPointIntentStatus,
    details?: {
      mpPaymentId?: string;
      cardLast4?: string;
      authorizationCode?: string;
      failureReason?: string;
    }
  ): PointIntentResponse | null {
    const store = getMockStore();
    const record = store.intents.get(intentId);
    if (!record) return null;

    record.status = status;
    if (status === "approved") {
      record.mpPaymentId =
        details?.mpPaymentId ?? `MOCK-PAY-${Date.now().toString().slice(-8)}`;
      record.cardLast4 = details?.cardLast4 ?? "4242";
      record.authorizationCode =
        details?.authorizationCode ??
        `AUTH${Math.floor(100000 + Math.random() * 900000)}`;
      record.failureReason = null;
    } else if (details?.failureReason) {
      record.failureReason = details.failureReason;
    }

    return this.toResponse(record);
  }

  private toResponse(record: MockIntentRecord): PointIntentResponse {
    return {
      intentId: record.intentId,
      deviceId: record.deviceId,
      externalReference: record.externalReference,
      status: record.status,
      mpPaymentId: record.mpPaymentId,
      cardLast4: record.cardLast4,
      authorizationCode: record.authorizationCode,
      failureReason: record.failureReason,
      expiresAt: record.expiresAt,
      raw: {
        mock: true,
        scenario: record.scenario,
        amount: record.amount,
        status: record.status,
      },
    };
  }
}
