import { NextResponse, type NextRequest } from "next/server";
import {
  QUICK_SALE_SKU,
  type CreatePosOrderPayload,
} from "@/domain/types/pos-checkout.types";
import { getAuthenticatedPosDbClient } from "@/lib/supabase/admin";
import { getPosOrderWithDetails } from "@/services/pos-checkout.service";

const round2 = (value: number) => Math.round(value * 100) / 100;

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
        { error: "Agrega al menos un artículo o monto a la orden." },
        { status: 400 }
      );
    }

    const hasCustomItems = body.items.some((item) => !item.product_id);

    // Flujo clásico 100% intacto cuando todos los artículos pertenecen al catálogo
    if (!hasCustomItems) {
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
    }

    // Flujo seguro para órdenes que incluyen cobro rápido (monto libre sin catálogo)
    const catalogProductIds = Array.from(
      new Set(
        body.items
          .map((item) => item.product_id)
          .filter((id): id is string => Boolean(id))
      )
    );

    const productMap = new Map<
      string,
      {
        id: string;
        sku: string;
        name: string;
        size: string | null;
        color: string | null;
        sale_price: number;
        cost_price: number;
        stock: number;
        is_active: boolean;
      }
    >();

    if (catalogProductIds.length > 0) {
      const { data: dbProducts, error: prodErr } = await auth.db
        .from("products")
        .select("id, sku, name, size, color, sale_price, cost_price, stock, is_active")
        .in("id", catalogProductIds);

      if (prodErr) {
        return NextResponse.json(
          { error: `Error al validar catálogo: ${prodErr.message}` },
          { status: 500 }
        );
      }

      for (const row of (dbProducts ?? []) as Array<{
        id: string;
        sku: string;
        name: string;
        size: string | null;
        color: string | null;
        sale_price: number;
        cost_price: number;
        stock: number;
        is_active: boolean;
      }>) {
        productMap.set(row.id, row);
      }
    }

    let subtotal = 0;
    let itemDiscountsSum = 0;
    const preparedItems: Array<{
      product_id: string | null;
      product_sku: string;
      product_name: string;
      product_size: string | null;
      product_color: string | null;
      quantity: number;
      unit_price: number;
      unit_cost: number;
      discount_amount: number;
      line_subtotal: number;
      line_total: number;
    }> = [];

    for (const item of body.items) {
      const qty = Math.floor(Number(item.quantity));
      if (!Number.isFinite(qty) || qty <= 0) {
        return NextResponse.json(
          { error: "Cantidad inválida en la orden." },
          { status: 400 }
        );
      }

      if (item.product_id) {
        const product = productMap.get(item.product_id);
        if (!product || !product.is_active) {
          return NextResponse.json(
            { error: "Uno de los productos del catálogo no existe o está inactivo." },
            { status: 400 }
          );
        }
        if (product.stock < qty) {
          return NextResponse.json(
            {
              error: `Stock insuficiente para "${product.name}" (disponible: ${product.stock}).`,
            },
            { status: 400 }
          );
        }

        const unitPrice = round2(Number(product.sale_price));
        const lineSubtotal = round2(unitPrice * qty);
        const itemDiscount = Math.min(
          lineSubtotal,
          Math.max(0, round2(Number(item.discount_amount ?? 0)))
        );
        const lineTotal = round2(lineSubtotal - itemDiscount);

        subtotal = round2(subtotal + lineSubtotal);
        itemDiscountsSum = round2(itemDiscountsSum + itemDiscount);

        preparedItems.push({
          product_id: product.id,
          product_sku: product.sku,
          product_name: product.name,
          product_size: item.size?.trim() || product.size || null,
          product_color: item.color?.trim() || product.color || null,
          quantity: qty,
          unit_price: unitPrice,
          unit_cost: round2(Number(product.cost_price)),
          discount_amount: itemDiscount,
          line_subtotal: lineSubtotal,
          line_total: lineTotal,
        });
      } else {
        const unitPrice = round2(Number(item.custom_unit_price ?? 0));
        if (!Number.isFinite(unitPrice) || unitPrice <= 0) {
          return NextResponse.json(
            { error: "El monto del cobro rápido debe ser mayor a $0.00." },
            { status: 400 }
          );
        }

        const customName =
          item.custom_name?.trim() || "Venta rápida (sin catálogo)";
        const lineSubtotal = round2(unitPrice * qty);
        const itemDiscount = Math.min(
          lineSubtotal,
          Math.max(0, round2(Number(item.discount_amount ?? 0)))
        );
        const lineTotal = round2(lineSubtotal - itemDiscount);

        subtotal = round2(subtotal + lineSubtotal);
        itemDiscountsSum = round2(itemDiscountsSum + itemDiscount);

        preparedItems.push({
          product_id: null,
          product_sku: QUICK_SALE_SKU,
          product_name: customName,
          product_size: item.size?.trim() || null,
          product_color: item.color?.trim() || null,
          quantity: qty,
          unit_price: unitPrice,
          unit_cost: 0,
          discount_amount: itemDiscount,
          line_subtotal: lineSubtotal,
          line_total: lineTotal,
        });
      }
    }

    const globalDiscount = Math.max(0, round2(Number(body.global_discount ?? 0)));
    const totalDiscount = Math.min(subtotal, round2(itemDiscountsSum + globalDiscount));
    const totalAmount = Math.max(0, round2(subtotal - totalDiscount));

    const { data: createdOrder, error: orderErr } = await auth.db
      .from("pos_orders")
      .insert({
        branch_id: body.branch_id ?? null,
        shift_id: body.shift_id ?? null,
        staff_id: body.staff_id ?? null,
        staff_name: body.staff_name?.trim() || auth.userEmail,
        customer_name: body.customer_name?.trim() || "Público General",
        customer_phone: body.customer_phone?.trim() || "",
        status: "pending_payment",
        payment_mode: body.payment_mode ?? "cash",
        subtotal,
        discount_total: totalDiscount,
        total_amount: totalAmount,
        notes: body.notes?.trim() || "",
      })
      .select("*")
      .single();

    if (orderErr || !createdOrder) {
      return NextResponse.json(
        { error: orderErr?.message ?? "No se pudo crear la orden POS." },
        { status: 500 }
      );
    }

    const { error: itemsErr } = await auth.db.from("pos_order_items").insert(
      preparedItems.map((item) => ({
        ...item,
        order_id: createdOrder.id,
      }))
    );

    if (itemsErr) {
      await auth.db.from("pos_orders").delete().eq("id", createdOrder.id);
      return NextResponse.json(
        { error: `No se pudieron guardar los conceptos de la orden: ${itemsErr.message}` },
        { status: 500 }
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
