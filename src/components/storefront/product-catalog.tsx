"use client";

import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowUpDown,
  Check,
  Eye,
  Heart,
  LayoutGrid,
  PackageCheck,
  Search,
  ShoppingBag,
  Sparkles,
  Tag,
  X,
} from "lucide-react";
import { useMemo, useState } from "react";
import { useCart } from "@/components/storefront/cart-context";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { PRODUCT_CATEGORIES } from "@/domain/constants/store.constants";
import type { Product, ProductCategory } from "@/domain/types/product.types";
import { financialCalculatorService } from "@/services/financial-calculator.service";

interface ProductCatalogProps {
  readonly products: readonly Product[];
  readonly selectedCategory: ProductCategory | "todas";
  readonly onSelectCategory: (category: ProductCategory | "todas") => void;
}

type SortOption = "featured" | "price_asc" | "price_desc";
type ViewMode = "editorial" | "gallery";

const CATEGORY_LABELS: Record<ProductCategory, string> = {
  ropa: "Ropa",
  joyeria: "Joyería",
  perfumes: "Perfumes",
  accesorios: "Accesorios",
};

const CATEGORY_FALLBACK_IMAGES: Record<ProductCategory, string> = {
  ropa: "/images/cat-ropa.webp",
  joyeria: "/images/cat-joyeria.webp",
  perfumes: "/images/cat-perfumes.webp",
  accesorios: "/images/cat-accesorios.webp",
};

const EDITORIAL_PREVIEW_PRODUCTS: readonly Product[] = [
  {
    id: "preview-vestido-arena",
    sku: "AMB-ROP-01",
    name: "Vestido Fluido Lino Arena",
    description:
      "Silueta fresca de caída natural ideal para cualquier salida de día o tarde.",
    category: "ropa",
    image_url: "/images/hero-banner.webp",
    cost_price: 450,
    sale_price: 1190,
    commission_type: "percentage",
    commission_value: 10,
    stock: 6,
    promo_badge: "Nuevo",
    is_active: true,
    created_at: "",
    updated_at: "",
  },
  {
    id: "preview-collar-ambar",
    sku: "AMB-JOY-02",
    name: "Set Collar & Aretes Chapa 18k",
    description:
      "Cadena minimalista y arracadas en chapa de oro con brillo duradero.",
    category: "joyeria",
    image_url: "/images/cat-joyeria.webp",
    cost_price: 220,
    sale_price: 680,
    commission_type: "percentage",
    commission_value: 12,
    stock: 9,
    promo_badge: "Top Ventas",
    is_active: true,
    created_at: "",
    updated_at: "",
  },
  {
    id: "preview-perfume-lumiere",
    sku: "AMB-PER-03",
    name: "Eau de Parfum Ámbar Lumière",
    description:
      "Fragancia femenina con notas florales dulces, jazmín blanco y vainilla.",
    category: "perfumes",
    image_url: "/images/cat-perfumes.webp",
    cost_price: 380,
    sale_price: 950,
    commission_type: "percentage",
    commission_value: 10,
    stock: 5,
    promo_badge: "Favorito",
    is_active: true,
    created_at: "",
    updated_at: "",
  },
  {
    id: "preview-bolso-travertino",
    sku: "AMB-ACC-04",
    name: "Bolso Estructurado & Mascada",
    description:
      "Bolso de mano moderno con herrajes dorados y mascada suave incluida.",
    category: "accesorios",
    image_url: "/images/cat-accesorios.webp",
    cost_price: 410,
    sale_price: 1090,
    commission_type: "percentage",
    commission_value: 10,
    stock: 4,
    promo_badge: "-15% OFF",
    is_active: true,
    created_at: "",
    updated_at: "",
  },
  {
    id: "preview-blusa-seda",
    sku: "AMB-ROP-05",
    name: "Conjunto Boutique Tendencia",
    description:
      "Prendas versátiles y ligeras diseñadas para combinar con todos tus looks.",
    category: "ropa",
    image_url: "/images/cat-ropa.webp",
    cost_price: 390,
    sale_price: 980,
    commission_type: "percentage",
    commission_value: 10,
    stock: 7,
    promo_badge: null,
    is_active: true,
    created_at: "",
    updated_at: "",
  },
];

export function ProductCatalog({
  products,
  selectedCategory,
  onSelectCategory,
}: ProductCatalogProps) {
  const { addItem, getItemQuantity } = useCart();
  const [searchQuery, setSearchQuery] = useState("");
  const [onlyPromos, setOnlyPromos] = useState(false);
  const [sortBy, setSortBy] = useState<SortOption>("featured");
  const [viewMode, setViewMode] = useState<ViewMode>("gallery");
  const [quickViewProduct, setQuickViewProduct] = useState<Product | null>(null);
  const [favorites, setFavorites] = useState<string[]>([]);

  const isPreviewMode = products.length === 0;
  const catalogSource = isPreviewMode ? EDITORIAL_PREVIEW_PRODUCTS : products;

  const toggleFavorite = (productId: string) => {
    setFavorites((prev) =>
      prev.includes(productId)
        ? prev.filter((id) => id !== productId)
        : [...prev, productId]
    );
  };

  const categoryCounts = useMemo(() => {
    const counts: Record<ProductCategory | "todas", number> = {
      todas: catalogSource.length,
      ropa: 0,
      joyeria: 0,
      perfumes: 0,
      accesorios: 0,
    };

    for (const item of catalogSource) {
      counts[item.category] += 1;
    }
    return counts;
  }, [catalogSource]);

  const filteredProducts = useMemo(() => {
    const normalizedSearch = searchQuery.trim().toLowerCase();

    const filtered = catalogSource.filter((product) => {
      if (
        selectedCategory !== "todas" &&
        product.category !== selectedCategory
      ) {
        return false;
      }

      if (onlyPromos && !product.promo_badge) {
        return false;
      }

      if (normalizedSearch.length > 0) {
        const matchesName = product.name
          .toLowerCase()
          .includes(normalizedSearch);
        const matchesDescription = product.description
          .toLowerCase()
          .includes(normalizedSearch);
        const matchesSku = product.sku.toLowerCase().includes(normalizedSearch);
        const matchesPromo =
          product.promo_badge?.toLowerCase().includes(normalizedSearch) ??
          false;

        return matchesName || matchesDescription || matchesSku || matchesPromo;
      }

      return true;
    });

    if (sortBy === "price_asc") {
      return [...filtered].sort(
        (a, b) => Number(a.sale_price) - Number(b.sale_price)
      );
    }

    if (sortBy === "price_desc") {
      return [...filtered].sort(
        (a, b) => Number(b.sale_price) - Number(a.sale_price)
      );
    }

    return filtered;
  }, [catalogSource, selectedCategory, onlyPromos, searchQuery, sortBy]);

  return (
    <section
      id="catalogo"
      className="relative mx-auto max-w-7xl bg-white px-4 py-20 sm:px-6 lg:px-8"
    >
      {/* Cabecera fashion minimalista */}
      <div className="mb-10 flex flex-col justify-between gap-6 lg:flex-row lg:items-end">
        <div className="max-w-2xl">
          <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-[0.2em] text-[#FF2E5B]">
            <Heart className="h-3.5 w-3.5 fill-[#FF2E5B] text-[#FF2E5B]" />
            <span>Productos Exclusivos</span>
          </div>
          <h2 className="mt-2 text-3xl font-extrabold tracking-tight text-[#18181B] sm:text-5xl">
            Elige tus <span className="text-[#FF2E5B]">favoritos</span>
          </h2>
          {isPreviewMode && (
            <p className="mt-3 inline-flex items-center gap-2 rounded-lg border border-[#FECDD8] bg-[#FFF0F4] px-3.5 py-1.5 text-xs text-[#52525B]">
              <span>
                Mostrando vista previa. Sube tu inventario real en{" "}
                <strong className="text-[#E11D62]">/admin/inventario</strong>.
              </span>
            </p>
          )}
        </div>

        {/* Controles de vista y orden */}
        <div className="flex flex-wrap items-center gap-3">
          <div className="inline-flex items-center rounded-lg border border-[#E4E4E7] bg-[#F8F9FA] p-1">
            <button
              type="button"
              onClick={() => setViewMode("gallery")}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-bold transition-colors ${
                viewMode === "gallery"
                  ? "bg-[#18181B] text-white"
                  : "text-[#52525B] hover:text-[#18181B]"
              }`}
            >
              <LayoutGrid className="h-3.5 w-3.5" />
              <span>Tienda</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode("editorial")}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-bold transition-colors ${
                viewMode === "editorial"
                  ? "bg-[#18181B] text-white"
                  : "text-[#52525B] hover:text-[#18181B]"
              }`}
            >
              <Sparkles className="h-3.5 w-3.5" />
              <span>Lookbook</span>
            </button>
          </div>

          <div className="relative">
            <ArrowUpDown className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#52525B]" />
            <select
              aria-label="Ordenar productos"
              value={sortBy}
              onChange={(event) => setSortBy(event.target.value as SortOption)}
              className="rounded-lg border border-[#E4E4E7] bg-white py-2 pl-9 pr-4 text-xs font-bold text-[#18181B] focus:border-[#FF2E5B] focus:outline-none"
            >
              <option value="featured">Destacados</option>
              <option value="price_asc">Precio: menor a mayor</option>
              <option value="price_desc">Precio: mayor a menor</option>
            </select>
          </div>
        </div>
      </div>

      {/* Barra flotante blanca limpia con selección fiusha */}
      <div className="sticky top-[calc(6.5rem+env(safe-area-inset-top))] z-30 mb-8 rounded-2xl border border-[#E4E4E7] bg-white/95 p-2.5 shadow-md backdrop-blur-md sm:top-[calc(7rem+env(safe-area-inset-top))] sm:mb-10 sm:p-3">
        <div className="flex flex-col gap-2.5 lg:flex-row lg:items-center lg:justify-between lg:gap-3">
          <div className="no-scrollbar flex flex-nowrap items-center gap-1.5 overflow-x-auto pb-0.5 lg:flex-wrap lg:overflow-visible lg:pb-0">
            {(
              [
                { value: "todas", label: "Todas" },
                ...PRODUCT_CATEGORIES.map((c) => ({
                  value: c.value,
                  label: c.label,
                })),
              ] as readonly { value: ProductCategory | "todas"; label: string }[]
            ).map((tab) => {
              const isSelected = selectedCategory === tab.value;
              return (
                <button
                  key={tab.value}
                  type="button"
                  onClick={() => onSelectCategory(tab.value)}
                  className={`relative shrink-0 rounded-lg px-3.5 py-2 text-[11px] font-bold uppercase tracking-[0.12em] transition-colors sm:px-4 sm:text-xs ${
                    isSelected
                      ? "text-white"
                      : "text-[#52525B] hover:text-[#18181B]"
                  }`}
                >
                  {isSelected && (
                    <motion.span
                      layoutId="activeCatalogCategory"
                      transition={{
                        type: "spring",
                        stiffness: 380,
                        damping: 32,
                      }}
                      className="absolute inset-0 rounded-lg bg-[#FF2E5B]"
                    />
                  )}
                  <span className="relative z-10 flex items-center gap-1.5">
                    <span>{tab.label}</span>
                    <span
                      className={`text-[10px] ${
                        isSelected ? "text-white/90" : "text-zinc-400"
                      }`}
                    >
                      {categoryCounts[tab.value]}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2">
            <div className="relative flex-1 sm:min-w-[230px]">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(event) => setSearchQuery(event.target.value)}
                placeholder="Buscar producto o SKU..."
                className="w-full rounded-lg border border-[#E4E4E7] bg-[#F8F9FA] py-2 pl-8 pr-8 text-xs text-[#18181B] placeholder:text-zinc-400 focus:border-[#FF2E5B] focus:bg-white focus:outline-none"
              />
              {searchQuery && (
                <button
                  type="button"
                  aria-label="Limpiar búsqueda"
                  onClick={() => setSearchQuery("")}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-[#18181B]"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={() => setOnlyPromos((prev) => !prev)}
              className={`inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg border px-3.5 py-2 text-[11px] font-bold uppercase tracking-[0.1em] transition-colors sm:px-4 sm:text-xs ${
                onlyPromos
                  ? "border-[#18181B] bg-[#18181B] text-white"
                  : "border-[#E4E4E7] bg-white text-[#52525B] hover:border-[#FF2E5B] hover:text-[#FF2E5B]"
              }`}
            >
              <Tag className="h-3.5 w-3.5" />
              <span>Ofertas</span>
            </button>
          </div>
        </div>
      </div>

      {/* Cuadrícula de productos limpia blanco + corazones rojos */}
      {filteredProducts.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-[#D4D4D8] bg-[#F8F9FA] px-6 py-20 text-center">
          <Heart className="h-8 w-8 text-[#FF2E5B]" />
          <h3 className="mt-4 text-2xl font-bold text-[#18181B]">
            No encontramos productos con esos filtros
          </h3>
          <p className="mt-2 max-w-md text-sm text-[#52525B]">
            Limpia los filtros para ver toda la colección disponible.
          </p>
          <Button
            variant="outline"
            className="mt-6"
            onClick={() => {
              onSelectCategory("todas");
              setSearchQuery("");
              setOnlyPromos(false);
            }}
          >
            Ver todo el catálogo
          </Button>
        </div>
      ) : (
        <motion.div
          layout
          className={
            viewMode === "editorial"
              ? "grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-12"
              : "grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4"
          }
        >
          <AnimatePresence mode="popLayout">
            {filteredProducts.map((product, index) => {
              const quantityInCart = getItemQuantity(product.id);
              const isOutOfStock = product.stock <= 0;
              const reachedStockLimit =
                !isOutOfStock && quantityInCart >= product.stock;
              const isFavorite = favorites.includes(product.id);
              const imageSrc =
                product.image_url || CATEGORY_FALLBACK_IMAGES[product.category];

              const isHeroFeature =
                viewMode === "editorial" && (index === 0 || index === 3);
              const colSpanClass =
                viewMode === "editorial"
                  ? isHeroFeature
                    ? "lg:col-span-7"
                    : "lg:col-span-5"
                  : "";

              return (
                <motion.article
                  key={product.id}
                  layout
                  initial={{ opacity: 0, y: 20 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.96 }}
                  viewport={{ once: true, amount: 0.12 }}
                  transition={{ duration: 0.4 }}
                  className={`group relative flex flex-col overflow-hidden rounded-2xl border border-[#E4E4E7] bg-white shadow-xs transition-all duration-300 hover:-translate-y-1 hover:border-[#FF2E5B]/40 hover:shadow-xl ${colSpanClass}`}
                >
                  <div
                    className={`relative w-full overflow-hidden bg-[#F8F9FA] ${
                      isHeroFeature
                        ? "aspect-[4/3] lg:aspect-[16/10]"
                        : "aspect-[4/5]"
                    }`}
                  >
                    <img
                      src={imageSrc}
                      alt={product.name}
                      className="h-full w-full object-cover transition-transform duration-500 ease-out group-hover:scale-105"
                    />

                    {/* Badges superiores */}
                    <div className="absolute left-3 top-3 flex flex-wrap gap-1.5">
                      {product.promo_badge && (
                        <Badge variant="amber">{product.promo_badge}</Badge>
                      )}
                      <Badge variant="charcoal" className="opacity-90">
                        {CATEGORY_LABELS[product.category]}
                      </Badge>
                    </div>

                    {/* Botones flotantes: Corazón rojo favorito + Vista rápida */}
                    <div className="absolute right-3 top-3 flex flex-col gap-2">
                      <button
                        type="button"
                        onClick={() => toggleFavorite(product.id)}
                        aria-label={`Marcar ${product.name} como favorito`}
                        className="flex h-9 w-9 items-center justify-center rounded-full bg-white/95 text-[#FF2E5B] shadow-md transition-transform hover:scale-110 active:scale-95"
                      >
                        <Heart
                          className={`h-4 w-4 transition-all ${
                            isFavorite
                              ? "fill-[#FF2E5B] text-[#FF2E5B]"
                              : "text-[#FF2E5B]"
                          }`}
                        />
                      </button>

                      <button
                        type="button"
                        onClick={() => setQuickViewProduct(product)}
                        aria-label={`Vista rápida de ${product.name}`}
                        className="flex h-9 w-9 items-center justify-center rounded-full bg-white/95 text-[#18181B] shadow-md transition-all hover:bg-[#18181B] hover:text-white"
                      >
                        <Eye className="h-4 w-4" />
                      </button>
                    </div>

                    {isOutOfStock && (
                      <div className="absolute inset-0 flex items-center justify-center bg-white/70 backdrop-blur-[2px]">
                        <span className="rounded-lg bg-[#18181B] px-4 py-1.5 text-xs font-bold uppercase tracking-wider text-white">
                          Agotado
                        </span>
                      </div>
                    )}
                  </div>

                  {/* Cuerpo limpio blanco */}
                  <div className="flex flex-1 flex-col p-5">
                    <div className="flex items-center justify-between gap-2 text-[11px] font-semibold text-[#71717A]">
                      <span>{product.sku}</span>
                      <span
                        className={`inline-flex items-center gap-1 ${
                          isOutOfStock
                            ? "text-[#DC2626]"
                            : product.stock <= 3
                              ? "text-[#FF2E5B]"
                              : "text-[#059669]"
                        }`}
                      >
                        <PackageCheck className="h-3.5 w-3.5" />
                        <span>
                          {isOutOfStock
                            ? "Sin stock"
                            : `${product.stock} disp.`}
                        </span>
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={() => setQuickViewProduct(product)}
                      className="mt-1.5 text-left"
                    >
                      <h3 className="text-lg font-bold leading-snug text-[#18181B] transition-colors group-hover:text-[#FF2E5B]">
                        {product.name}
                      </h3>
                    </button>

                    {product.description && (
                      <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-[#52525B]">
                        {product.description}
                      </p>
                    )}

                    <div className="mt-auto pt-4">
                      <p className="mb-3.5 text-xl font-extrabold text-[#FF2E5B]">
                        {financialCalculatorService.formatMXN(
                          Number(product.sale_price)
                        )}
                      </p>

                      <Button
                        variant={quantityInCart > 0 ? "secondary" : "primary"}
                        className="w-full"
                        disabled={
                          isPreviewMode || isOutOfStock || reachedStockLimit
                        }
                        onClick={() => addItem(product)}
                      >
                        {isPreviewMode ? (
                          <span>Vista previa</span>
                        ) : quantityInCart > 0 ? (
                          <>
                            <Check className="h-4 w-4" />
                            <span>
                              {reachedStockLimit
                                ? `Máximo (${quantityInCart})`
                                : `En pedido (${quantityInCart})`}
                            </span>
                          </>
                        ) : (
                          <>
                            <ShoppingBag className="h-4 w-4" />
                            <span>Agregar al pedido</span>
                          </>
                        )}
                      </Button>
                    </div>
                  </div>
                </motion.article>
              );
            })}
          </AnimatePresence>
        </motion.div>
      )}

      {/* Modal de Vista Rápida (Bottom Sheet en móvil / Modal centrado en escritorio) */}
      <AnimatePresence>
        {quickViewProduct && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setQuickViewProduct(null)}
            className="fixed inset-0 z-50 flex items-end justify-center bg-[#18181B]/60 pt-[max(1rem,env(safe-area-inset-top))] backdrop-blur-sm sm:items-center sm:p-4"
          >
            <motion.div
              initial={{ opacity: 0, y: 60 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 60 }}
              transition={{ type: "spring", damping: 28, stiffness: 300 }}
              onClick={(event) => event.stopPropagation()}
              className="relative grid max-h-[calc(100dvh-env(safe-area-inset-top)-1rem)] w-full max-w-4xl overflow-y-auto rounded-t-3xl border border-[#E4E4E7] bg-white pb-[env(safe-area-inset-bottom)] shadow-2xl sm:max-h-[92dvh] sm:rounded-2xl sm:pb-0 md:grid-cols-12 md:overflow-hidden"
            >
              <button
                type="button"
                onClick={() => setQuickViewProduct(null)}
                aria-label="Cerrar vista rápida"
                className="absolute right-4 top-4 z-20 flex h-10 w-10 items-center justify-center rounded-full bg-white text-[#18181B] shadow-md hover:bg-[#18181B] hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>

              <div className="relative h-72 bg-[#F8F9FA] md:col-span-6 md:h-auto">
                <img
                  src={
                    quickViewProduct.image_url ||
                    CATEGORY_FALLBACK_IMAGES[quickViewProduct.category]
                  }
                  alt={quickViewProduct.name}
                  className="h-full w-full object-cover"
                />
              </div>

              <div className="flex flex-col justify-between p-6 sm:p-9 md:col-span-6">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant="charcoal">
                      {CATEGORY_LABELS[quickViewProduct.category]}
                    </Badge>
                    {quickViewProduct.promo_badge && (
                      <Badge variant="amber">
                        {quickViewProduct.promo_badge}
                      </Badge>
                    )}
                  </div>

                  <p className="mt-4 text-xs font-bold uppercase tracking-wider text-zinc-400">
                    SKU {quickViewProduct.sku}
                  </p>

                  <h3 className="mt-1 text-2xl font-extrabold text-[#18181B] sm:text-3xl">
                    {quickViewProduct.name}
                  </h3>

                  <p className="mt-3 text-3xl font-extrabold text-[#FF2E5B]">
                    {financialCalculatorService.formatMXN(
                      Number(quickViewProduct.sale_price)
                    )}
                  </p>

                  <p className="mt-4 text-sm leading-relaxed text-[#52525B]">
                    {quickViewProduct.description ||
                      "Producto seleccionado especialmente para Boutique Ámbar."}
                  </p>
                </div>

                <div className="mt-8 space-y-4 border-t border-[#E4E4E7] pt-5">
                  <div className="flex items-center justify-between text-xs text-[#52525B]">
                    <span>Disponibilidad</span>
                    <strong className="text-[#18181B]">
                      {quickViewProduct.stock > 0
                        ? `${quickViewProduct.stock} unidades disponibles`
                        : "Agotado"}
                    </strong>
                  </div>

                  <Button
                    size="lg"
                    className="w-full"
                    disabled={
                      isPreviewMode ||
                      quickViewProduct.stock <= 0 ||
                      getItemQuantity(quickViewProduct.id) >=
                        quickViewProduct.stock
                    }
                    onClick={() => {
                      addItem(quickViewProduct);
                      setQuickViewProduct(null);
                    }}
                  >
                    <ShoppingBag className="h-4 w-4" />
                    <span>
                      {isPreviewMode
                        ? "Sube productos reales en /admin/inventario"
                        : "Agregar al pedido"}
                    </span>
                  </Button>
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
}
