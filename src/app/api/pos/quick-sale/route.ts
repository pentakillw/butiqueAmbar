import { NextResponse, type NextRequest } from "next/server";
import type { PaymentMethod } from "@/domain/types/order.types";
import { QUICK_SALE_SKU } from "@/domain/types/pos-checkout.types";
import type { PosSaleType } from "@/domain/types/pos.types";
import { getAuthenticatedPosDbClient } from "@/lib/supabase/admin";

interface QuickSaleItemInput {
  readonly product_id?: string | null;
  readonly quantity: number;
  readonly custom_name?: string;
  readonly custom_unit_price?: number;
}

interface QuickSaleRequestBody {
  readonly branch_id?: string | null;
  readonly shift_id?: string | null;
  readonly staff_id?: string | null;
  readonly staff_name?: string;
  readonly sale_type: PosSaleType;
  readonly customer_name?: string;
  readonly customer_phone?: string;
  readonly payment_method: PaymentMethod;
  readonly amount_paid?: number;
  readonly layaway_percent?: number | null;
  readonly due_date?: string | null;
  readonly items: readonly QuickSaleItemInput[];
  readonly notes?: string;
}

const round2 = (value: number) => Math.round(value * 100) / 100;

/**
 * Registra una venta POS (contado o apartado) que incluye uno o más montos libres
 * ("Cobro rápido" sin artículo en catálogo aún), opcionalmente mezclados con artículos
 * del catálogo.
 *
 * Seguridad:
 * - Requiere sesión autenticada de administrador.
 * - Valida precios reales y stock de artículos del catálogo desde BD.
 * - No modifica stock para montos libres (`product_id: null`, `product_sku: 'VENTA-LIBRE'`).
 * - Totalmente compatible con cortes de caja, apartados, cancelaciones y finanzas.
 */
export async function POST(request: NextRequest) {
  try {
    const auth = await getAuthenticatedPosDbClient();
    if (!auth) {
      return NextResponse.json({ error: "No autorizado." }, { status: 401 });
    }

    const body = (await request.json()) as Partial<QuickSaleRequestBody>;

    if (!Array.isArray(body.items) || body.items.length === 0) {
      return NextResponse.json(
        { error: "Agrega al menos un monto o artículo a la venta." },
        { status: 400 }
      );
    }

    const saleType: PosSaleType =
      body.sale_type === "apartado" ? "apartado" : "contado";
    const paymentMethod: PaymentMethod =
      body.payment_method === "transferencia" ||
      body.payment_method === "tarjeta"
        ? body.payment_method
        : "efectivo";

    const catalogIds = Array.from(
      new Set(
        body.items
          .map((i) => i.product_id)
          .filter((id): id is string => Boolean(id))
      )
    );

    const productMap = new Map<
      string,
      {
        id: string;
        sku: string;
        name: string;
        sale_price: number;
        cost_price: number;
        commission_type: string;
        commission_value: number;
        stock: number;
      }
    >();

    if (catalogIds.length > 0) {
      const { data: productsRows, error: prodErr } = await auth.db
        .from("products")
        .select(
          "id, sku, name, sale_price, cost_price, commission_type, commission_value, stock"
        )
        .in("id", catalogIds);

      if (prodErr) {
        return NextResponse.json(
          { error: `Error al consultar productos: ${prodErr.message}` },
          { status: 500 }
        );
      }

      for (const row of (productsRows ?? []) as Array<{
        id: string;
        sku: string;
        name: string;
        sale_price: number;
        cost_price: number;
        commission_type: string;
        commission_value: number;
        stock: number;
      }>) {
        productMap.set(row.id, row);
      }
    }

    // Verificar cantidades acumuladas por producto de catálogo para no exceder stock
    const requestedQtyByProduct = new Map<string, number>();
    for (const item of body.items) {
      const qty = Math.floor(Number(item.quantity));
      if (!Number.isFinite(qty) || qty <= 0) {
        return NextResponse.json(
          { error: "Cantidad inválida en la venta." },
          { status: 400 }
        );
      }
      if (item.product_id) {
        requestedQtyByProduct.set(
          item.product_id,
          (requestedQtyByProduct.get(item.product_id) ?? 0) + qty
        );
      }
    }

    for (const [productId, totalQty] of requestedQtyByProduct.entries()) {
      const product = productMap.get(productId);
      if (!product) {
        return NextResponse.json(
          { error: "Uno de los productos seleccionados ya no existe." },
          { status: 400 }
        );
      }
      if (product.stock < totalQty) {
        return NextResponse.json(
          {
            error: `Stock insuficiente para "${product.name}" (disponible: ${product.stock}).`,
          },
          { status: 400 }
        );
      }
    }

    let subtotal = 0;
    let totalCost = 0;
    let totalCommission = 0;
    let totalProfit = 0;

    const preparedItems: Array<{
      product_id: string | null;
      product_name: string;
      product_sku: string;
      quantity: number;
      unit_sale_price: number;
      unit_cost_price: number;
      unit_commission: number;
      line_subtotal: number;
      line_net_profit: number;
    }> = [];

    for (const item of body.items) {
      const qty = Math.floor(Number(item.quantity));

      if (item.product_id) {
        const product = productMap.get(item.product_id)!;
        const unitSale = round2(Number(product.sale_price));
        const unitCost = round2(Number(product.cost_price));
        const unitCommission =
          product.commission_type === "percentage"
            ? round2((unitSale * Number(product.commission_value)) / 100)
            : round2(Number(product.commission_value));

        const lineSubtotal = round2(unitSale * qty);
        const lineCost = round2(unitCost * qty);
        const lineCommission = round2(unitCommission * qty);
        const lineProfit = round2(lineSubtotal - lineCost - lineCommission);

        subtotal = round2(subtotal + lineSubtotal);
        totalCost = round2(totalCost + lineCost);
        totalCommission = round2(totalCommission + lineCommission);
        totalProfit = round2(totalProfit + lineProfit);

        preparedItems.push({
          product_id: product.id,
          product_name: product.name,
          product_sku: product.sku,
          quantity: qty,
          unit_sale_price: unitSale,
          unit_cost_price: unitCost,
          unit_commission: unitCommission,
          line_subtotal: lineSubtotal,
          line_net_profit: lineProfit,
        });
      } else {
        const unitSale = round2(Number(item.custom_unit_price ?? 0));
        if (!Number.isFinite(unitSale) || unitSale <= 0) {
          return NextResponse.json(
            { error: "El monto del cobro rápido debe ser mayor a $0.00." },
            { status: 400 }
          );
        }

        const customName =
          item.custom_name?.trim() || "Venta rápida (sin catálogo)";
        const lineSubtotal = round2(unitSale * qty);

        subtotal = round2(subtotal + lineSubtotal);
        totalProfit = round2(totalProfit + lineSubtotal);

        preparedItems.push({
          product_id: null,
          product_name: customName,
          product_sku: QUICK_SALE_SKU,
          quantity: qty,
          unit_sale_price: unitSale,
          unit_cost_price: 0,
          unit_commission: 0,
          line_subtotal: lineSubtotal,
          line_net_profit: lineSubtotal,
        });
      }
    }

    let finalPaid: number;
    let balanceDue: number;
    let saleStatus: "Completada" | "Apartado";

    if (saleType === "apartado") {
      finalPaid = Math.min(
        subtotal,
        Math.max(0, round2(Number(body.amount_paid ?? 0)))
      );
      balanceDue = Math.max(0, round2(subtotal - finalPaid));
      saleStatus = balanceDue <= 0 ? "Completada" : "Apartado";
    } else {
      finalPaid = subtotal;
      balanceDue = 0;
      saleStatus = "Completada";
    }

    const staffName = body.staff_name?.trim() || auth.userEmail || "Administrador";

    const { data: createdSale, error: saleErr } = await auth.db
      .from("pos_sales")
      .insert({
        branch_id: body.branch_id ?? null,
        shift_id: body.shift_id ?? null,
        staff_id: body.staff_id ?? null,
        staff_name: staffName,
        sale_type: saleType,
        status: saleStatus,
        customer_name: body.customer_name?.trim() || "Público General",
        customer_phone: body.customer_phone?.trim() || "",
        payment_method: paymentMethod,
        subtotal,
        total_amount: subtotal,
        amount_paid: finalPaid,
        balance_due: balanceDue,
        layaway_percent:
          saleType === "apartado" ? (body.layaway_percent ?? null) : null,
        due_date: saleType === "apartado" ? (body.due_date ?? null) : null,
        total_cost: totalCost,
        total_commission: totalCommission,
        net_profit: totalProfit,
        stock_deducted: true,
        notes: body.notes?.trim() || "",
      })
      .select("*")
      .single();

    if (saleErr || !createdSale) {
      return NextResponse.json(
        { error: saleErr?.message ?? "No se pudo registrar la venta." },
        { status: 500 }
      );
    }

    const { error: itemsErr } = await auth.db.from("pos_sale_items").insert(
      preparedItems.map((item) => ({
        ...item,
        sale_id: createdSale.id,
      }))
    );

    if (itemsErr) {
      await auth.db.from("pos_sales").delete().eq("id", createdSale.id);
      return NextResponse.json(
        { error: `Error al guardar los conceptos de la venta: ${itemsErr.message}` },
        { status: 500 }
      );
    }

    // Descontar stock únicamente de los artículos que sí eran del catálogo
    for (const [productId, totalQty] of requestedQtyByProduct.entries()) {
      const product = productMap.get(productId)!;
      const nextStock = Math.max(0, product.stock - totalQty);
      await auth.db
        .from("products")
        .update({ stock: nextStock })
        .eq("id", productId);
    }

    if (saleType === "apartado" && finalPaid > 0) {
      await auth.db.from("layaway_payments").insert({
        sale_id: createdSale.id,
        shift_id: body.shift_id ?? null,
        staff_id: body.staff_id ?? null,
        staff_name: staffName,
        amount: finalPaid,
        payment_method: paymentMethod,
        notes: "Anticipo inicial de apartado",
      });
    }

    return NextResponse.json({ sale: createdSale }, { status: 201 });
  } catch (err) {
    const message =
      err instanceof Error
        ? err.message
        : "Error interno al registrar venta rápida.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
