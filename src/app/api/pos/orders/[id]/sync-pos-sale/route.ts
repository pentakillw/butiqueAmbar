import { NextResponse, type NextRequest } from "next/server";
import { getAuthenticatedPosDbClient } from "@/lib/supabase/admin";
import { getPosOrderWithDetails } from "@/services/pos-checkout.service";

interface SyncPosSaleBody {
  readonly branch_id?: string | null;
  readonly shift_id?: string | null;
  readonly staff_id?: string | null;
  readonly staff_name?: string;
  readonly sale_type?: "contado" | "apartado";
  readonly amount_paid?: number;
  readonly layaway_percent?: number | null;
  readonly due_date?: string | null;
  readonly notes?: string;
}

/**
 * Sincroniza una orden `pos_orders` YA PAGADA (donde el stock YA fue descontado
 * atómicamente por `finalize_pos_order_paid_atomic`) hacia `pos_sales` + `pos_sale_items`
 * SIN volver a descontar inventario, para mantener al día el turno de caja,
 * el historial de ventas y los estados financieros en `/admin/pos`.
 */
export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await getAuthenticatedPosDbClient();
    if (!auth) {
      return NextResponse.json({ error: "No autorizado." }, { status: 401 });
    }

    const { id: orderId } = await context.params;
    const body = (await request.json().catch(() => ({}))) as SyncPosSaleBody;

    const order = await getPosOrderWithDetails(auth.db, orderId);
    if (!order) {
      return NextResponse.json(
        { error: "Orden POS no encontrada." },
        { status: 404 }
      );
    }

    const isAllowedLayawayPartial =
      body.sale_type === "apartado" && order.status === "partially_paid";

    if (order.status !== "paid" && !isAllowedLayawayPartial) {
      return NextResponse.json(
        { error: "La orden aún no tiene un pago aprobado." },
        { status: 409 }
      );
    }

    // Idempotencia: evitar duplicar el registro en `pos_sales` si ya se sincronizó este folio
    const { data: existingSale } = await auth.db
      .from("pos_sales")
      .select("id, folio")
      .eq("folio", order.folio)
      .maybeSingle();

    if (existingSale) {
      return NextResponse.json({ sale: existingSale, alreadySynced: true });
    }

    const approvedPayments = order.payments.filter(
      (p) => p.status === "approved"
    );
    const primaryPayment = approvedPayments[0];
    const mappedPaymentMethod: "efectivo" | "transferencia" | "tarjeta" =
      primaryPayment?.method === "cash"
        ? "efectivo"
        : primaryPayment?.method === "transfer"
          ? "transferencia"
          : "tarjeta";

    const saleType = body.sale_type ?? "contado";
    const totalAmount = Number(order.total_amount);
    const amountPaid =
      saleType === "apartado"
        ? Math.min(totalAmount, Math.max(0, Number(body.amount_paid ?? order.amount_paid)))
        : totalAmount;
    const balanceDue = Math.max(0, Math.round((totalAmount - amountPaid) * 100) / 100);
    const saleStatus =
      saleType === "apartado" && balanceDue > 0 ? "Apartado" : "Completada";

    // Calcular costos y comisiones reales desde `products` para mantener reportes financieros exactos
    const productIds = order.items
      .map((i) => i.product_id)
      .filter((id): id is string => Boolean(id));

    const { data: productsRows } =
      productIds.length > 0
        ? await auth.db
            .from("products")
            .select("id, cost_price, commission_type, commission_value")
            .in("id", productIds)
        : { data: [] };

    const productMap = new Map<
      string,
      {
        cost_price: number;
        commission_type: string;
        commission_value: number;
      }
    >();
    for (const row of (productsRows ?? []) as Array<{
      id: string;
      cost_price: number;
      commission_type: string;
      commission_value: number;
    }>) {
      productMap.set(row.id, row);
    }

    let totalCost = 0;
    let totalCommission = 0;
    let totalProfit = 0;

    const saleItemPayloads = order.items.map((item) => {
      const prod = item.product_id ? productMap.get(item.product_id) : undefined;
      const unitCost = prod ? Number(prod.cost_price) : Number(item.unit_cost);
      const unitSale = Number(item.unit_price);
      const unitCommission = prod
        ? prod.commission_type === "percentage"
          ? Math.round(((unitSale * Number(prod.commission_value)) / 100) * 100) / 100
          : Math.round(Number(prod.commission_value) * 100) / 100
        : 0;

      const lineSubtotal = Number(item.line_total);
      const lineCost = Math.round(unitCost * item.quantity * 100) / 100;
      const lineCommission =
        Math.round(unitCommission * item.quantity * 100) / 100;
      const lineNetProfit =
        Math.round((lineSubtotal - lineCost - lineCommission) * 100) / 100;

      totalCost += lineCost;
      totalCommission += lineCommission;
      totalProfit += lineNetProfit;

      return {
        product_id: item.product_id,
        product_name: item.product_name,
        product_sku: item.product_sku,
        quantity: item.quantity,
        unit_sale_price: unitSale,
        unit_cost_price: unitCost,
        unit_commission: unitCommission,
        line_subtotal: lineSubtotal,
        line_net_profit: lineNetProfit,
      };
    });

    // Si fue un apartado aprobado parcialmente en Point y el stock aún no se había descontado,
    // apartar y descontar del inventario ahora mismo de forma segura (sin doble descuento).
    if (!order.stock_deducted) {
      const staffLabel = body.staff_name ?? order.staff_name;
      for (const item of order.items) {
        if (!item.product_id) continue;

        const { data: prodRow } = await auth.db
          .from("products")
          .select("id, name, stock")
          .eq("id", item.product_id)
          .maybeSingle();

        if (!prodRow) continue;

        const stockBefore = Number(prodRow.stock);
        const stockAfter = Math.max(0, stockBefore - item.quantity);

        await auth.db
          .from("products")
          .update({ stock: stockAfter })
          .eq("id", prodRow.id);

        await auth.db.from("inventory_movements").insert({
          product_id: prodRow.id,
          order_id: order.id,
          movement_type: "sale_deduction",
          quantity_delta: -item.quantity,
          stock_before: stockBefore,
          stock_after: stockAfter,
          reason: `Apartado POS confirmado ${order.folio}`,
          staff_name: staffLabel,
        });
      }

      await auth.db
        .from("pos_orders")
        .update({
          stock_deducted: true,
          stock_deducted_at: new Date().toISOString(),
        })
        .eq("id", order.id);
    }

    const mpRefParts = [
      primaryPayment?.external_payment_id
        ? `MP Point ID: ${primaryPayment.external_payment_id}`
        : "",
      primaryPayment?.card_last4 ? `••••${primaryPayment.card_last4}` : "",
      primaryPayment?.authorization_code
        ? `Auth: ${primaryPayment.authorization_code}`
        : "",
    ].filter(Boolean);
    const mpRefText = mpRefParts.join(" · ");

    const combinedNotes = [body.notes?.trim() || order.notes, mpRefText]
      .filter(Boolean)
      .join(" | ");

    const { data: createdSale, error: saleErr } = await auth.db
      .from("pos_sales")
      .insert({
        folio: order.folio,
        branch_id: body.branch_id ?? order.branch_id,
        shift_id: body.shift_id ?? order.shift_id,
        staff_id: body.staff_id ?? order.staff_id,
        staff_name: body.staff_name ?? order.staff_name,
        sale_type: saleType,
        status: saleStatus,
        customer_name: order.customer_name,
        customer_phone: order.customer_phone,
        payment_method: mappedPaymentMethod,
        subtotal: Number(order.subtotal),
        total_amount: totalAmount,
        amount_paid: amountPaid,
        balance_due: balanceDue,
        layaway_percent: saleType === "apartado" ? (body.layaway_percent ?? null) : null,
        due_date: saleType === "apartado" ? (body.due_date ?? null) : null,
        total_cost: Math.round(totalCost * 100) / 100,
        total_commission: Math.round(totalCommission * 100) / 100,
        net_profit: Math.round(totalProfit * 100) / 100,
        stock_deducted: true,
        notes: combinedNotes,
      })
      .select("*")
      .single();

    if (saleErr || !createdSale) {
      return NextResponse.json(
        { error: saleErr?.message ?? "No se pudo sincronizar venta POS." },
        { status: 500 }
      );
    }

    if (saleItemPayloads.length > 0) {
      await auth.db.from("pos_sale_items").insert(
        saleItemPayloads.map((item) => ({
          ...item,
          sale_id: createdSale.id,
        }))
      );
    }

    if (saleType === "apartado" && amountPaid > 0) {
      await auth.db.from("layaway_payments").insert({
        sale_id: createdSale.id,
        shift_id: body.shift_id ?? order.shift_id,
        staff_id: body.staff_id ?? order.staff_id,
        staff_name: body.staff_name ?? order.staff_name,
        amount: amountPaid,
        payment_method: mappedPaymentMethod,
        notes: combinedNotes || "Anticipo inicial de apartado (Point Smart 2)",
      });
    }

    return NextResponse.json({ sale: createdSale }, { status: 201 });
  } catch (err) {
    const message =
      err instanceof Error
        ? err.message
        : "Error al sincronizar venta POS con caja.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
