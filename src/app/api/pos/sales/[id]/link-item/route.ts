import { NextResponse, type NextRequest } from "next/server";
import { getAuthenticatedPosDbClient } from "@/lib/supabase/admin";

interface LinkItemRequestBody {
  readonly sale_item_id: string;
  readonly product_id: string;
  readonly deduct_stock?: boolean;
  readonly staff_name?: string;
}

const round2 = (value: number) => Math.round(value * 100) / 100;

/**
 * Asocia un concepto de "Cobro rápido" (sin artículo del catálogo, `product_id IS NULL`)
 * a un producto ya registrado en `products`.
 *
 * Garantías de seguridad e integridad:
 * 1. NUNCA altera el monto cobrado (`total_amount`, `amount_paid`, `balance_due`) ni el corte de caja.
 * 2. Recalcula de forma exacta `unit_cost_price`, `unit_commission`, `line_net_profit` del ítem
 *    y los totales de costo, comisión y utilidad neta en `pos_sales`.
 * 3. Usa guarda optimista (`product_id IS NULL`) para impedir doble asociación o doble descuento de stock.
 * 4. Permite elegir explícitamente si descontar stock (útil si el inventario se capturó antes o después).
 * 5. Registra movimiento en `inventory_movements` (cuando descuenta stock) y traza en `pos_audit_logs`.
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

    const { id: saleId } = await context.params;
    const body = (await request.json()) as Partial<LinkItemRequestBody>;

    if (!body.sale_item_id || !body.product_id) {
      return NextResponse.json(
        { error: "Debes seleccionar el concepto de la venta y el artículo del catálogo." },
        { status: 400 }
      );
    }

    const deductStock = Boolean(body.deduct_stock ?? true);
    const staffName = body.staff_name?.trim() || auth.userEmail || "Administrador";

    // 1. Validar que la venta existe y no está cancelada
    const { data: sale, error: saleErr } = await auth.db
      .from("pos_sales")
      .select("*")
      .eq("id", saleId)
      .maybeSingle();

    if (saleErr || !sale) {
      return NextResponse.json(
        { error: "Venta POS no encontrada." },
        { status: 404 }
      );
    }

    if (sale.status === "Cancelada") {
      return NextResponse.json(
        { error: "No se pueden asociar artículos a una venta cancelada." },
        { status: 409 }
      );
    }

    // 2. Validar el concepto dentro de la venta
    const { data: saleItem, error: itemErr } = await auth.db
      .from("pos_sale_items")
      .select("*")
      .eq("id", body.sale_item_id)
      .eq("sale_id", saleId)
      .maybeSingle();

    if (itemErr || !saleItem) {
      return NextResponse.json(
        { error: "Concepto de venta no encontrado." },
        { status: 404 }
      );
    }

    if (saleItem.product_id !== null) {
      return NextResponse.json(
        { error: "Este concepto ya fue asociado anteriormente a un artículo." },
        { status: 409 }
      );
    }

    // 3. Validar el producto destino
    const { data: product, error: prodErr } = await auth.db
      .from("products")
      .select("*")
      .eq("id", body.product_id)
      .maybeSingle();

    if (prodErr || !product) {
      return NextResponse.json(
        { error: "El artículo seleccionado no existe en el catálogo." },
        { status: 404 }
      );
    }

    const quantity = Number(saleItem.quantity);
    const stockBefore = Number(product.stock);

    if (deductStock && stockBefore < quantity) {
      return NextResponse.json(
        {
          error: `Stock insuficiente para "${product.name}" (disponible: ${stockBefore}, vendido: ${quantity}). Desactiva "Descontar del stock" si ya capturaste tu inventario físico sin esta pieza.`,
        },
        { status: 400 }
      );
    }

    // 4. Calcular costo, comisión y utilidad neta reales conservando el precio cobrado
    const unitSalePrice = round2(Number(saleItem.unit_sale_price));
    const lineSubtotal = round2(Number(saleItem.line_subtotal));
    const unitCostPrice = round2(Number(product.cost_price));
    const unitCommission =
      product.commission_type === "percentage"
        ? round2((unitSalePrice * Number(product.commission_value)) / 100)
        : round2(Number(product.commission_value));

    const lineCost = round2(unitCostPrice * quantity);
    const lineCommission = round2(unitCommission * quantity);
    const lineNetProfit = round2(lineSubtotal - lineCost - lineCommission);

    const previousConceptName = String(saleItem.product_name);

    // 5. Actualización con guarda optimista (`product_id IS NULL`) contra doble clic / concurrencia
    const { data: updatedItem, error: updateItemErr } = await auth.db
      .from("pos_sale_items")
      .update({
        product_id: product.id,
        product_name: product.name,
        product_sku: product.sku,
        unit_cost_price: unitCostPrice,
        unit_commission: unitCommission,
        line_net_profit: lineNetProfit,
      })
      .eq("id", saleItem.id)
      .eq("sale_id", saleId)
      .is("product_id", null)
      .select("*")
      .maybeSingle();

    if (updateItemErr || !updatedItem) {
      return NextResponse.json(
        {
          error:
            updateItemErr?.message ??
            "Este concepto ya fue asociado por otro usuario. Recarga el historial.",
        },
        { status: 409 }
      );
    }

    // 6. Descontar stock si se solicitó
    let stockAfter = stockBefore;
    if (deductStock) {
      stockAfter = Math.max(0, stockBefore - quantity);
      const { error: stockErr } = await auth.db
        .from("products")
        .update({ stock: stockAfter })
        .eq("id", product.id);

      if (stockErr) {
        // Revertir la asociación si falló la actualización de stock
        await auth.db
          .from("pos_sale_items")
          .update({
            product_id: null,
            product_name: previousConceptName,
            product_sku: saleItem.product_sku,
            unit_cost_price: saleItem.unit_cost_price,
            unit_commission: saleItem.unit_commission,
            line_net_profit: saleItem.line_net_profit,
          })
          .eq("id", saleItem.id);

        return NextResponse.json(
          { error: `No se pudo actualizar el stock: ${stockErr.message}` },
          { status: 500 }
        );
      }

      // Registrar en kardex de inventario (si la tabla está habilitada)
      await auth.db.from("inventory_movements").insert({
        product_id: product.id,
        order_id: null,
        movement_type: "sale_deduction",
        quantity_delta: -quantity,
        stock_before: stockBefore,
        stock_after: stockAfter,
        reason: `Asociación posterior de venta rápida ${sale.folio}`,
        staff_name: staffName,
      });
    }

    // 7. Recalcular totales de costos, comisiones y utilidad en `pos_sales`
    //    (SIN tocar subtotal, total_amount, amount_paid ni balance_due)
    const { data: allItems } = await auth.db
      .from("pos_sale_items")
      .select("quantity, unit_cost_price, unit_commission, line_net_profit")
      .eq("sale_id", saleId);

    let newTotalCost = 0;
    let newTotalCommission = 0;
    let newNetProfit = 0;

    for (const row of (allItems ?? []) as Array<{
      quantity: number;
      unit_cost_price: number;
      unit_commission: number;
      line_net_profit: number;
    }>) {
      newTotalCost = round2(
        newTotalCost + Number(row.unit_cost_price) * Number(row.quantity)
      );
      newTotalCommission = round2(
        newTotalCommission + Number(row.unit_commission) * Number(row.quantity)
      );
      newNetProfit = round2(newNetProfit + Number(row.line_net_profit));
    }

    const { data: updatedSale } = await auth.db
      .from("pos_sales")
      .update({
        total_cost: newTotalCost,
        total_commission: newTotalCommission,
        net_profit: newNetProfit,
      })
      .eq("id", saleId)
      .select("*")
      .single();

    // 8. Sincronizar también `pos_order_items` si existe una orden Point con el mismo folio
    const { data: matchingPosOrder } = await auth.db
      .from("pos_orders")
      .select("id")
      .eq("folio", sale.folio)
      .maybeSingle();

    if (matchingPosOrder) {
      const { data: matchingOrderItem } = await auth.db
        .from("pos_order_items")
        .select("id")
        .eq("order_id", matchingPosOrder.id)
        .is("product_id", null)
        .eq("quantity", quantity)
        .eq("unit_price", unitSalePrice)
        .limit(1)
        .maybeSingle();

      if (matchingOrderItem) {
        await auth.db
          .from("pos_order_items")
          .update({
            product_id: product.id,
            product_sku: product.sku,
            product_name: product.name,
            product_size: product.size ?? null,
            product_color: product.color ?? null,
            unit_cost: unitCostPrice,
          })
          .eq("id", matchingOrderItem.id);
      }
    }

    // 9. Registrar en bitácora de auditoría
    await auth.db.from("pos_audit_logs").insert({
      action: "LINK_CUSTOM_SALE_ITEM",
      entity_type: "pos_sale_items",
      entity_id: saleItem.id,
      requested_by: staffName,
      authorized_by: staffName,
      reason: `Asociado "${previousConceptName}" -> "${product.name}" (${product.sku})`,
      metadata: {
        sale_id: saleId,
        folio: sale.folio,
        previous_name: previousConceptName,
        product_id: product.id,
        product_sku: product.sku,
        quantity,
        unit_sale_price: unitSalePrice,
        unit_cost_price: unitCostPrice,
        deduct_stock: deductStock,
        stock_before: stockBefore,
        stock_after: stockAfter,
      },
    });

    return NextResponse.json({
      sale: updatedSale,
      item: updatedItem,
      productStockAfter: stockAfter,
      deductedStock: deductStock,
    });
  } catch (err) {
    const message =
      err instanceof Error
        ? err.message
        : "Error interno al asociar el artículo a la venta.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
