"use client";

import { motion, useScroll, useSpring, useTransform } from "framer-motion";
import { Sparkles } from "lucide-react";
import { useRef } from "react";

export function EditorialStoryParallax() {
  const containerRef = useRef<HTMLElement | null>(null);

  const { scrollYProgress } = useScroll({
    target: containerRef,
    offset: ["start end", "end start"],
  });

  const smooth = useSpring(scrollYProgress, {
    stiffness: 90,
    damping: 25,
    mass: 0.35,
  });

  // Escritorio: contramovimiento dramático en 3 columnas
  const leftColumnY = useTransform(smooth, [0, 1], [110, -120]);
  const centerQuoteY = useTransform(smooth, [0, 1], [32, -32]);
  const rightColumnY = useTransform(smooth, [0, 1], [-100, 115]);

  // Móvil: contramovimiento limpio en 2 columnas lado a lado sin colisiones
  const mobileLeftY = useTransform(smooth, [0, 1], [24, -24]);
  const mobileRightY = useTransform(smooth, [0, 1], [-24, 24]);

  const sealRotate = useTransform(smooth, [0, 1], [0, 220]);
  const imageZoom = useTransform(smooth, [0, 0.5, 1], [1.16, 1.03, 1.14]);

  return (
    <section
      ref={containerRef}
      className="relative overflow-hidden border-y border-[#E4E4E7] bg-[#18181B] py-20 text-[#FFFFFF] sm:py-28 lg:py-36"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -left-24 top-1/3 h-72 w-72 rounded-full bg-[#FF2E5B]/15 blur-[110px] sm:h-96 sm:w-96 sm:blur-[130px]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-24 bottom-1/4 h-72 w-72 rounded-full bg-[#FF2E5B]/10 blur-[110px] sm:h-96 sm:w-96 sm:blur-[130px]"
      />

      <div className="relative z-10 mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        {/* Vista Móvil y Tablet (< lg): Manifiesto arriba + Dúo editorial en contramovimiento */}
        <div className="space-y-10 lg:hidden">
          <div className="flex flex-col items-center text-center">
            <motion.div
              style={{ rotate: sealRotate }}
              className="mb-6 flex h-18 w-18 items-center justify-center rounded-full border border-[#FF2E5B]/45 bg-[#FF2E5B]/15 text-[#FF2E5B] will-change-transform"
            >
              <Sparkles className="h-6 w-6" />
            </motion.div>

            <p className="text-[11px] font-semibold uppercase tracking-[0.26em] text-[#FF2E5B]">
              Manifiesto Ámbar
            </p>
            <h2 className="mt-3 font-extrabold text-4xl font-light leading-tight text-[#FFFFFF]">
              Vestirse es un ritual de{" "}
              <span className="italic text-[#FF2E5B]">luz propia</span>.
            </h2>
            <p className="mt-4 max-w-sm text-sm font-light leading-relaxed text-[#D4D4D8]">
              Seleccionamos cada prenda, joya, fragancia y accesorio en lotes
              curados para que cada combinación se sienta única y atemporal.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-3.5 py-4 sm:gap-5">
            <motion.div
              style={{ y: mobileLeftY }}
              className="space-y-2.5 will-change-transform"
            >
              <div className="overflow-hidden rounded-2xl border border-white/10">
                <motion.img
                  style={{ scale: imageZoom }}
                  src="/images/cat-joyeria.webp"
                  alt="Detalle de joyería en chapa de oro Boutique Ámbar"
                  className="aspect-[3/4] w-full object-cover"
                />
              </div>
              <p className="text-[10px] font-medium uppercase tracking-[0.18em] text-[#FF2E5B]">
                01 · Chapa de oro
              </p>
            </motion.div>

            <motion.div
              style={{ y: mobileRightY }}
              className="space-y-2.5 will-change-transform"
            >
              <p className="text-right text-[10px] font-medium uppercase tracking-[0.18em] text-[#FF2E5B]">
                02 · Fragancias
              </p>
              <div className="overflow-hidden rounded-2xl border border-white/10">
                <motion.img
                  style={{ scale: imageZoom }}
                  src="/images/cat-perfumes.webp"
                  alt="Fragancias femeninas Boutique Ámbar"
                  className="aspect-[3/4] w-full object-cover"
                />
              </div>
            </motion.div>
          </div>

          <div className="flex justify-center">
            <a
              href="#catalogo"
              className="inline-flex items-center rounded-full border border-[#FF2E5B]/50 px-7 py-3 text-xs font-semibold uppercase tracking-[0.2em] text-[#FF2E5B] transition-colors hover:border-[#FF2E5B] hover:bg-[#FF2E5B] hover:text-white"
            >
              Descubrir piezas
            </a>
          </div>
        </div>

        {/* Vista Escritorio (lg+): 3 columnas cinematográficas en contramovimiento */}
        <div className="hidden items-center gap-10 lg:grid lg:grid-cols-12">
          <motion.div
            style={{ y: leftColumnY }}
            className="space-y-6 will-change-transform lg:col-span-4"
          >
            <div className="overflow-hidden rounded-3xl border border-white/10">
              <motion.img
                style={{ scale: imageZoom }}
                src="/images/cat-joyeria.webp"
                alt="Detalle de joyería en chapa de oro Boutique Ámbar"
                className="aspect-[3/4] w-full object-cover"
              />
            </div>
            <p className="text-xs font-medium uppercase tracking-[0.22em] text-[#FF2E5B]">
              01 · Destellos en chapa de oro
            </p>
          </motion.div>

          <motion.div
            style={{ y: centerQuoteY }}
            className="flex flex-col items-center text-center will-change-transform lg:col-span-4"
          >
            <motion.div
              style={{ rotate: sealRotate }}
              className="mb-8 flex h-24 w-24 items-center justify-center rounded-full border border-[#FF2E5B]/45 bg-[#FF2E5B]/15 text-[#FF2E5B]"
            >
              <Sparkles className="h-8 w-8" />
            </motion.div>

            <p className="text-[11px] font-semibold uppercase tracking-[0.28em] text-[#FF2E5B]">
              Manifiesto Ámbar
            </p>
            <h2 className="mt-4 font-extrabold text-5xl font-light leading-tight text-[#FFFFFF]">
              Vestirse es un ritual de{" "}
              <span className="italic text-[#FF2E5B]">luz propia</span>.
            </h2>
            <p className="mt-6 max-w-sm text-sm font-light leading-relaxed text-[#D4D4D8]">
              Seleccionamos cada prenda, joya, fragancia y accesorio en lotes
              curados para que cada combinación se sienta única, cálida y
              atemporal.
            </p>

            <a
              href="#catalogo"
              className="mt-8 inline-flex items-center rounded-full border border-[#FF2E5B]/50 px-7 py-3 text-xs font-semibold uppercase tracking-[0.2em] text-[#FF2E5B] transition-colors hover:border-[#FF2E5B] hover:bg-[#FF2E5B] hover:text-white"
            >
              Descubrir piezas
            </a>
          </motion.div>

          <motion.div
            style={{ y: rightColumnY }}
            className="space-y-6 will-change-transform lg:col-span-4"
          >
            <p className="text-right text-xs font-medium uppercase tracking-[0.22em] text-[#FF2E5B]">
              02 · Fragancias ambarinas
            </p>
            <div className="overflow-hidden rounded-3xl border border-white/10">
              <motion.img
                style={{ scale: imageZoom }}
                src="/images/cat-perfumes.webp"
                alt="Fragancias femeninas Boutique Ámbar"
                className="aspect-[3/4] w-full object-cover"
              />
            </div>
          </motion.div>
        </div>
      </div>
    </section>
  );
}
