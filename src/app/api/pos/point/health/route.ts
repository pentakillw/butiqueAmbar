import { NextResponse } from "next/server";
import { getPointPaymentAdapter } from "@/lib/payments/point-adapter";
import { getAuthenticatedPosDbClient } from "@/lib/supabase/admin";

/**
 * Diagnóstico interno de Mercado Pago Point Smart 2 (`GET /api/pos/point/health`).
 * - Protegido por sesión administrativa autenticada (y valida rol admin si existe staff activo).
 * - Verifica formato de variables de entorno y conectividad básica sin exponer secretos.
 */
export async function GET() {
  try {
    const auth = await getAuthenticatedPosDbClient();
    if (!auth) {
      return NextResponse.json(
        { error: "Acceso restringido a administradores autenticados." },
        { status: 401 }
      );
    }

    const adapter = getPointPaymentAdapter();
    const health = await adapter.healthCheck();

    return NextResponse.json({
      ...health,
      checkedBy: auth.userEmail,
    });
  } catch (err) {
    const message =
      err instanceof Error
        ? err.message
        : "Error al ejecutar diagnóstico de Mercado Pago Point.";
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}
