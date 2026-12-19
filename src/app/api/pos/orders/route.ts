import { NextResponse, type NextRequest } from "next/server";
import type { CreatePosOrderPayload } from "@/domain/types/pos-checkout.types";
import { getAuthenticatedPosDbClient } from "@/lib/supabase/admin";
import { getPosOrderWithDetails } from "@/services/pos-checkout.service";

export async function GET(request: NextRequest) {
  try {
    const auth = await getAuthenticatedPosDbClient();
    if (!auth) {
      return NextResponse.json({ error: "No autorizado." }, { status: 401 });
    }

    const limitParam = Number(request.nextUrl.searchParams.get("limit") ?? "25");
    const limit = Math.min(100, Math.max(1, Number.isFinite(limitParam) ? limitParam : 25));

    const { data: orders, error } = await auth.db
      .from("pos_orders")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(limit);

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ orders: orders ?? [] });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Error al listar órdenes POS.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const auth = await getAuthenticatedPosDbClient();
    if (!auth) {
      return NextResponse.json({ error: "No autorizado." }, { status: 401 });
    }

    const body = (await request.json()) as Partial<CreatePosOrderPayload>;

    if (!Array.isArray(body.items) || body.items.length === 0) {
      return NextResponse.json(
        { error: "Agrega al menos un artículo del catálogo a la orden." },
        { status: 400 }
      );
    }

    const { data: createdOrder, error: rpcError } = await auth.db.rpc(
      "create_pos_order_pending",
      {
        p_branch_id: body.branch_id ?? null,
        p_shift_id: body.shift_id ?? null,
        p_staff_id: body.staff_id ?? null,
        p_staff_name: body.staff_name ?? auth.userEmail,
        p_customer_name: body.customer_name ?? "Público General",
        p_customer_phone: body.customer_phone ?? "",
        p_payment_mode: body.payment_mode ?? "cash",
        p_global_discount: Number(body.global_discount ?? 0),
        p_notes: body.notes ?? "",
        p_items: body.items.map((item) => ({
          product_id: item.product_id,
          quantity: item.quantity,
          discount_amount: Number(item.discount_amount ?? 0),
          size: item.size ?? null,
          color: item.color ?? null,
        })),
      }
    );

    if (rpcError || !createdOrder) {
      return NextResponse.json(
        { error: rpcError?.message ?? "No se pudo crear la orden POS." },
        { status: 400 }
      );
    }

    const fullOrder = await getPosOrderWithDetails(auth.db, createdOrder.id);

    return NextResponse.json({ order: fullOrder }, { status: 201 });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Error interno al crear orden POS.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
