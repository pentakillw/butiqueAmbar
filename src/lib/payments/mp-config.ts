export type PosPaymentRuntimeMode = "MOCK" | "SANDBOX" | "PRODUCTION";

export interface EnvCheckResult {
  readonly key: string;
  readonly present: boolean;
  readonly validFormat: boolean;
  readonly requiredInCurrentMode: boolean;
  readonly maskedPreview: string | null;
  readonly hint: string;
}

export interface MercadoPagoServerConfig {
  readonly mode: PosPaymentRuntimeMode;
  readonly accessToken: string | null;
  readonly publicKey: string | null;
  readonly userId: string | null;
  readonly storeId: string | null;
  readonly posExternalId: string | null;
  readonly deviceId: string | null;
  readonly webhookSecret: string | null;
  readonly requestTimeoutMs: number;
}

function maskSecret(value: string | undefined): string | null {
  if (!value || !value.trim()) return null;
  const trimmed = value.trim();
  if (trimmed.length <= 10) return "****";
  return `${trimmed.slice(0, 6)}...${trimmed.slice(-4)}`;
}

export function resolvePaymentRuntimeMode(): PosPaymentRuntimeMode {
  const raw = (process.env.POS_PAYMENT_MODE ?? "MOCK").trim().toUpperCase();
  if (raw === "PRODUCTION" || raw === "SANDBOX" || raw === "MOCK") {
    return raw;
  }
  return "MOCK";
}

export function getMercadoPagoServerConfig(): MercadoPagoServerConfig {
  const mode = resolvePaymentRuntimeMode();
  const userId =
    process.env.MP_USER_ID?.trim() ||
    process.env.MP_COLLECTOR_ID?.trim() ||
    null;

  const timeoutRaw = Number(process.env.MP_REQUEST_TIMEOUT_MS ?? "12000");
  const requestTimeoutMs =
    Number.isFinite(timeoutRaw) && timeoutRaw >= 2000 ? timeoutRaw : 12000;

  return {
    mode,
    accessToken: process.env.MP_ACCESS_TOKEN?.trim() || null,
    publicKey: process.env.MP_PUBLIC_KEY?.trim() || null,
    userId,
    storeId: process.env.MP_STORE_ID?.trim() || null,
    posExternalId: process.env.MP_POS_EXTERNAL_ID?.trim() || null,
    deviceId: process.env.MP_DEVICE_ID?.trim() || null,
    webhookSecret: process.env.MP_WEBHOOK_SECRET?.trim() || null,
    requestTimeoutMs,
  };
}

/**
 * Valida formato y presencia de todas las variables de entorno de Mercado Pago
 * SIN exponer valores sensibles (solo prefijo/sufijo enmascarado).
 */
export function validateMercadoPagoEnv(): {
  readonly mode: PosPaymentRuntimeMode;
  readonly allRequiredValid: boolean;
  readonly checks: readonly EnvCheckResult[];
  readonly warnings: readonly string[];
} {
  const config = getMercadoPagoServerConfig();
  const isLiveOrSandbox = config.mode !== "MOCK";
  const warnings: string[] = [];

  const accessTokenValid = Boolean(
    config.accessToken &&
      (config.accessToken.startsWith("APP_USR-") ||
        config.accessToken.startsWith("TEST-")) &&
      config.accessToken.length >= 20
  );

  const publicKeyValid = Boolean(
    config.publicKey &&
      (config.publicKey.startsWith("APP_USR-") ||
        config.publicKey.startsWith("TEST-")) &&
      config.publicKey.length >= 20
  );

  const userIdValid = Boolean(config.userId && /^\d{5,20}$/.test(config.userId));
  const deviceIdValid = Boolean(
    config.deviceId && config.deviceId.length >= 6 && !/\s/.test(config.deviceId)
  );
  const webhookSecretValid = Boolean(
    config.webhookSecret && config.webhookSecret.length >= 16
  );
  const storeIdValid = !config.storeId || config.storeId.length >= 3;
  const posExternalIdValid =
    !config.posExternalId || /^[a-zA-Z0-9_-]{3,64}$/.test(config.posExternalId);

  if (
    config.mode === "PRODUCTION" &&
    config.accessToken?.startsWith("TEST-")
  ) {
    warnings.push(
      "POS_PAYMENT_MODE=PRODUCTION pero MP_ACCESS_TOKEN inicia con TEST-."
    );
  }
  if (
    config.mode === "SANDBOX" &&
    config.accessToken?.startsWith("APP_USR-")
  ) {
    warnings.push(
      "POS_PAYMENT_MODE=SANDBOX pero MP_ACCESS_TOKEN inicia con APP_USR- (credencial de producción)."
    );
  }
  if (config.mode === "MOCK") {
    warnings.push(
      "Operando en modo MOCK: no se enviarán cobros reales a Mercado Pago Point Smart 2."
    );
  }

  const checks: EnvCheckResult[] = [
    {
      key: "MP_ACCESS_TOKEN",
      present: Boolean(config.accessToken),
      validFormat: accessTokenValid,
      requiredInCurrentMode: isLiveOrSandbox,
      maskedPreview: maskSecret(config.accessToken ?? undefined),
      hint: "Debe iniciar con APP_USR- (producción) o TEST- (prueba).",
    },
    {
      key: "MP_PUBLIC_KEY",
      present: Boolean(config.publicKey),
      validFormat: publicKeyValid,
      requiredInCurrentMode: isLiveOrSandbox,
      maskedPreview: maskSecret(config.publicKey ?? undefined),
      hint: "Clave pública de la misma aplicación en Developers de Mercado Pago.",
    },
    {
      key: "MP_USER_ID / MP_COLLECTOR_ID",
      present: Boolean(config.userId),
      validFormat: userIdValid,
      requiredInCurrentMode: isLiveOrSandbox,
      maskedPreview: config.userId ? maskSecret(config.userId) : null,
      hint: "ID numérico de la cuenta vendedora (consultar GET /users/me).",
    },
    {
      key: "MP_DEVICE_ID",
      present: Boolean(config.deviceId),
      validFormat: deviceIdValid,
      requiredInCurrentMode: isLiveOrSandbox,
      maskedPreview: config.deviceId ? maskSecret(config.deviceId) : null,
      hint: "ID de hardware obtenido vía GET /point/integration-api/devices (no adivinar del serial).",
    },
    {
      key: "MP_WEBHOOK_SECRET",
      present: Boolean(config.webhookSecret),
      validFormat: webhookSecretValid,
      requiredInCurrentMode: isLiveOrSandbox,
      maskedPreview: maskSecret(config.webhookSecret ?? undefined),
      hint: "Secreto HMAC-SHA256 configurado en Developers -> Webhooks.",
    },
    {
      key: "MP_STORE_ID",
      present: Boolean(config.storeId),
      validFormat: storeIdValid,
      requiredInCurrentMode: false,
      maskedPreview: config.storeId ?? null,
      hint: "Opcional. ID de sucursal en Stores & POS.",
    },
    {
      key: "MP_POS_EXTERNAL_ID",
      present: Boolean(config.posExternalId),
      validFormat: posExternalIdValid,
      requiredInCurrentMode: false,
      maskedPreview: config.posExternalId ?? null,
      hint: "Opcional. External ID alfanumérico de la caja en Stores & POS.",
    },
  ];

  const allRequiredValid = checks
    .filter((c) => c.requiredInCurrentMode)
    .every((c) => c.present && c.validFormat);

  return {
    mode: config.mode,
    allRequiredValid,
    checks,
    warnings,
  };
}
