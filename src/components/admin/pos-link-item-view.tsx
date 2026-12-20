"use client";

import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Link2,
  Package,
  Search,
  ShieldCheck,
} from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ProductImage } from "@/components/ui/product-image";
import type {
  PosSaleItem,
  PosSaleWithDetails,
} from "@/domain/types/pos.types";
import type { Product } from "@/domain/types/product.types";
import { financialCalculatorService } from "@/services/financial-calculator.service";

interface PosLinkItemViewProps {
  readonly sale: PosSaleWithDetails;
  readonly item: PosSaleItem;
  readonly products: readonly Product[];
  readonly staffName: string;
  readonly onClose: () => void;
  readonly onLinked: (result: {
    readonly productId: string;
    readonly productName: string;
    readonly productStockAfter: number;
    readonly deductedStock: boolean;
  }) => Promise<void> | void;
}

export function PosLinkItemView({
  sale,
  item,
  products,
  staffName,
  onClose,
  onLinked,
}: PosLinkItemViewProps) {
  const [search, setSearch] = useState("");
  const [selectedProductId, setSelectedProductId] = useState<string>("");
  const [deductStock, setDeductStock] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter((p) => {
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q)
      );
    });
  }, [products, search]);

  const selectedProduct = useMemo(
    () => products.find((p) => p.id === selectedProductId) ?? null,
    [products, selectedProductId]
  );

  const hasEnoughStock = selectedProduct
    ? selectedProduct.stock >= item.quantity
    : false;

  const handleSelectProduct = (product: Product) => {
    setSelectedProductId(product.id);
    setDeductStock(product.stock >= item.quantity);
    setErrorMessage(null);
  };

  const estimatedProfit = useMemo(() => {
    if (!selectedProduct) return null;
    const unitSale = Number(item.unit_sale_price);
    const unitCost = Number(selectedProduct.cost_price);
    const unitCommission =
      selectedProduct.commission_type === "percentage"
        ? (unitSale * Number(selectedProduct.commission_value)) / 100
        : Number(selectedProduct.commission_value);

    const lineCost = unitCost * item.quantity;
    const lineCommission = unitCommission * item.quantity;
    return financialCalculatorService.roundCurrency(
      Number(item.line_subtotal) - lineCost - lineCommission
    );
  }, [selectedProduct, item]);

  const handleConfirmLink = async () => {
    if (!selectedProduct) return;
    setErrorMessage(null);
    setIsSubmitting(true);

    try {
      const response = await fetch(`/api/pos/sales/${sale.id}/link-item`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sale_item_id: item.id,
          product_id: selectedProduct.id,
          deduct_stock: deductStock && hasEnoughStock,
          staff_name: staffName,
        }),
      });

      const data = (await response.json()) as {
        error?: string;
        productStockAfter?: number;
        deductedStock?: boolean;
      };

      if (!response.ok) {
        throw new Error(
          data.error || "No se pudo asociar el artículo a la venta."
        );
      }

      await onLinked({
        productId: selectedProduct.id,
        productName: selectedProduct.name,
        productStockAfter: data.productStockAfter ?? selectedProduct.stock,
        deductedStock: Boolean(data.deductedStock),
      });
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : "Error inesperado al asociar el artículo."
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <div className="flex flex-col gap-3">
        <button
          type="button"
          onClick={onClose}
          className="inline-flex w-fit items-center gap-2 rounded-full border border-[#E4E4E7] bg-white px-4 py-2 text-xs font-bold text-[#18181B] shadow-2xs transition-colors hover:border-[#E11D62] hover:text-[#E11D62] active:scale-95"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Volver al historial de ventas</span>
        </button>

        <div>
          <p className="text-fluid-eyebrow font-extrabold uppercase text-[#E11D62]">
            Regularización de Cobro Rápido
          </p>
          <h1 className="text-fluid-title mt-1 font-extrabold text-[#18181B]">
            Asociar artículo a {sale.folio}
          </h1>
          <p className="mt-1 text-xs text-[#52525B]">
            Vincula este cobro libre con el producto ya registrado en tu
            inventario para llevar costos, utilidad y stock al día.
          </p>
        </div>
      </div>

      {/* Resumen del concepto cobrado */}
      <div className="rounded-2xl border border-amber-200 bg-amber-50/70 p-4">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <Badge variant="warning">Pendiente de asociar</Badge>
            <p className="mt-1.5 text-sm font-extrabold text-[#18181B]">
              {item.quantity}x {item.product_name}
            </p>
            <p className="mt-0.5 text-xs text-[#52525B]">
              Cobrado el{" "}
              {new Date(sale.created_at).toLocaleString("es-MX", {
                dateStyle: "short",
                timeStyle: "short",
              })}{" "}
              · Método: <strong className="capitalize">{sale.payment_method}</strong>
            </p>
          </div>
          <div className="text-right">
            <p className="text-[11px] font-bold text-[#52525B]">
              Importe cobrado
            </p>
            <p className="tabular-nums text-xl font-extrabold text-[#E11D62]">
              {financialCalculatorService.formatMXN(Number(item.line_subtotal))}
            </p>
          </div>
        </div>

        <div className="mt-3 flex items-start gap-2 rounded-xl bg-white/80 px-3 py-2 text-[11px] text-[#52525B]">
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
          <span>
            <strong>100% seguro:</strong> el monto cobrado y tu corte de caja{" "}
            <strong>no se modifican</strong>. Solo se asigna el producto para
            reportes financieros e inventario.
          </span>
        </div>
      </div>

      {errorMessage && (
        <div className="flex items-start gap-2 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-semibold text-red-700">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{errorMessage}</span>
        </div>
      )}

      {/* Selector de artículo del catálogo */}
      <div className="space-y-4 rounded-2xl border border-[#E4E4E7] bg-white p-4 shadow-xs sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs font-extrabold uppercase tracking-wider text-[#52525B]">
            1. Elige el artículo del catálogo
          </p>
          <Link
            href="/admin/inventario"
            className="text-xs font-bold text-[#E11D62] hover:underline"
          >
            + Registrar nuevo en Inventario
          </Link>
        </div>

        {products.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-[#D4D4D8] bg-[#F8F9FA] p-6 text-center">
            <Package className="mx-auto h-7 w-7 text-zinc-400" />
            <p className="mt-2 text-sm font-bold text-[#18181B]">
              Aún no tienes artículos registrados en Inventario
            </p>
            <p className="mt-1 text-xs text-[#52525B]">
              Cuando cargues el producto en el módulo de Inventario, regresa
              aquí y asócialo en un clic.
            </p>
            <Link
              href="/admin/inventario"
              className="mt-4 inline-flex items-center gap-2 rounded-xl bg-[#E11D62] px-4 py-2.5 text-xs font-extrabold text-white shadow-xs hover:bg-[#BE124C]"
            >
              <Package className="h-4 w-4" />
              <span>Ir a Inventario</span>
            </Link>
          </div>
        ) : (
          <>
            <div className="relative">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Buscar por nombre, SKU o categoría..."
                className="w-full rounded-xl border border-[#E4E4E7] bg-[#F8F9FA] py-2.5 pl-10 pr-4 text-sm text-[#18181B] focus:border-[#E11D62] focus:bg-white focus:outline-none"
              />
            </div>

            <div className="max-h-72 space-y-2 overflow-y-auto pr-1">
              {filteredProducts.length === 0 ? (
                <p className="py-6 text-center text-xs text-[#52525B]">
                  No se encontraron artículos con &ldquo;{search}&rdquo;.
                </p>
              ) : (
                filteredProducts.map((product) => {
                  const isSelected = product.id === selectedProductId;
                  return (
                    <button
                      key={product.id}
                      type="button"
                      onClick={() => handleSelectProduct(product)}
                      className={`flex w-full items-center justify-between gap-3 rounded-xl border p-3 text-left transition-all ${
                        isSelected
                          ? "border-[#E11D62] bg-[#FFF0F4]/60 ring-1 ring-[#E11D62]/30"
                          : "border-[#E4E4E7] bg-white hover:border-[#E11D62]/60"
                      }`}
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <div className="h-11 w-11 shrink-0 overflow-hidden rounded-lg bg-[#F4F4F5]">
                          <ProductImage
                            imageUrl={product.image_url}
                            name={product.name}
                            category={product.category}
                            color={product.color}
                            className="h-full w-full object-cover"
                          />
                        </div>
                        <div className="min-w-0">
                          <p className="truncate text-sm font-bold text-[#18181B]">
                            {product.name}
                          </p>
                          <p className="text-[11px] text-[#52525B]">
                            SKU: {product.sku} · Stock:{" "}
                            <strong
                              className={
                                product.stock < item.quantity
                                  ? "text-amber-700"
                                  : "text-[#18181B]"
                              }
                            >
                              {product.stock} uds
                            </strong>
                          </p>
                        </div>
                      </div>

                      <div className="flex shrink-0 items-center gap-2 text-right">
                        <div>
                          <p className="tabular-nums text-xs font-extrabold text-[#18181B]">
                            {financialCalculatorService.formatMXN(
                              Number(product.sale_price)
                            )}
                          </p>
                          <p className="tabular-nums text-[10px] text-[#52525B]">
                            Costo:{" "}
                            {financialCalculatorService.formatMXN(
                              Number(product.cost_price)
                            )}
                          </p>
                        </div>
                        {isSelected && (
                          <CheckCircle2 className="h-5 w-5 text-[#E11D62]" />
                        )}
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </>
        )}

        {/* Opciones de inventario y vista previa */}
        {selectedProduct && (
          <div className="space-y-3 border-t border-[#E4E4E7] pt-4">
            <p className="text-xs font-extrabold uppercase tracking-wider text-[#52525B]">
              2. Confirmar ajuste de inventario y utilidad
            </p>

            <div className="grid grid-cols-2 gap-2.5 rounded-xl bg-[#F8F9FA] p-3 text-xs">
              <div>
                <span className="text-[#52525B]">Costo real ({item.quantity} uds)</span>
                <p className="tabular-nums mt-0.5 text-sm font-extrabold text-[#18181B]">
                  {financialCalculatorService.formatMXN(
                    Number(selectedProduct.cost_price) * item.quantity
                  )}
                </p>
              </div>
              <div className="text-right">
                <span className="text-[#52525B]">Utilidad neta recalculada</span>
                <p className="tabular-nums mt-0.5 text-sm font-extrabold text-emerald-700">
                  {financialCalculatorService.formatMXN(estimatedProfit ?? 0)}
                </p>
              </div>
            </div>

            <label
              className={`flex cursor-pointer items-start gap-3 rounded-xl border p-3.5 text-xs ${
                hasEnoughStock
                  ? "border-[#E4E4E7] bg-white"
                  : "border-amber-200 bg-amber-50/70"
              }`}
            >
              <input
                type="checkbox"
                checked={deductStock && hasEnoughStock}
                disabled={!hasEnoughStock}
                onChange={(e) => setDeductStock(e.target.checked)}
                className="mt-0.5 h-4 w-4 accent-[#E11D62]"
              />
              <div>
                <p className="font-bold text-[#18181B]">
                  Descontar {item.quantity}{" "}
                  {item.quantity === 1 ? "unidad" : "unidades"} del stock actual
                  {hasEnoughStock && (
                    <span className="font-normal text-[#52525B]">
                      {" "}
                      ({selectedProduct.stock} →{" "}
                      {selectedProduct.stock - item.quantity} uds)
                    </span>
                  )}
                </p>
                <p className="mt-0.5 text-[11px] text-[#52525B]">
                  {hasEnoughStock
                    ? "Desactívalo si cuando registraste el producto en Inventario ya contaste las piezas físicas sin esta venta."
                    : `Este artículo solo tiene ${selectedProduct.stock} unidad(es) en stock. Se asociará sin descontar stock (solo para historial, costos y utilidad).`}
                </p>
              </div>
            </label>
          </div>
        )}

        <div className="flex flex-col-reverse gap-2.5 border-t border-[#E4E4E7] pt-4 sm:flex-row sm:justify-end">
          <Button
            type="button"
            variant="outline"
            size="lg"
            className="w-full sm:w-auto"
            onClick={onClose}
          >
            Cancelar
          </Button>
          <Button
            type="button"
            size="lg"
            className="w-full sm:w-auto"
            disabled={!selectedProduct}
            isLoading={isSubmitting}
            onClick={handleConfirmLink}
          >
            <Link2 className="h-4 w-4" />
            <span>Confirmar asociación</span>
          </Button>
        </div>
      </div>
    </div>
  );
}
