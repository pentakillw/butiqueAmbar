import { NextResponse, type NextRequest } from "next/server";
import { getAuthenticatedPosDbClient } from "@/lib/supabase/admin";
import { getDailyReconciliationSummary } from "@/services/pos-checkout.service";

export async function GET(request: NextRequest) {
  try {
    const auth = await getAuthenticatedPosDbClient();
    if (!auth) {
      return NextResponse.json({ error: "No autorizado." }, { status: 401 });
    }

    const dateParam = request.nextUrl.searchParams.get("date") ?? undefined;
    const summary = await getDailyReconciliationSummary(auth.db, dateParam);

    return NextResponse.json({ summary });
  } catch (err) {
    const message =
      err instanceof Error
        ? err.message
        : "Error al generar resumen de conciliación diaria.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const auth = await getAuthenticatedPosDbClient();
    if (!auth) {
      return NextResponse.json({ error: "No autorizado." }, { status: 401 });
    }

    const body = (await request.json()) as {
      alert_id?: string;
      status?: "investigating" | "resolved" | "refunded";
      resolution_notes?: string;
      resolved_by?: string;
    };

    if (!body.alert_id || !body.status) {
      return NextResponse.json(
        { error: "Se requieren alert_id y status." },
        { status: 400 }
      );
    }

    const { data, error } = await auth.db
      .from("reconciliation_alerts")
      .update({
        status: body.status,
        resolution_notes: body.resolution_notes?.trim() ?? "",
        resolved_by: body.resolved_by?.trim() || auth.userEmail,
        resolved_at:
          body.status === "resolved" || body.status === "refunded"
            ? new Date().toISOString()
            : null,
      })
      .eq("id", body.alert_id)
      .select("*")
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ alert: data });
  } catch (err) {
    const message =
      err instanceof Error
        ? err.message
        : "Error al actualizar alerta de conciliación.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
