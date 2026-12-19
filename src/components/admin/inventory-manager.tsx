"use client";

import {
  AlertCircle,
  Calculator,
  Pencil,
  Plus,
  Search,
  Trash2,
  X,
} from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { ProductPhotoStudio } from "@/components/admin/product-photo-studio";
import {
  ViewModeToggle,
  type AdminViewMode,
} from "@/components/admin/view-mode-toggle";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { PRODUCT_CATEGORIES } from "@/domain/constants/store.constants";
import type {
  CommissionType,
  Product,
  ProductCategory,
} from "@/domain/types/product.types";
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
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [form, setForm] = useState<ProductFormState>(EMPTY_FORM);
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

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

  const openCreateModal = useCallback(() => {
    setEditingProduct(null);
    setForm(EMPTY_FORM);
    setImageFile(null);
    setErrorMessage(null);
    setIsModalOpen(true);
  }, []);

  useEffect(() => {
    if (searchParams.get("action") === "nuevo") {
      openCreateModal();
    }
  }, [searchParams, openCreateModal]);

  useEffect(() => {
    const handleNewItem = () => openCreateModal();
    window.addEventListener("ambar:inventory-new", handleNewItem);
    return () =>
      window.removeEventListener("ambar:inventory-new", handleNewItem);
  }, [openCreateModal]);

  const openEditModal = (product: Product) => {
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
      promo_badge: product.promo_badge ?? "",
      is_active: product.is_active,
      image_url: product.image_url ?? "",
    });
    setImageFile(null);
    setErrorMessage(null);
    setIsModalOpen(true);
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

      setIsModalOpen(false);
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

        <Button onClick={openCreateModal}>
          <Plus className="h-4 w-4" />
          <span>Nuevo producto</span>
        </Button>
      </div>

      {/* Buscador + Selector de vista (Tarjetas por defecto en móvil) */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative min-w-[220px] flex-1 max-w-md">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#52525B]" />
          <input
            type="text"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Buscar por nombre, SKU o categoría..."
            className="w-full rounded-full border border-[#E4E4E7] bg-white py-2.5 pl-10 pr-4 text-sm text-[#18181B] focus:border-[#E11D62] focus:outline-none"
          />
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
                    <div className="h-20 w-18 shrink-0 overflow-hidden rounded-xl bg-[#F4F4F5]">
                      <img
                        src={product.image_url || "/images/cat-ropa.webp"}
                        alt={product.name}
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

                  <div className="mt-4 grid grid-cols-3 gap-2 rounded-xl bg-[#F8F9FA] p-2.5 text-center text-[11px]">
                    <div>
                      <p className="text-[#52525B]">Costo</p>
                      <p className="font-bold text-[#18181B]">
                        {financialCalculatorService.formatMXN(
                          breakdown.costPrice
                        )}
                      </p>
                    </div>
                    <div>
                      <p className="text-[#52525B]">Comisión</p>
                      <p className="font-bold text-[#18181B]">
                        {financialCalculatorService.formatMXN(
                          breakdown.commissionAmount
                        )}
                      </p>
                    </div>
                    <div>
                      <p className="text-[#52525B]">Ganancia</p>
                      <p
                        className={`font-extrabold ${
                          breakdown.isProfitable
                            ? "text-[#059669]"
                            : "text-[#DC2626]"
                        }`}
                      >
                        {financialCalculatorService.formatMXN(
                          breakdown.netProfit
                        )}
                      </p>
                    </div>
                  </div>

                  <div className="mt-3.5 flex items-center justify-between border-t border-[#F4F4F5] pt-3">
                    <span className="text-[11px] font-bold text-[#52525B]">
                      Margen neto: {breakdown.netMarginPercent}%
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => openEditModal(product)}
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
                            <img
                              src={product.image_url || "/images/cat-ropa.webp"}
                              alt={product.name}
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
                            onClick={() => openEditModal(product)}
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

      {/* Modal de creación / edición con cálculo financiero en vivo */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-stretch justify-center bg-white sm:items-center sm:bg-[#18181B]/60 sm:p-4 sm:backdrop-blur-xs">
          <form
            onSubmit={handleSubmit}
            className="flex h-[100dvh] w-full flex-col bg-white sm:h-auto sm:max-h-[92dvh] sm:max-w-2xl sm:overflow-hidden sm:rounded-3xl sm:border sm:border-[#E4E4E7] sm:shadow-2xl"
          >
            <div className="flex shrink-0 items-center justify-between border-b border-[#E4E4E7] bg-white px-5 pb-4 pt-[max(1rem,env(safe-area-inset-top))] sm:px-7 sm:pt-5">
              <div>
                <h2 className="text-fluid-section font-extrabold text-[#18181B]">
                  {editingProduct ? "Editar artículo" : "Nuevo artículo"}
                </h2>
                <p className="text-xs text-[#52525B]">
                  Completa los datos para calcular la rentabilidad en vivo.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="flex h-9 w-9 items-center justify-center rounded-full border border-[#E4E4E7] text-[#52525B] hover:text-[#18181B]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 space-y-5 overflow-y-auto p-5 sm:p-7">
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
                    className="w-full rounded-xl border border-[#E4E4E7] px-3.5 py-2.5 text-sm focus:border-[#E11D62] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-[#52525B]">
                    SKU *
                  </label>
                  <input
                    type="text"
                    required
                    value={form.sku}
                    onChange={(event) =>
                      setForm((prev) => ({ ...prev, sku: event.target.value }))
                    }
                    placeholder="Ej. AMB-ROP-001"
                    className="w-full rounded-xl border border-[#E4E4E7] px-3.5 py-2.5 text-sm uppercase focus:border-[#E11D62] focus:outline-none"
                  />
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
                    className="w-full rounded-xl border border-[#E4E4E7] bg-white px-3.5 py-2.5 text-sm focus:border-[#E11D62] focus:outline-none"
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
                    min="0"
                    required
                    value={form.stock}
                    onChange={(event) =>
                      setForm((prev) => ({
                        ...prev,
                        stock: event.target.value,
                      }))
                    }
                    className="w-full rounded-xl border border-[#E4E4E7] px-3.5 py-2.5 text-sm focus:border-[#E11D62] focus:outline-none"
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
                    className="w-full rounded-xl border border-[#E4E4E7] px-3.5 py-2.5 text-sm focus:border-[#E11D62] focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-[#52525B]">
                  Descripción
                </label>
                <textarea
                  rows={2}
                  value={form.description}
                  onChange={(event) =>
                    setForm((prev) => ({
                      ...prev,
                      description: event.target.value,
                    }))
                  }
                  placeholder="Materiales, tallas, notas olfativas o detalles de la pieza..."
                  className="w-full rounded-xl border border-[#E4E4E7] px-3.5 py-2.5 text-sm focus:border-[#E11D62] focus:outline-none"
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
                    className="w-full rounded-xl border border-[#E4E4E7] px-3.5 py-2.5 text-sm focus:border-[#E11D62] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-[#52525B]">
                    Precio venta ($) *
                  </label>
                  <input
                    type="number"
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
                    className="w-full rounded-xl border border-[#E4E4E7] px-3.5 py-2.5 text-sm focus:border-[#E11D62] focus:outline-none"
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
                    className="w-full rounded-xl border border-[#E4E4E7] bg-white px-3.5 py-2.5 text-sm focus:border-[#E11D62] focus:outline-none"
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
                    step="0.01"
                    min="0"
                    value={form.commission_value}
                    onChange={(event) =>
                      setForm((prev) => ({
                        ...prev,
                        commission_value: event.target.value,
                      }))
                    }
                    className="w-full rounded-xl border border-[#E4E4E7] px-3.5 py-2.5 text-sm focus:border-[#E11D62] focus:outline-none"
                  />
                </div>
              </div>

              {/* Panel de cálculo financiero en vivo */}
              <div className="rounded-2xl border border-[#FECDD8] bg-[#F8F9FA] p-4">
                <div className="mb-3 flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.16em] text-[#E11D62]">
                  <Calculator className="h-4 w-4" />
                  <span>Cálculo financiero en vivo (por prenda)</span>
                </div>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  <div className="rounded-xl bg-white p-3">
                    <p className="text-[11px] text-[#52525B]">Comisión ($)</p>
                    <p className="mt-1 text-base font-semibold text-[#18181B]">
                      {financialCalculatorService.formatMXN(
                        liveBreakdown.commissionAmount
                      )}
                    </p>
                  </div>
                  <div className="rounded-xl bg-white p-3">
                    <p className="text-[11px] text-[#52525B]">
                      Ganancia Neta ($)
                    </p>
                    <p
                      className={`mt-1 text-base font-semibold ${
                        liveBreakdown.isProfitable
                          ? "text-[#059669]"
                          : "text-[#DC2626]"
                      }`}
                    >
                      {financialCalculatorService.formatMXN(
                        liveBreakdown.netProfit
                      )}
                    </p>
                  </div>
                  <div className="rounded-xl bg-white p-3">
                    <p className="text-[11px] text-[#52525B]">Margen Neto</p>
                    <p className="mt-1 text-base font-semibold text-[#18181B]">
                      {liveBreakdown.netMarginPercent}%
                    </p>
                  </div>
                  <div className="rounded-xl bg-white p-3">
                    <p className="text-[11px] text-[#52525B]">ROI s/ Costo</p>
                    <p className="mt-1 text-base font-semibold text-[#18181B]">
                      {liveBreakdown.roiPercent}%
                    </p>
                  </div>
                </div>
              </div>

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
            </div>

            <div className="flex shrink-0 gap-2.5 border-t border-[#E4E4E7] bg-white px-5 pt-3.5 pb-[max(0.9rem,env(safe-area-inset-bottom))] sm:justify-end sm:px-7 sm:py-4">
              <Button
                type="button"
                variant="outline"
                className="flex-1 sm:flex-none"
                onClick={() => setIsModalOpen(false)}
              >
                Cancelar
              </Button>
              <Button
                type="submit"
                isLoading={isSaving}
                size="lg"
                className="flex-[1.5] sm:flex-none"
              >
                {editingProduct ? "Guardar cambios" : "Guardar artículo"}
              </Button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
