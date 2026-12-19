import {
  getMercadoPagoServerConfig,
  type EnvCheckResult,
  type PosPaymentRuntimeMode,
} from "@/lib/payments/mp-config";
import { MockPointAdapter } from "@/lib/payments/adapters/mock-point-adapter";
import { MercadoPagoPointAdapter } from "@/lib/payments/adapters/mp-point-adapter";

export type NormalizedPointIntentStatus =
  | "pending"
  | "processing"
  | "approved"
  | "rejected"
  | "cancelled"
  | "timeout";

export type MockSimulationScenario =
  | "auto_approve"
  | "manual_wait"
  | "rejected"
  | "timeout";

export interface CreatePointIntentParams {
  readonly orderId: string;
  readonly orderFolio: string;
  readonly amount: number;
  readonly description: string;
  readonly deviceId: string;
  readonly idempotencyKey: string;
  readonly printOnTerminal?: boolean;
  readonly mockScenario?: MockSimulationScenario;
}

export interface PointIntentResponse {
  readonly intentId: string;
  readonly deviceId: string;
  readonly externalReference: string;
  readonly status: NormalizedPointIntentStatus;
  readonly mpPaymentId?: string | null;
  readonly cardLast4?: string | null;
  readonly authorizationCode?: string | null;
  readonly failureReason?: string | null;
  readonly expiresAt?: string | null;
  readonly raw: Record<string, unknown>;
}

export interface GetPointIntentStatusParams {
  readonly intentId: string;
  readonly deviceId: string;
}

export interface CancelPointIntentParams {
  readonly intentId: string;
  readonly deviceId: string;
}

export interface CancelPointIntentResponse {
  readonly intentId: string;
  readonly cancelled: boolean;
  readonly status: NormalizedPointIntentStatus;
  readonly raw: Record<string, unknown>;
}

export interface PointDeviceInfo {
  readonly id: string;
  readonly posId: string | null;
  readonly storeId: string | null;
  readonly externalPosId: string | null;
  readonly operatingMode: "PDV" | "STANDALONE" | string;
}

export interface PointHealthCheckResult {
  readonly ok: boolean;
  readonly mode: PosPaymentRuntimeMode;
  readonly checkedAt: string;
  readonly latencyMs: number;
  readonly envAllRequiredValid: boolean;
  readonly envChecks: readonly EnvCheckResult[];
  readonly connectivity: {
    readonly tested: boolean;
    readonly userMeOk: boolean;
    readonly devicesOk: boolean;
    readonly configuredDeviceFound: boolean;
    readonly devicesCount: number;
    readonly errorMessage?: string;
  };
  readonly warnings: readonly string[];
}

/**
 * Contrato desacoplado para operar cualquier terminal Point Smart 2.
 * Permite cambiar endpoints de Mercado Pago (Integration API vs Orders API)
 * o usar modo MOCK/SANDBOX sin tocar la lógica del POS ni las rutas API.
 */
export interface PointPaymentAdapter {
  readonly mode: PosPaymentRuntimeMode;
  createPaymentIntent(
    params: CreatePointIntentParams
  ): Promise<PointIntentResponse>;
  getPaymentIntentStatus(
    params: GetPointIntentStatusParams
  ): Promise<PointIntentResponse>;
  cancelPaymentIntent(
    params: CancelPointIntentParams
  ): Promise<CancelPointIntentResponse>;
  listDevices(): Promise<readonly PointDeviceInfo[]>;
  healthCheck(): Promise<PointHealthCheckResult>;
}

const mockSingleton = new MockPointAdapter();

export function getPointPaymentAdapter(): PointPaymentAdapter {
  const config = getMercadoPagoServerConfig();
  if (config.mode === "MOCK") {
    return mockSingleton;
  }
  return new MercadoPagoPointAdapter(config);
}

/**
 * Helper exclusivo para tests / simulación controlada en modo MOCK.
 */
export function getMockPointAdapterForSimulation(): MockPointAdapter {
  return mockSingleton;
}
