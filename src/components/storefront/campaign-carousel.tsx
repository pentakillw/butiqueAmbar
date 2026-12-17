"use client";

import { AnimatePresence, motion } from "framer-motion";
import { ArrowRight, ChevronLeft, ChevronRight, Tag } from "lucide-react";
import { useEffect, useState } from "react";
import { Badge } from "@/components/ui/badge";
import type { Campaign } from "@/domain/types/campaign.types";
import type { ProductCategory } from "@/domain/types/product.types";

interface CampaignCarouselProps {
  readonly campaigns: readonly Campaign[];
  readonly onSelectCategory: (category: ProductCategory | "todas") => void;
}

const DEFAULT_FALLBACK_CAMPAIGN: Campaign = {
  id: "default-navidad",
  title: "Temporada Festiva Ámbar",
  subtitle: "Edición Especial de Regalos",
  description:
    "Descubre nuestra curaduría en joyería dorada, fragancias y vestidos fluidos con detalles de regalo listos para celebrar.",
  discount_label: "Hasta 25% OFF",
  image_url: "/images/promo-navidad.webp",
  target_category: null,
  is_active: true,
  display_order: 0,
  starts_at: null,
  ends_at: null,
  created_at: "",
  updated_at: "",
};

export function CampaignCarousel({
  campaigns,
  onSelectCategory,
}: CampaignCarouselProps) {
  const slides =
    campaigns.length > 0 ? campaigns : [DEFAULT_FALLBACK_CAMPAIGN];
  const [activeIndex, setActiveIndex] = useState(0);

  useEffect(() => {
    if (slides.length <= 1) {
      return;
    }

    const timer = window.setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % slides.length);
    }, 6500);

    return () => window.clearInterval(timer);
  }, [slides.length]);

  const safeIndex = activeIndex % slides.length;
  const currentSlide = slides[safeIndex] ?? DEFAULT_FALLBACK_CAMPAIGN;

  const handlePrev = () => {
    setActiveIndex((prev) => (prev - 1 + slides.length) % slides.length);
  };

  const handleNext = () => {
    setActiveIndex((prev) => (prev + 1) % slides.length);
  };

  const handleExploreCampaign = () => {
    onSelectCategory(currentSlide.target_category ?? "todas");
    const catalogElement = document.getElementById("catalogo");
    catalogElement?.scrollIntoView({ behavior: "smooth" });
  };

  return (
    <section
      id="campanas"
      className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8"
    >
      <div className="mb-8 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.22em] text-[#FF2E5B]">
            Campañas y Promociones
          </p>
          <h2 className="mt-2 font-extrabold text-3xl font-medium text-[#18181B] sm:text-4xl">
            Destacados de Temporada
          </h2>
        </div>

        {slides.length > 1 && (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handlePrev}
              aria-label="Campaña anterior"
              className="flex h-10 w-10 items-center justify-center rounded-full border border-[#E4E4E7] bg-white text-[#18181B] transition-colors hover:border-[#FF2E5B] hover:text-[#FF2E5B]"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={handleNext}
              aria-label="Siguiente campaña"
              className="flex h-10 w-10 items-center justify-center rounded-full border border-[#E4E4E7] bg-white text-[#18181B] transition-colors hover:border-[#FF2E5B] hover:text-[#FF2E5B]"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        )}
      </div>

      <div className="relative overflow-hidden rounded-3xl border border-[#E4E4E7] bg-white shadow-sm">
        <AnimatePresence mode="wait">
          <motion.div
            key={currentSlide.id}
            initial={{ opacity: 0, x: 24 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -24 }}
            transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
            className="grid min-h-[380px] grid-cols-1 lg:grid-cols-12"
          >
            <div className="relative h-72 overflow-hidden lg:col-span-7 lg:h-auto">
              <img
                src={currentSlide.image_url}
                alt={currentSlide.title}
                className="h-full w-full object-cover"
              />
              {currentSlide.discount_label && (
                <div className="absolute left-5 top-5">
                  <Badge variant="amber" className="px-4 py-1.5 shadow-md">
                    <Tag className="h-3 w-3" />
                    <span>{currentSlide.discount_label}</span>
                  </Badge>
                </div>
              )}
            </div>

            <div className="flex flex-col justify-center p-8 sm:p-10 lg:col-span-5">
              {currentSlide.subtitle && (
                <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#FF2E5B]">
                  {currentSlide.subtitle}
                </p>
              )}

              <h3 className="mt-3 font-extrabold text-3xl font-semibold leading-tight text-[#18181B] sm:text-4xl">
                {currentSlide.title}
              </h3>

              {currentSlide.description && (
                <p className="mt-4 text-sm leading-relaxed text-[#52525B]">
                  {currentSlide.description}
                </p>
              )}

              <div className="mt-8 flex flex-wrap items-center gap-4">
                <button
                  type="button"
                  onClick={handleExploreCampaign}
                  className="inline-flex items-center gap-2 rounded-full bg-[#18181B] px-6 py-3 text-xs font-semibold uppercase tracking-[0.16em] text-[#FFFFFF] transition-colors hover:bg-[#FF2E5B]"
                >
                  <span>Ver promoción</span>
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            </div>
          </motion.div>
        </AnimatePresence>

        {slides.length > 1 && (
          <div className="flex items-center justify-center gap-2 border-t border-[#E4E4E7]/70 bg-[#FFFFFF]/60 py-3">
            {slides.map((slide, index) => (
              <button
                key={slide.id}
                type="button"
                aria-label={`Ir a campaña ${index + 1}`}
                onClick={() => setActiveIndex(index)}
                className={`h-2 rounded-full transition-all ${
                  index === safeIndex
                    ? "w-8 bg-[#FF2E5B]"
                    : "w-2 bg-[#D4D4D8] hover:bg-[#FF2E5B]/60"
                }`}
              />
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
