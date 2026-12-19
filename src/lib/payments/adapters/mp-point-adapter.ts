import {
  validateMercadoPagoEnv,
  type MercadoPagoServerConfig,
} from "@/lib/payments/mp-config";
import type {
  CancelPointIntentParams,
  CancelPointIntentResponse,
  CreatePointIntentParams,
  GetPointIntentStatusParams,
  NormalizedPointIntentStatus,
  PointDeviceInfo,
  PointHealthCheckResult,
  PointIntentResponse,
  PointPaymentAdapter,
} from "@/lib/payments/point-adapter";

/**
 * Mapa centralizado y aislado de endpoints de Mercado Pago Point.
 * Si Mercado Pago migra rutas (ej. de Point Integration API a Orders API v1),
 * solo se ajusta este archivo sin impactar el POS ni las rutas de negocio.
 */
const MP_API_BASE = "https://api.mercadopago.com";

const MP_ENDPOINTS = {
  userMe: () => `${MP_API_BASE}/users/me`,
  listDevices: () => `${MP_API_BASE}/point/integration-api/devices`,
  createIntent: (deviceId: string) =>
    `${MP_API_BASE}/point/integration-api/devices/${encodeURIComponent(deviceId)}/payment-intents`,
  getIntent: (intentId: string) =>
    `${MP_API_BASE}/point/integration-api/payment-intents/${encodeURIComponent(intentId)}`,
  cancelIntent: (deviceId: string, intentId: string) =>
    `${MP_API_BASE}/point/integration-api/devices/${encodeURIComponent(deviceId)}/payment-intents/${encodeURIComponent(intentId)}`,
} as const;

function mapMpIntentState(rawState: unknown): NormalizedPointIntentStatus {
  const state = String(rawState ?? "").toUpperCase();
  switch (state) {
    case "OPEN":
    case "CREATED":
      return "pending";
    case "ON_TERMINAL":
    case "PROCESSING":
      return "processing";
    case "FINISHED":
    case "PROCESSED":
    case "APPROVED":
      return "approved";
    case "CANCELED":
    case "CANCELLED":
    case "ABANDONED":
      return "cancelled";
    case "ERROR":
    case "REJECTED":
      return "rejected";
    case "EXPIRED":
    case "TIMEOUT":
      return "timeout";
    default:
      return "processing";
  }
}

export class MercadoPagoPointAdapter implements PointPaymentAdapter {
  readonly mode: "SANDBOX" | "PRODUCTION";

  constructor(private readonly config: MercadoPagoServerConfig) {
    this.mode = config.mode === "PRODUCTION" ? "PRODUCTION" : "SANDBOX";
  }

  async createPaymentIntent(
    params: CreatePointIntentParams
  ): Promise<PointIntentResponse> {
    this.assertAccessToken();
    const deviceId = params.deviceId || this.config.deviceId;
    if (!deviceId) {
      throw new Error(
        "No se configuró MP_DEVICE_ID ni se seleccionó una terminal Point Smart 2."
      );
    }

    // Mercado Pago Point API espera el monto en centavos enteros (ej. $150.00 MXN -> 15000)
    const amountInCents = Math.round(params.amount * 100);
    if (amountInCents <= 0) {
      throw new Error("El monto a cobrar en Point debe ser mayor a $0.00.");
    }

    const body = {
      amount: amountInCents,
      description: params.description.slice(0, 120),
      additional_info: {
        external_reference: params.orderFolio,
        print_on_terminal: Boolean(params.printOnTerminal ?? false),
      },
    };

    const raw = await this.fetchJsonWithRetry(
      MP_ENDPOINTS.createIntent(deviceId),
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Idempotency-Key": params.idempotencyKey,
        },
        body: JSON.stringify(body),
      },
      2
    );

    const intentId = String(raw.id ?? "");
    if (!intentId) {
      throw new Error(
        "Mercado Pago no devolvió un ID de intención de cobro (payment-intent)."
      );
    }

    return {
      intentId,
      deviceId,
      externalReference: params.orderFolio,
      status: mapMpIntentState(raw.state ?? "OPEN"),
      mpPaymentId: this.extractPaymentId(raw),
      expiresAt: new Date(Date.now() + 2 * 60 * 1000).toISOString(),
      raw,
    };
  }

  async getPaymentIntentStatus(
    params: GetPointIntentStatusParams
  ): Promise<PointIntentResponse> {
    this.assertAccessToken();

    const raw = await this.fetchJsonWithRetry(
      MP_ENDPOINTS.getIntent(params.intentId),
      { method: "GET" },
      1
    );

    const paymentObj =
      (raw.payment as Record<string, unknown> | undefined) ?? undefined;
    const mpPaymentId = this.extractPaymentId(raw);
    let status = mapMpIntentState(raw.state);

    // Si MP devuelve FINISHED pero el pago interno fue rechazado, reflejarlo
    if (
      status === "approved" &&
      paymentObj?.status &&
      String(paymentObj.status).toLowerCase() === "rejected"
    ) {
      status = "rejected";
    }

    return {
      intentId: params.intentId,
      deviceId: String(raw.device_id ?? params.deviceId),
      externalReference: String(
        (raw.additional_info as Record<string, unknown> | undefined)
          ?.external_reference ?? ""
      ),
      status,
      mpPaymentId,
      cardLast4: paymentObj?.last_four_digits
        ? String(paymentObj.last_four_digits)
        : null,
      authorizationCode: paymentObj?.authorization_code
        ? String(paymentObj.authorization_code)
        : null,
      failureReason:
        status === "rejected"
          ? String(paymentObj?.status_detail ?? "Pago rechazado en terminal Point.")
          : null,
      raw,
    };
  }

  async cancelPaymentIntent(
    params: CancelPointIntentParams
  ): Promise<CancelPointIntentResponse> {
    this.assertAccessToken();
    const deviceId = params.deviceId || this.config.deviceId;
    if (!deviceId) {
      throw new Error("Falta MP_DEVICE_ID para cancelar la intención en terminal.");
    }

    const raw = await this.fetchJsonWithRetry(
      MP_ENDPOINTS.cancelIntent(deviceId, params.intentId),
      { method: "DELETE" },
      1
    );

    return {
      intentId: params.intentId,
      cancelled: true,
      status: "cancelled",
      raw,
    };
  }

  async listDevices(): Promise<readonly PointDeviceInfo[]> {
    this.assertAccessToken();

    const raw = await this.fetchJsonWithRetry(
      MP_ENDPOINTS.listDevices(),
      { method: "GET" },
      1
    );

    const list = Array.isArray(raw.devices)
      ? (raw.devices as Record<string, unknown>[])
      : [];

    return list.map((item) => ({
      id: String(item.id ?? ""),
      posId: item.pos_id ? String(item.pos_id) : null,
      storeId: item.store_id ? String(item.store_id) : null,
      externalPosId: item.external_pos_id ? String(item.external_pos_id) : null,
      operatingMode: String(item.operating_mode ?? "UNKNOWN"),
    }));
  }

  async healthCheck(): Promise<PointHealthCheckResult> {
    const started = Date.now();
    const env = validateMercadoPagoEnv();

    if (!this.config.accessToken) {
      return {
        ok: false,
        mode: this.mode,
        checkedAt: new Date().toISOString(),
        latencyMs: Date.now() - started,
        envAllRequiredValid: env.allRequiredValid,
        envChecks: env.checks,
        connectivity: {
          tested: false,
          userMeOk: false,
          devicesOk: false,
          configuredDeviceFound: false,
          devicesCount: 0,
          errorMessage: "MP_ACCESS_TOKEN no configurado.",
        },
        warnings: env.warnings,
      };
    }

    let userMeOk = false;
    let devicesOk = false;
    let devicesCount = 0;
    let configuredDeviceFound = false;
    let errorMessage: string | undefined;

    try {
      await this.fetchJsonWithRetry(MP_ENDPOINTS.userMe(), { method: "GET" }, 0);
      userMeOk = true;
    } catch (err) {
      errorMessage =
        err instanceof Error ? err.message : "Error al consultar /users/me.";
    }

    try {
      const devices = await this.listDevices();
      devicesOk = true;
      devicesCount = devices.length;
      configuredDeviceFound = Boolean(
        this.config.deviceId &&
          devices.some((d) => d.id === this.config.deviceId)
      );
    } catch (err) {
      const devErr =
        err instanceof Error
          ? err.message
          : "Error al listar dispositivos Point.";
      errorMessage = errorMessage ? `${errorMessage} | ${devErr}` : devErr;
    }

    const warnings = [...env.warnings];
    if (devicesOk && this.config.deviceId && !configuredDeviceFound) {
      warnings.push(
        "El MP_DEVICE_ID configurado no apareció en la lista de dispositivos Point de esta cuenta."
      );
    }

    return {
      ok: env.allRequiredValid && userMeOk && devicesOk,
      mode: this.mode,
      checkedAt: new Date().toISOString(),
      latencyMs: Date.now() - started,
      envAllRequiredValid: env.allRequiredValid,
      envChecks: env.checks,
      connectivity: {
        tested: true,
        userMeOk,
        devicesOk,
        configuredDeviceFound,
        devicesCount,
        errorMessage,
      },
      warnings,
    };
  }

  private assertAccessToken(): void {
    if (!this.config.accessToken) {
      throw new Error(
        "MP_ACCESS_TOKEN no está configurado. Define POS_PAYMENT_MODE=MOCK para pruebas locales o configura tus credenciales de Mercado Pago."
      );
    }
  }

  private extractPaymentId(raw: Record<string, unknown>): string | null {
    const paymentObj = raw.payment as Record<string, unknown> | undefined;
    if (paymentObj?.id) return String(paymentObj.id);
    if (raw.payment_id) return String(raw.payment_id);
    return null;
  }

  private async fetchJsonWithRetry(
    url: string,
    init: RequestInit,
    retries: number
  ): Promise<Record<string, unknown>> {
    let lastError: unknown;

    for (let attempt = 0; attempt <= retries; attempt++) {
      const controller = new AbortController();
      const timer = setTimeout(
        () => controller.abort(),
        this.config.requestTimeoutMs
      );

      try {
        const res = await fetch(url, {
          ...init,
          headers: {
            Authorization: `Bearer ${this.config.accessToken}`,
            Accept: "application/json",
            ...(init.headers ?? {}),
          },
          signal: controller.signal,
          cache: "no-store",
        });

        clearTimeout(timer);

        const text = await res.text();
        let parsed: Record<string, unknown> = {};
        if (text) {
          try {
            parsed = JSON.parse(text) as Record<string, unknown>;
          } catch {
            parsed = { rawText: text };
          }
        }

        if (res.ok) {
          return parsed;
        }

        const msg = String(
          parsed.message ??
            parsed.error ??
            `Mercado Pago respondió HTTP ${res.status}`
        );

        // Solo reintentar errores transitorios 5xx / 429
        if ((res.status >= 500 || res.status === 429) && attempt < retries) {
          await new Promise((r) => setTimeout(r, 400 * (attempt + 1)));
          continue;
        }

        throw new Error(`Mercado Pago (${res.status}): ${msg}`);
      } catch (err) {
        clearTimeout(timer);
        lastError = err;
        const isAbort =
          err instanceof Error && err.name === "AbortError";
        if (isAbort) {
          lastError = new Error(
            `Timeout de conexión con Mercado Pago (${this.config.requestTimeoutMs}ms).`
          );
        }
        if (attempt < retries) {
          await new Promise((r) => setTimeout(r, 400 * (attempt + 1)));
          continue;
        }
      }
    }

    throw lastError instanceof Error
      ? lastError
      : new Error("Error de comunicación con Mercado Pago.");
  }
}
