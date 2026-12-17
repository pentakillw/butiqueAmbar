"use client";

import { AlertCircle, Plus, ReceiptText, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useMemo, useState, type FormEvent } from "react";
import {
  ViewModeToggle,
  type AdminViewMode,
} from "@/components/admin/view-mode-toggle";
import { Button } from "@/components/ui/button";
import type { Product } from "@/domain/types/product.types";
import type { InventoryPurchaseWithProduct } from "@/domain/types/purchase.types";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { PurchaseRepository } from "@/repositories/purchase.repository";
import { financialCalculatorService } from "@/services/financial-calculator.service";

interface PurchasesManagerProps {
  readonly initialPurchases: readonly InventoryPurchaseWithProduct[];
  readonly products: readonly Product[];
}

export function PurchasesManager({
  initialPurchases,
  products,
}: PurchasesManagerProps) {
  const router = useRouter();
  const [purchases, setPurchases] = useState<InventoryPurchaseWithProduct[]>([
    ...initialPurchases,
  ]);
  const [viewMode, setViewMode] = useState<AdminViewMode>("cards");
  const [supplierName, setSupplierName] = useState("");
  const [purchaseDate, setPurchaseDate] = useState(
    () => new Date().toISOString().split("T")[0] ?? ""
  );
  const [totalAmount, setTotalAmount] = useState("");
  const [productId, setProductId] = useState("");
  const [quantity, setQuantity] = useState("");
  const [notes, setNotes] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const selectedProduct = useMemo(
    () => products.find((p) => p.id === productId) ?? null,
    [products, productId]
  );

  const projectedAverageCost = useMemo(() => {
    const qty = Number(quantity);
    const amount = Number(totalAmount);
    if (!selectedProduct || qty <= 0 || amount <= 0) {
      return null;
    }

    return financialCalculatorService.calculateWeightedAverageCost(
      selectedProduct.stock,
      Number(selectedProduct.cost_price),
      qty,
      amount
    );
  }, [selectedProduct, quantity, totalAmount]);

  const totalHistoricalInvestment = useMemo(
    () =>
      purchases.reduce(
        (acc, purchase) => acc + Number(purchase.total_amount),
        0
      ),
    [purchases]
  );

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setErrorMessage(null);
    setIsSaving(true);

    try {
      const supabase = createSupabaseBrowserClient();
      const purchaseRepository = new PurchaseRepository(supabase);

      const created = await purchaseRepository.registerPurchase({
        supplier_name: supplierName,
        purchase_date: purchaseDate,
        total_amount: Number(totalAmount),
        quantity: quantity ? Math.trunc(Number(quantity)) : null,
        product_id: productId || null,
        notes,
      });

      const linkedProduct = selectedProduct
        ? {
            id: selectedProduct.id,
            name: selectedProduct.name,
            sku: selectedProduct.sku,
          }
        : null;

      setPurchases((prev) => [{ ...created, product: linkedProduct }, ...prev]);
      setSupplierName("");
      setTotalAmount("");
      setProductId("");
      setQuantity("");
      setNotes("");
      router.refresh();
    } catch (error) {
      setErrorMessage(
        error instanceof Error
          ? error.message
          : "No se pudo registrar la compra."
      );
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (!window.confirm("¿Eliminar este registro histórico de compra?")) {
      return;
    }

    try {
      const supabase = createSupabaseBrowserClient();
      const purchaseRepository = new PurchaseRepository(supabase);
      await purchaseRepository.delete(id);
      setPurchases((prev) => prev.filter((item) => item.id !== id));
      router.refresh();
    } catch (error) {
      window.alert(
        error instanceof Error
          ? error.message
          : "No se pudo eliminar el registro."
      );
    }
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.22em] text-[#E11D62]">
            Control de Inversión
          </p>
          <h1 className="mt-1 font-bold text-4xl font-semibold text-[#18181B]">
            Registro de Compras
          </h1>
        </div>

        <div className="rounded-2xl border border-[#E4E4E7] bg-white px-5 py-3 text-right">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[#52525B]">
            Inversión Histórica Registrada
          </p>
          <p className="font-bold text-2xl font-semibold text-[#18181B]">
            {financialCalculatorService.formatMXN(totalHistoricalInvestment)}
          </p>
        </div>
      </div>

      {/* Formulario de nueva compra */}
      <form
        onSubmit={handleSubmit}
        className="space-y-5 rounded-2xl border border-[#E4E4E7] bg-white p-6 shadow-xs"
      >
        <div className="flex items-center gap-2">
          <ReceiptText className="h-4 w-4 text-[#E11D62]" />
          <h2 className="font-bold text-2xl font-semibold text-[#18181B]">
            Registrar Surtido de Mercancía
          </h2>
        </div>

        {errorMessage && (
          <div className="flex items-start gap-2 rounded-xl border border-[#FECACA] bg-[#FEF2F2] p-3 text-xs text-[#B91C1C]">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{errorMessage}</span>
          </div>
        )}

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div>
            <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-[#52525B]">
              Proveedor *
            </label>
            <input
              type="text"
              required
              value={supplierName}
              onChange={(event) => setSupplierName(event.target.value)}
              placeholder="Ej. Taller Textil León"
              className="w-full rounded-xl border border-[#E4E4E7] px-3.5 py-2.5 text-sm focus:border-[#E11D62] focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-[#52525B]">
              Fecha de compra *
            </label>
            <input
              type="date"
              required
              value={purchaseDate}
              onChange={(event) => setPurchaseDate(event.target.value)}
              className="w-full rounded-xl border border-[#E4E4E7] px-3.5 py-2.5 text-sm focus:border-[#E11D62] focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-[#52525B]">
              Monto total invertido ($) *
            </label>
            <input
              type="number"
              step="0.01"
              min="0.01"
              required
              value={totalAmount}
              onChange={(event) => setTotalAmount(event.target.value)}
              placeholder="0.00"
              className="w-full rounded-xl border border-[#E4E4E7] px-3.5 py-2.5 text-sm focus:border-[#E11D62] focus:outline-none"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div className="sm:col-span-2">
            <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-[#52525B]">
              Asociar a producto (opcional: suma stock y recalcula costo
              promedio)
            </label>
            <select
              value={productId}
              onChange={(event) => setProductId(event.target.value)}
              className="w-full rounded-xl border border-[#E4E4E7] bg-white px-3.5 py-2.5 text-sm focus:border-[#E11D62] focus:outline-none"
            >
              <option value="">Compra general (sin asociar producto)</option>
              {products.map((product) => (
                <option key={product.id} value={product.id}>
                  {product.sku} — {product.name} (Stock actual: {product.stock})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-[#52525B]">
              Unidades compradas
            </label>
            <input
              type="number"
              min="1"
              value={quantity}
              onChange={(event) => setQuantity(event.target.value)}
              placeholder="Ej. 12"
              className="w-full rounded-xl border border-[#E4E4E7] px-3.5 py-2.5 text-sm focus:border-[#E11D62] focus:outline-none"
            />
          </div>
        </div>

        {projectedAverageCost !== null && selectedProduct && (
          <div className="rounded-xl border border-[#FECDD8] bg-[#F8F9FA] px-4 py-3 text-xs text-[#18181B]">
            Al guardar, el stock de <strong>{selectedProduct.name}</strong>{" "}
            subirá a{" "}
            <strong>
              {selectedProduct.stock + Math.trunc(Number(quantity))} uds.
            </strong>{" "}
            y su nuevo costo promedio ponderado será de{" "}
            <strong className="text-[#E11D62]">
              {financialCalculatorService.formatMXN(projectedAverageCost)}
            </strong>
            .
          </div>
        )}

        <div>
          <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-[#52525B]">
            Notas / Factura / Detalles
          </label>
          <input
            type="text"
            value={notes}
            onChange={(event) => setNotes(event.target.value)}
            placeholder="Número de nota, método de pago a proveedor, lote..."
            className="w-full rounded-xl border border-[#E4E4E7] px-3.5 py-2.5 text-sm focus:border-[#E11D62] focus:outline-none"
          />
        </div>

        <div className="flex justify-end">
          <Button type="submit" isLoading={isSaving}>
            <Plus className="h-4 w-4" />
            <span>Registrar compra</span>
          </Button>
        </div>
      </form>

      {/* Historial con alternancia Tarjetas (por defecto) / Lista */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-extrabold text-[#18181B]">
            Historial de Compras ({purchases.length})
          </h2>
          <ViewModeToggle mode={viewMode} onChange={setViewMode} />
        </div>

        {viewMode === "cards" ? (
          purchases.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[#D4D4D8] bg-white p-12 text-center text-sm text-[#52525B]">
              Aún no hay compras registradas.
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {purchases.map((purchase) => (
                <article
                  key={purchase.id}
                  className="flex flex-col justify-between rounded-2xl border border-[#E4E4E7] bg-white p-4 shadow-xs"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-[11px] font-bold uppercase tracking-wider text-[#52525B]">
                          {purchase.purchase_date}
                        </p>
                        <h3 className="mt-0.5 text-base font-extrabold text-[#18181B]">
                          {purchase.supplier_name}
                        </h3>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleDelete(purchase.id)}
                        aria-label="Eliminar registro"
                        className="rounded-lg border border-[#E4E4E7] p-1.5 text-[#52525B] hover:border-[#DC2626] hover:text-[#DC2626]"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>

                    <p className="mt-2 text-xs text-[#52525B]">
                      {purchase.product
                        ? `${purchase.product.name} (${purchase.product.sku})`
                        : "Compra general"}
                    </p>
                    {purchase.notes && (
                      <p className="mt-1 text-xs text-zinc-500">
                        {purchase.notes}
                      </p>
                    )}
                  </div>

                  <div className="mt-4 flex items-center justify-between border-t border-[#F4F4F5] pt-3">
                    <span className="text-xs font-semibold text-[#52525B]">
                      {purchase.quantity
                        ? `${purchase.quantity} uds.`
                        : "Lote general"}
                    </span>
                    <span className="text-base font-extrabold text-[#E11D62]">
                      {financialCalculatorService.formatMXN(
                        Number(purchase.total_amount)
                      )}
                    </span>
                  </div>
                </article>
              ))}
            </div>
          )
        ) : (
          <div className="overflow-hidden rounded-2xl border border-[#E4E4E7] bg-white shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] text-left text-sm">
            <thead className="border-b border-[#E4E4E7] bg-[#F8F9FA] text-[11px] font-semibold uppercase tracking-wider text-[#52525B]">
              <tr>
                <th className="px-5 py-3.5">Fecha</th>
                <th className="px-4 py-3.5">Proveedor</th>
                <th className="px-4 py-3.5">Producto asociado</th>
                <th className="px-4 py-3.5">Cantidad</th>
                <th className="px-4 py-3.5">Monto Invertido</th>
                <th className="px-4 py-3.5">Notas</th>
                <th className="px-4 py-3.5 text-right">Eliminar</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F4F4F5]">
              {purchases.length === 0 ? (
                <tr>
                  <td
                    colSpan={7}
                    className="px-6 py-12 text-center text-sm text-[#52525B]"
                  >
                    Aún no hay compras registradas.
                  </td>
                </tr>
              ) : (
                purchases.map((purchase) => (
                  <tr
                    key={purchase.id}
                    className="transition-colors hover:bg-[#F8F9FA]/60"
                  >
                    <td className="px-5 py-4 text-[#52525B]">
                      {purchase.purchase_date}
                    </td>
                    <td className="px-4 py-4 font-semibold text-[#18181B]">
                      {purchase.supplier_name}
                    </td>
                    <td className="px-4 py-4 text-[#52525B]">
                      {purchase.product
                        ? `${purchase.product.name} (${purchase.product.sku})`
                        : "Compra general"}
                    </td>
                    <td className="px-4 py-4 text-[#52525B]">
                      {purchase.quantity ? `${purchase.quantity} uds.` : "—"}
                    </td>
                    <td className="px-4 py-4 font-semibold text-[#18181B]">
                      {financialCalculatorService.formatMXN(
                        Number(purchase.total_amount)
                      )}
                    </td>
                    <td className="px-4 py-4 text-xs text-[#52525B]">
                      {purchase.notes || "—"}
                    </td>
                    <td className="px-4 py-4 text-right">
                      <button
                        type="button"
                        onClick={() => handleDelete(purchase.id)}
                        aria-label="Eliminar registro"
                        className="rounded-lg border border-[#E4E4E7] p-2 text-[#52525B] hover:border-[#DC2626] hover:text-[#DC2626]"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
        )}
      </div>
    </div>
  );
}
