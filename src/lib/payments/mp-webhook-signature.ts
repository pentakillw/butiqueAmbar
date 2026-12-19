import crypto from "node:crypto";

export interface WebhookSignatureVerificationInput {
  readonly xSignature: string | null;
  readonly xRequestId: string | null;
  readonly dataId: string | null;
  readonly secret: string | null;
}

export interface WebhookSignatureVerificationResult {
  readonly valid: boolean;
  readonly reason: string;
}

/**
 * Valida la firma HMAC-SHA256 de webhooks entrantes de Mercado Pago.
 * Formato oficial del header `x-signature`: `ts=1704908010,v1=618c85345248dd82...`
 * Manifest oficial: `id:[data.id];request-id:[x-request-id];ts:[ts];`
 */
export function verifyMercadoPagoWebhookSignature(
  input: WebhookSignatureVerificationInput
): WebhookSignatureVerificationResult {
  if (!input.secret) {
    return {
      valid: false,
      reason: "MP_WEBHOOK_SECRET no está configurado en el servidor.",
    };
  }

  if (!input.xSignature) {
    return {
      valid: false,
      reason: "Falta el encabezado x-signature.",
    };
  }

  const parts = input.xSignature.split(",").map((part) => part.trim());
  let ts: string | null = null;
  let v1: string | null = null;

  for (const part of parts) {
    const [key, value] = part.split("=");
    if (key?.trim() === "ts" && value) ts = value.trim();
    if (key?.trim() === "v1" && value) v1 = value.trim();
  }

  if (!ts || !v1) {
    return {
      valid: false,
      reason: "Encabezado x-signature malformado (faltan ts o v1).",
    };
  }

  const manifestSegments: string[] = [];
  if (input.dataId) {
    manifestSegments.push(`id:${input.dataId.toLowerCase()};`);
  }
  if (input.xRequestId) {
    manifestSegments.push(`request-id:${input.xRequestId};`);
  }
  manifestSegments.push(`ts:${ts};`);

  const manifest = manifestSegments.join("");
  const computed = crypto
    .createHmac("sha256", input.secret)
    .update(manifest)
    .digest("hex");

  const expectedBuf = Buffer.from(computed, "hex");
  const receivedBuf = Buffer.from(v1, "hex");

  if (
    expectedBuf.length !== receivedBuf.length ||
    !crypto.timingSafeEqual(expectedBuf, receivedBuf)
  ) {
    return {
      valid: false,
      reason: "La firma HMAC v1 no coincide con el manifest esperado.",
    };
  }

  return {
    valid: true,
    reason: "Firma HMAC válida.",
  };
}
