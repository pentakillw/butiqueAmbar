"use client";

import {
  AlertCircle,
  ArrowLeft,
  Pencil,
  Plus,
  ScanBarcode,
  Search,
  Trash2,
} from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { BarcodeScannerModal } from "@/components/admin/barcode-scanner-modal";
import { ProductPhotoStudio } from "@/components/admin/product-photo-studio";
import {
  ProductProfitChart,
  ProductProfitLegend,
} from "@/components/admin/product-profit-chart";
import {
  ViewModeToggle,
  type AdminViewMode,
} from "@/components/admin/view-mode-toggle";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ProductImage } from "@/components/ui/product-image";
import { PRODUCT_CATEGORIES } from "@/domain/constants/store.constants";
import type {
  CommissionType,
  Product,
  ProductCategory,
} from "@/domain/types/product.types";
import {
  BOUTIQUE_COLOR_PRESETS,
  detectGarmentIllustration,
  resolveGarmentColorPalette,
} from "@/lib/product-illustrations";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { OrderRepository } from "@/repositories/order.repository";
import { ProductRepository } from "@/repositories/product.repository";
import { PurchaseRepository } from "@/repositories/purchase.repository";
import { financialCalculatorService } from "@/services/financial-calculator.service";
import { InventoryService } from "@/services/inventory.service";

interface InventoryManagerProps {
  readonly initialProducts: readonly Product[];
}

interface ProductFormState {
  sku: string;
  name: string;
  description: string;
  category: ProductCategory;
  cost_price: string;
  sale_price: string;
  commission_type: CommissionType;
  commission_value: string;
  stock: string;
  size: string;
  color: string;
  promo_badge: string;
  is_active: boolean;
  image_url: string;
}

const EMPTY_FORM: ProductFormState = {
  sku: "",
  name: "",
  description: "",
  category: "ropa",
  cost_price: "",
  sale_price: "",
  commission_type: "percentage",
  commission_value: "10",
  stock: "1",
  size: "",
  color: "",
  promo_badge: "",
  is_active: true,
  image_url: "",
};

export function InventoryManager({ initialProducts }: InventoryManagerProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [products, setProducts] = useState<Product[]>([...initialProducts]);
  const [search, setSearch] = useState("");
  const [viewMode, setViewMode] = useState<AdminViewMode>("cards");
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [form, setForm] = useState<ProductFormState>(EMPTY_FORM);
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [scannerTarget, setScannerTarget] = useState<"sku" | "search" | null>(
    null
  );

  const duplicateSkuProduct = useMemo(() => {
    const normalized = form.sku.trim().toUpperCase();
    if (!normalized) return null;
    return (
      products.find(
        (p) =>
          p.sku.trim().toUpperCase() === normalized &&
          p.id !== editingProduct?.id
      ) ?? null
    );
  }, [form.sku, products, editingProduct]);

  const liveBreakdown = useMemo(() => {
    return financialCalculatorService.calculateProductBreakdown({
      costPrice: Number(form.cost_price) || 0,
      salePrice: Number(form.sale_price) || 0,
      commissionType: form.commission_type,
      commissionValue: Number(form.commission_value) || 0,
    });
  }, [
    form.cost_price,
    form.sale_price,
    form.commission_type,
    form.commission_value,
  ]);

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return products;
    return products.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q)
    );
  }, [products, search]);

  const closeForm = useCallback(() => {
    setIsFormOpen(false);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, []);

  const openCreateForm = useCallback(() => {
    setEditingProduct(null);
    setForm(EMPTY_FORM);
    setImageFile(null);
    setErrorMessage(null);
    setIsFormOpen(true);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, []);

  useEffect(() => {
    window.dispatchEvent(
      new CustomEvent("ambar:form-open", { detail: { open: isFormOpen } })
    );
    return () => {
      window.dispatchEvent(
        new CustomEvent("ambar:form-open", { detail: { open: false } })
      );
    };
  }, [isFormOpen]);

  useEffect(() => {
    if (searchParams.get("action") === "nuevo") {
      openCreateForm();
    }
  }, [searchParams, openCreateForm]);

  useEffect(() => {
    const handleNewItem = () => openCreateForm();
    window.addEventListener("ambar:inventory-new", handleNewItem);
    return () =>
      window.removeEventListener("ambar:inventory-new", handleNewItem);
  }, [openCreateForm]);

  const openEditForm = (product: Product) => {
    setEditingProduct(product);
    setForm({
      sku: product.sku,
      name: product.name,
      description: product.description,
      category: product.category,
      cost_price: String(product.cost_price),
      sale_price: String(product.sale_price),
      commission_type: product.commission_type,
      commission_value: String(product.commission_value),
      stock: String(product.stock),
      size: product.size ?? "",
      color: product.color ?? "",
      promo_badge: product.promo_badge ?? "",
      is_active: product.is_active,
      image_url: product.image_url ?? "",
    });
    setImageFile(null);
    setErrorMessage(null);
    setIsFormOpen(true);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const createService = () => {
    const supabase = createSupabaseBrowserClient();
    const productRepo = new ProductRepository(supabase);
    const purchaseRepo = new PurchaseRepository(supabase);
    const orderRepo = new OrderRepository(supabase);
    return {
      productRepo,
      inventoryService: new InventoryService(
        productRepo,
        purchaseRepo,
        orderRepo
      ),
    };
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setErrorMessage(null);
    setIsSaving(true);

    try {
      const { inventoryService } = createService();
      const payload = {
        sku: form.sku,
        name: form.name,
        description: form.description,
        category: form.category,
        cost_price: Number(form.cost_price),
        sale_price: Number(form.sale_price),
        commission_type: form.commission_type,
        commission_value: Number(form.commission_value) || 0,
        stock: Math.max(0, Math.trunc(Number(form.stock) || 0)),
        size: form.size.trim() || null,
        color: form.color.trim() || null,
        promo_badge: form.promo_badge || null,
        is_active: form.is_active,
        image_url: form.image_url || null,
      };

      if (editingProduct) {
        const updated = await inventoryService.updateProduct(
          editingProduct.id,
          payload,
          imageFile
        );
        setProducts((prev) =>
          prev.map((item) => (item.id === updated.id ? updated : item))
        );
      } else {
        const created = await inventoryService.saveProduct(payload, imageFile);
        setProducts((prev) => [created, ...prev]);
      }

      closeForm();
      router.refresh();
    } catch (error) {
      setErrorMessage(
        error instanceof Error
          ? error.message
          : "No se pudo guardar el producto."
      );
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = async (product: Product) => {
    const confirmed = window.confirm(
      `¿Eliminar "${product.name}" (${product.sku}) del inventario?`
    );
    if (!confirmed) return;

    try {
      const { productRepo } = createService();
      await productRepo.delete(product.id);
      setProducts((prev) => prev.filter((item) => item.id !== product.id));
      router.refresh();
    } catch (error) {
      window.alert(
        error instanceof Error
          ? error.message
          : "No se pudo eliminar el producto."
      );
    }
  };

  if (isFormOpen) {
    return (
      <div className="mx-auto max-w-3xl space-y-5">
        <div className="flex flex-col gap-3">
          <button
            type="button"
            onClick={closeForm}
            className="inline-flex w-fit items-center gap-2 rounded-full border border-[#E4E4E7] bg-white px-4 py-2 text-xs font-bold text-[#18181B] shadow-2xs transition-colors hover:border-[#E11D62] hover:text-[#E11D62] active:scale-95"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Volver al inventario</span>
          </button>

          <div>
            <p className="text-fluid-eyebrow font-bold uppercase text-[#E11D62]">
              Catálogo y Rentabilidad
            </p>
            <h1 className="text-fluid-title mt-1 font-extrabold text-[#18181B]">
              {editingProduct ? "Editar artículo" : "Nuevo artículo"}
            </h1>
            <p className="mt-1 text-xs text-[#52525B]">
              Completa los datos para calcular la rentabilidad en vivo.
            </p>
          </div>
        </div>

        <form
          onSubmit={handleSubmit}
          className="space-y-5 rounded-2xl border border-[#E4E4E7] bg-white p-4 shadow-xs sm:p-6"
        >
          {errorMessage && (
            <div className="flex items-start gap-2 rounded-xl border border-[#FECACA] bg-[#FEF2F2] p-3 text-xs text-[#B91C1C]">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{errorMessage}</span>
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-[#52525B]">
                Nombre del producto *
              </label>
              <input
                type="text"
                required
                value={form.name}
                onChange={(event) =>
                  setForm((prev) => ({ ...prev, name: event.target.value }))
                }
                placeholder="Ej. Vestido Lino Arena"
                className="w-full rounded-xl border border-[#E4E4E7] bg-[#F8F9FA] px-3.5 py-3 text-base text-[#18181B] focus:border-[#E11D62] focus:bg-white focus:outline-none sm:py-2.5 sm:text-sm"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-[#52525B]">
                SKU *
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  required
                  value={form.sku}
                  onChange={(event) =>
                    setForm((prev) => ({
                      ...prev,
                      sku: event.target.value.toUpperCase(),
                    }))
                  }
                  onKeyDown={(event) => {
                    if (event.key === "Enter") {
                      event.preventDefault();
                    }
                  }}
                  placeholder="Ej. AMB-ROP-001 o escanea"
                  className="w-full flex-1 rounded-xl border border-[#E4E4E7] bg-[#F8F9FA] px-3.5 py-3 text-base uppercase text-[#18181B] focus:border-[#E11D62] focus:bg-white focus:outline-none sm:py-2.5 sm:text-sm"
                />
                <button
                  type="button"
                  onClick={() => setScannerTarget("sku")}
                  aria-label="Escanear código de barras para SKU"
                  title="Escanear código de barras con cámara"
                  className="inline-flex h-[46px] shrink-0 items-center justify-center gap-1.5 rounded-xl bg-[#18181B] px-3.5 text-xs font-extrabold text-white shadow-xs transition-colors hover:bg-[#E11D62] active:scale-95 sm:h-[42px]"
                >
                  <ScanBarcode className="h-4 w-4 shrink-0" />
                  <span>Escanear</span>
                </button>
              </div>
              {duplicateSkuProduct && (
                <div className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
                  <span>
                    Este SKU ya existe:{" "}
                    <strong>{duplicateSkuProduct.name}</strong> (
                    {duplicateSkuProduct.stock} uds).
                  </span>
                  <button
                    type="button"
                    onClick={() => openEditForm(duplicateSkuProduct)}
                    className="font-extrabold text-[#E11D62] underline"
                  >
                    Editar existente
                  </button>
                </div>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-[#52525B]">
                Categoría *
              </label>
              <select
                value={form.category}
                onChange={(event) =>
                  setForm((prev) => ({
                    ...prev,
                    category: event.target.value as ProductCategory,
                  }))
                }
                className="w-full rounded-xl border border-[#E4E4E7] bg-[#F8F9FA] px-3.5 py-3 text-base text-[#18181B] focus:border-[#E11D62] focus:bg-white focus:outline-none sm:py-2.5 sm:text-sm"
              >
                {PRODUCT_CATEGORIES.map((category) => (
                  <option key={category.value} value={category.value}>
                    {category.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-[#52525B]">
                Stock actual *
              </label>
              <input
                type="number"
                inputMode="numeric"
                min="0"
                required
                value={form.stock}
                onChange={(event) =>
                  setForm((prev) => ({
                    ...prev,
                    stock: event.target.value,
                  }))
                }
                className="tabular-nums w-full rounded-xl border border-[#E4E4E7] bg-[#F8F9FA] px-3.5 py-3 text-base text-[#18181B] focus:border-[#E11D62] focus:bg-white focus:outline-none sm:py-2.5 sm:text-sm"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-[#52525B]">
                Etiqueta promo
              </label>
              <input
                type="text"
                value={form.promo_badge}
                onChange={(event) =>
                  setForm((prev) => ({
                    ...prev,
                    promo_badge: event.target.value,
                  }))
                }
                placeholder="Ej. 2x1, Nuevo, -20%"
                className="w-full rounded-xl border border-[#E4E4E7] bg-[#F8F9FA] px-3.5 py-3 text-base text-[#18181B] focus:border-[#E11D62] focus:bg-white focus:outline-none sm:py-2.5 sm:text-sm"
              />
            </div>
          </div>

          {/* Color, talla e ilustración inteligente en vivo (cuando no hay foto) */}
          <div className="rounded-2xl border border-[#E4E4E7] bg-[#FAFAFA] p-4">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
              <div className="flex items-center gap-3.5 sm:flex-col sm:items-center sm:gap-2">
                <div className="h-20 w-20 shrink-0 overflow-hidden rounded-2xl border border-[#E4E4E7] bg-white shadow-2xs sm:h-24 sm:w-24">
                  <ProductImage
                    imageUrl={form.image_url || null}
                    name={form.name || "Prenda"}
                    category={form.category}
                    color={form.color}
                    className="h-full w-full object-cover"
                  />
                </div>
                <div className="min-w-0 sm:text-center">
                  <p className="text-[11px] font-extrabold uppercase tracking-wider text-[#E11D62]">
                    {form.image_url ? "Foto real" : "Imagen automática"}
                  </p>
                  <p className="mt-0.5 text-xs font-bold text-[#18181B]">
                    {
                      detectGarmentIllustration(
                        form.name || "",
                        form.category
                      ).label
                    }
                  </p>
                  <p className="text-[11px] text-[#52525B]">
                    Color:{" "}
                    <strong>
                      {form.color.trim() ||
                        resolveGarmentColorPalette(
                          form.color,
                          form.name,
                          form.category
                        ).label}
                    </strong>
                  </p>
                </div>
              </div>

              <div className="flex-1 space-y-3">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-[#52525B]">
                      Color de la prenda
                    </label>
                    <input
                      type="text"
                      value={form.color}
                      onChange={(event) =>
                        setForm((prev) => ({
                          ...prev,
                          color: event.target.value,
                        }))
                      }
                      placeholder="Ej. Negro, Beige, Vino, Mezclilla..."
                      className="w-full rounded-xl border border-[#E4E4E7] bg-white px-3.5 py-2.5 text-sm text-[#18181B] focus:border-[#E11D62] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-[#52525B]">
                      Talla (opcional)
                    </label>
                    <input
                      type="text"
                      value={form.size}
                      onChange={(event) =>
                        setForm((prev) => ({
                          ...prev,
                          size: event.target.value,
                        }))
                      }
                      placeholder="Ej. Unitalla, S, M, L, 28..."
                      className="w-full rounded-xl border border-[#E4E4E7] bg-white px-3.5 py-2.5 text-sm text-[#18181B] focus:border-[#E11D62] focus:outline-none"
                    />
                  </div>
                </div>

                {/* Selector rápido de colores con vista previa en vivo */}
                <div>
                  <p className="mb-1.5 text-[11px] font-semibold text-[#52525B]">
                    Toca un color para cambiar la imagen al instante:
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {BOUTIQUE_COLOR_PRESETS.map((preset) => {
                      const isPicked =
                        form.color.trim().toLowerCase() ===
                        preset.value.toLowerCase();
                      return (
                        <button
                          key={preset.value}
                          type="button"
                          title={preset.label}
                          aria-label={`Elegir color ${preset.label}`}
                          onClick={() =>
                            setForm((prev) => ({
                              ...prev,
                              color: preset.value,
                            }))
                          }
                          className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-bold transition-all active:scale-95 ${
                            isPicked
                              ? "border-[#E11D62] bg-[#FFF0F4] text-[#E11D62] ring-1 ring-[#E11D62]/30"
                              : "border-[#E4E4E7] bg-white text-[#52525B] hover:border-zinc-400"
                          }`}
                        >
                          <span
                            className="h-3 w-3 shrink-0 rounded-full border border-black/15"
                            style={{ backgroundColor: preset.main }}
                          />
                          <span>{preset.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-[#52525B]">
              Descripción
            </label>
            <textarea
              rows={3}
              value={form.description}
              onChange={(event) =>
                setForm((prev) => ({
                  ...prev,
                  description: event.target.value,
                }))
              }
              placeholder="Materiales, tallas, notas olfativas o detalles de la pieza..."
              className="w-full rounded-xl border border-[#E4E4E7] bg-[#F8F9FA] px-3.5 py-3 text-base text-[#18181B] focus:border-[#E11D62] focus:bg-white focus:outline-none sm:py-2.5 sm:text-sm"
            />
          </div>

          {/* Campos financieros */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-[#52525B]">
                Costo inversión ($) *
              </label>
              <input
                type="number"
                inputMode="decimal"
                step="0.01"
                min="0"
                required
                value={form.cost_price}
                onChange={(event) =>
                  setForm((prev) => ({
                    ...prev,
                    cost_price: event.target.value,
                  }))
                }
                placeholder="0.00"
                className="tabular-nums w-full rounded-xl border border-[#E4E4E7] bg-[#F8F9FA] px-3.5 py-3 text-base text-[#18181B] focus:border-[#E11D62] focus:bg-white focus:outline-none sm:py-2.5 sm:text-sm"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-[#52525B]">
                Precio venta ($) *
              </label>
              <input
                type="number"
                inputMode="decimal"
                step="0.01"
                min="0"
                required
                value={form.sale_price}
                onChange={(event) =>
                  setForm((prev) => ({
                    ...prev,
                    sale_price: event.target.value,
                  }))
                }
                placeholder="0.00"
                className="tabular-nums w-full rounded-xl border border-[#E4E4E7] bg-[#F8F9FA] px-3.5 py-3 text-base text-[#18181B] focus:border-[#E11D62] focus:bg-white focus:outline-none sm:py-2.5 sm:text-sm"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-[#52525B]">
                Tipo comisión
              </label>
              <select
                value={form.commission_type}
                onChange={(event) =>
                  setForm((prev) => ({
                    ...prev,
                    commission_type: event.target.value as CommissionType,
                  }))
                }
                className="w-full rounded-xl border border-[#E4E4E7] bg-[#F8F9FA] px-3.5 py-3 text-base text-[#18181B] focus:border-[#E11D62] focus:bg-white focus:outline-none sm:py-2.5 sm:text-sm"
              >
                <option value="percentage">Porcentaje (%)</option>
                <option value="fixed">Monto fijo ($)</option>
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-[#52525B]">
                Valor comisión
              </label>
              <input
                type="number"
                inputMode="decimal"
                step="0.01"
                min="0"
                value={form.commission_value}
                onChange={(event) =>
                  setForm((prev) => ({
                    ...prev,
                    commission_value: event.target.value,
                  }))
                }
                className="tabular-nums w-full rounded-xl border border-[#E4E4E7] bg-[#F8F9FA] px-3.5 py-3 text-base text-[#18181B] focus:border-[#E11D62] focus:bg-white focus:outline-none sm:py-2.5 sm:text-sm"
              />
            </div>
          </div>

          {/* Gráfica horizontal de cálculo financiero en vivo */}
          <ProductProfitChart breakdown={liveBreakdown} variant="detailed" />

          {/* Estudio fotográfico con IA para quitar fondo y encuadrar */}
          <ProductPhotoStudio
            currentImageUrl={form.image_url || null}
            onProcessedFile={setImageFile}
          />

          <div className="flex items-center">
            <label className="flex items-center gap-2.5 text-sm font-medium text-[#18181B]">
              <input
                type="checkbox"
                checked={form.is_active}
                onChange={(event) =>
                  setForm((prev) => ({
                    ...prev,
                    is_active: event.target.checked,
                  }))
                }
                className="h-4 w-4 accent-[#E11D62]"
              />
              <span>Visible en el catálogo público</span>
            </label>
          </div>

          <div className="flex flex-col-reverse gap-2.5 border-t border-[#E4E4E7] pt-5 sm:flex-row sm:justify-end">
            <Button
              type="button"
              variant="outline"
              size="lg"
              className="w-full sm:w-auto"
              onClick={closeForm}
            >
              Cancelar
            </Button>
            <Button
              type="submit"
              isLoading={isSaving}
              size="lg"
              className="w-full sm:w-auto"
            >
              {editingProduct ? "Guardar cambios" : "Guardar artículo"}
            </Button>
          </div>
        </form>

        {scannerTarget === "sku" && (
          <BarcodeScannerModal
            title="Escanear código para SKU"
            subtitle="Coloca el código de barras de la prenda dentro del recuadro."
            onDetected={(code) => {
              setForm((prev) => ({ ...prev, sku: code }));
              setScannerTarget(null);
            }}
            onClose={() => setScannerTarget(null)}
          />
        )}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.22em] text-[#E11D62]">
            Catálogo y Rentabilidad
          </p>
          <h1 className="mt-1 font-bold text-4xl font-semibold text-[#18181B]">
            Inventario y Costos
          </h1>
        </div>

        <Button onClick={openCreateForm}>
          <Plus className="h-4 w-4" />
          <span>Nuevo producto</span>
        </Button>
      </div>

      {/* Buscador + Leyenda general de colores + Selector de vista */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-[220px] flex-1 flex-wrap items-center gap-2.5">
          <div className="relative min-w-[220px] flex-1 max-w-md">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#52525B]" />
            <input
              type="text"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Buscar por nombre, SKU o categoría..."
              className="w-full rounded-full border border-[#E4E4E7] bg-white py-2.5 pl-10 pr-11 text-sm text-[#18181B] focus:border-[#E11D62] focus:outline-none"
            />
            <button
              type="button"
              onClick={() => setScannerTarget("search")}
              aria-label="Buscar producto escaneando código de barras"
              title="Escanear código de barras para buscar"
              className="absolute right-1.5 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full text-[#52525B] transition-colors hover:bg-[#FFF0F4] hover:text-[#E11D62]"
            >
              <ScanBarcode className="h-4 w-4" />
            </button>
          </div>
          {viewMode === "cards" && <ProductProfitLegend />}
        </div>
        <ViewModeToggle mode={viewMode} onChange={setViewMode} />
      </div>

      {/* Vista Tarjetas (predeterminada móvil) */}
      {viewMode === "cards" ? (
        filteredProducts.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-[#D4D4D8] bg-white p-12 text-center text-sm text-[#52525B]">
            No hay productos registrados todavía. Crea el primero con el botón
            superior.
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {filteredProducts.map((product) => {
              const breakdown =
                financialCalculatorService.calculateProductBreakdown({
                  costPrice: Number(product.cost_price),
                  salePrice: Number(product.sale_price),
                  commissionType: product.commission_type,
                  commissionValue: Number(product.commission_value),
                });

              return (
                <article
                  key={product.id}
                  className="flex flex-col overflow-hidden rounded-2xl border border-[#E4E4E7] bg-white p-4 shadow-xs transition-all hover:border-[#E11D62]/40 hover:shadow-md"
                >
                  <div className="flex items-start gap-3.5">
                    <div className="h-20 w-20 shrink-0 overflow-hidden rounded-xl bg-[#F4F4F5]">
                      <ProductImage
                        imageUrl={product.image_url}
                        name={product.name}
                        category={product.category}
                        color={product.color}
                        className="h-full w-full object-cover"
                      />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="line-clamp-2 text-sm font-extrabold text-[#18181B]">
                          {product.name}
                        </h3>
                        <Badge
                          variant={
                            product.stock === 0
                              ? "danger"
                              : product.stock <= 3
                                ? "warning"
                                : "success"
                          }
                        >
                          {product.stock} uds
                        </Badge>
                      </div>
                      <p className="mt-1 text-[11px] font-semibold text-[#52525B] capitalize">
                        {product.sku} · {product.category}
                      </p>
                      <p className="mt-1.5 text-lg font-extrabold text-[#E11D62]">
                        {financialCalculatorService.formatMXN(
                          breakdown.salePrice
                        )}
                      </p>
                    </div>
                  </div>

                  <ProductProfitChart
                    breakdown={breakdown}
                    variant="compact"
                    showLegend={false}
                  />

                  <div className="mt-3 flex items-center justify-between border-t border-[#F4F4F5] pt-3">
                    <span className="text-xs font-bold text-[#52525B]">
                      ROI: {breakdown.roiPercent}%
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => openEditForm(product)}
                        className="inline-flex items-center gap-1 rounded-lg border border-[#E4E4E7] px-2.5 py-1.5 text-xs font-bold text-[#18181B] hover:border-[#E11D62] hover:text-[#E11D62]"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                        <span>Editar</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(product)}
                        aria-label={`Eliminar ${product.name}`}
                        className="rounded-lg border border-[#E4E4E7] p-1.5 text-[#52525B] hover:border-[#DC2626] hover:text-[#DC2626]"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )
      ) : (
        /* Tabla de productos (Modo Lista) */
        <div className="overflow-hidden rounded-2xl border border-[#E4E4E7] bg-white shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[880px] text-left text-sm">
            <thead className="border-b border-[#E4E4E7] bg-[#F8F9FA] text-[11px] font-semibold uppercase tracking-wider text-[#52525B]">
              <tr>
                <th className="px-5 py-3.5">Producto</th>
                <th className="px-4 py-3.5">Categoría</th>
                <th className="px-4 py-3.5">Stock</th>
                <th className="px-4 py-3.5">Costo</th>
                <th className="px-4 py-3.5">Precio Venta</th>
                <th className="px-4 py-3.5">Comisión</th>
                <th className="px-4 py-3.5">Ganancia Neta</th>
                <th className="px-4 py-3.5 text-right">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F4F4F5]">
              {filteredProducts.length === 0 ? (
                <tr>
                  <td
                    colSpan={8}
                    className="px-6 py-12 text-center text-sm text-[#52525B]"
                  >
                    No hay productos registrados todavía. Crea el primero con el
                    botón superior.
                  </td>
                </tr>
              ) : (
                filteredProducts.map((product) => {
                  const breakdown =
                    financialCalculatorService.calculateProductBreakdown({
                      costPrice: Number(product.cost_price),
                      salePrice: Number(product.sale_price),
                      commissionType: product.commission_type,
                      commissionValue: Number(product.commission_value),
                    });

                  return (
                    <tr
                      key={product.id}
                      className="transition-colors hover:bg-[#F8F9FA]/60"
                    >
                      <td className="px-5 py-4">
                        <div className="flex items-center gap-3">
                          <div className="h-12 w-12 shrink-0 overflow-hidden rounded-xl bg-[#F4F4F5]">
                            <ProductImage
                              imageUrl={product.image_url}
                              name={product.name}
                              category={product.category}
                              color={product.color}
                              className="h-full w-full object-cover"
                            />
                          </div>
                          <div>
                            <p className="font-semibold text-[#18181B]">
                              {product.name}
                            </p>
                            <p className="text-xs text-[#52525B]">
                              SKU: {product.sku}
                              {!product.is_active ? " · Inactivo" : ""}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-4 capitalize text-[#52525B]">
                        {product.category}
                      </td>
                      <td className="px-4 py-4">
                        <Badge
                          variant={
                            product.stock === 0
                              ? "danger"
                              : product.stock <= 3
                                ? "warning"
                                : "success"
                          }
                        >
                          {product.stock} uds.
                        </Badge>
                      </td>
                      <td className="px-4 py-4 text-[#52525B]">
                        {financialCalculatorService.formatMXN(
                          breakdown.costPrice
                        )}
                      </td>
                      <td className="px-4 py-4 font-semibold text-[#18181B]">
                        {financialCalculatorService.formatMXN(
                          breakdown.salePrice
                        )}
                      </td>
                      <td className="px-4 py-4 text-[#52525B]">
                        {financialCalculatorService.formatMXN(
                          breakdown.commissionAmount
                        )}
                        <span className="ml-1 text-[11px] text-[#71717A]">
                          (
                          {product.commission_type === "percentage"
                            ? `${product.commission_value}%`
                            : "Fija"}
                          )
                        </span>
                      </td>
                      <td className="px-4 py-4">
                        <span
                          className={`font-semibold ${
                            breakdown.isProfitable
                              ? "text-[#059669]"
                              : "text-[#DC2626]"
                          }`}
                        >
                          {financialCalculatorService.formatMXN(
                            breakdown.netProfit
                          )}
                        </span>
                        <span className="ml-1.5 text-xs text-[#52525B]">
                          ({breakdown.netMarginPercent}%)
                        </span>
                      </td>
                      <td className="px-4 py-4 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => openEditForm(product)}
                            aria-label={`Editar ${product.name}`}
                            className="rounded-lg border border-[#E4E4E7] p-2 text-[#52525B] hover:border-[#E11D62] hover:text-[#E11D62]"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDelete(product)}
                            aria-label={`Eliminar ${product.name}`}
                            className="rounded-lg border border-[#E4E4E7] p-2 text-[#52525B] hover:border-[#DC2626] hover:text-[#DC2626]"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
      )}

      {scannerTarget === "search" && (
        <BarcodeScannerModal
          title="Buscar artículo por código"
          subtitle="Escanea la etiqueta para localizar el producto en tu inventario."
          onDetected={(code) => {
            setSearch(code);
            setScannerTarget(null);
          }}
          onClose={() => setScannerTarget(null)}
        />
      )}
    </div>
  );
}
