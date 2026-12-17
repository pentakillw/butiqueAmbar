"use client";

import { motion, useScroll, useSpring, useTransform } from "framer-motion";
import { ArrowDown, ArrowRight, Heart, MapPin, ShoppingBag } from "lucide-react";
import { useRef } from "react";
import { STORE_COVERAGE_NOTICE } from "@/domain/constants/store.constants";

export function HeroParallax() {
  const containerRef = useRef<HTMLElement | null>(null);

  const { scrollYProgress } = useScroll({
    target: containerRef,
    offset: ["start start", "end end"],
  });

  const smoothProgress = useSpring(scrollYProgress, {
    stiffness: 95,
    damping: 26,
    mass: 0.35,
  });

  // Expansión limpia y luminosa del banner fashion
  const frameScale = useTransform(smoothProgress, [0, 0.72], [0.92, 1.03]);
  const frameRadius = useTransform(smoothProgress, [0, 0.55], [28, 0]);
  const imageY = useTransform(smoothProgress, [0, 1], ["-4%", "8%"]);

  // Split tipográfico moderno en blanco y fiusha
  const leftWordX = useTransform(smoothProgress, [0, 1], ["0%", "-14%"]);
  const rightWordX = useTransform(smoothProgress, [0, 1], ["0%", "14%"]);

  // Tarjeta flotante y corazones fashion en movimiento parallax
  const floatingHeartY = useTransform(smoothProgress, [0, 1], [30, -90]);
  const scrollHintOpacity = useTransform(smoothProgress, [0, 0.25], [1, 0]);

  return (
    <section
      ref={containerRef}
      className="relative h-[165vh] w-full bg-white md:h-[185vh]"
    >
      <div className="sticky top-0 flex h-[100dvh] w-full items-center justify-center overflow-hidden bg-white px-0 pt-20 sm:px-6 lg:px-8">
        <motion.div
          style={{
            scale: frameScale,
            borderRadius: frameRadius,
          }}
          className="relative grid h-[84dvh] w-full max-w-7xl overflow-hidden border border-[#E4E4E7] bg-[#F8F9FA] shadow-xl will-change-transform lg:grid-cols-12"
        >
          {/* Lado Izquierdo: Blanco puro minimalista con tipografía bold y botón fiusha */}
          <div className="relative z-20 flex flex-col justify-center bg-white/95 p-6 backdrop-blur-sm sm:p-10 lg:col-span-6 lg:bg-white lg:p-14">
            <div className="mb-4 inline-flex w-fit items-center gap-2 rounded-full bg-[#FFF0F4] px-3.5 py-1.5 text-[11px] font-bold uppercase tracking-[0.16em] text-[#FF2E5B]">
              <Heart className="h-3.5 w-3.5 fill-[#FF2E5B] text-[#FF2E5B]" />
              <span>Nueva Temporada Fashion</span>
            </div>

            <div className="leading-[0.95]">
              <motion.h1
                style={{ x: leftWordX }}
                className="text-4xl font-extrabold tracking-tight text-[#18181B] will-change-transform sm:text-6xl lg:text-7xl"
              >
                Woman
              </motion.h1>
              <motion.p
                style={{ x: rightWordX }}
                className="text-4xl font-extrabold tracking-tight text-[#FF2E5B] will-change-transform sm:text-6xl lg:text-7xl"
              >
                Fashion.
              </motion.p>
            </div>

            <p className="mt-5 max-w-md text-sm leading-relaxed text-[#52525B] sm:text-base">
              Ropa en tendencia, joyería dorada, perfumes y accesorios elegidos
              para resaltar tu estilo todos los días.
            </p>

            <div className="mt-7 flex flex-wrap items-center gap-3">
              <a
                href="#catalogo"
                className="inline-flex items-center gap-2 rounded-lg bg-[#FF2E5B] px-6 py-3.5 text-xs font-bold uppercase tracking-[0.14em] text-white shadow-md shadow-[#FF2E5B]/25 transition-all hover:bg-[#E11D48]"
              >
                <ShoppingBag className="h-4 w-4" />
                <span>Comprar ahora</span>
              </a>

              <a
                href="#colecciones"
                className="inline-flex items-center gap-2 rounded-lg border border-[#18181B] bg-white px-6 py-3.5 text-xs font-bold uppercase tracking-[0.14em] text-[#18181B] transition-all hover:bg-[#18181B] hover:text-white"
              >
                <span>Ver colecciones</span>
                <ArrowRight className="h-4 w-4" />
              </a>
            </div>

            <div className="mt-6 flex items-center gap-2 text-xs font-semibold text-[#52525B]">
              <MapPin className="h-4 w-4 shrink-0 text-[#FF2E5B]" />
              <span>{STORE_COVERAGE_NOTICE}</span>
            </div>
          </div>

          {/* Lado Derecho: Fotografía fashion con parallax suave y detalles de corazones rojos */}
          <div className="relative h-full min-h-[260px] overflow-hidden bg-[#FFF0F4] lg:col-span-6">
            <motion.img
              style={{ y: imageY, scale: 1.12 }}
              src="/images/hero-banner.webp"
              alt="Moda femenina Boutique Ámbar"
              className="h-full w-full object-cover object-center will-change-transform"
            />

            {/* Tarjeta flotante boutique con corazón rojo */}
            <motion.div
              style={{ y: floatingHeartY }}
              className="absolute bottom-5 right-5 z-20 hidden items-center gap-3 rounded-2xl bg-white/95 px-4 py-3 shadow-xl backdrop-blur-md sm:flex"
            >
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#FFF0F4] text-[#FF2E5B]">
                <Heart className="h-5 w-5 fill-[#FF2E5B]" />
              </span>
              <div>
                <p className="text-xs font-extrabold text-[#18181B]">
                  Boutique Ámbar
                </p>
                <p className="text-[11px] font-medium text-[#52525B]">
                  Pedido rápido por WhatsApp
                </p>
              </div>
            </motion.div>
          </div>
        </motion.div>

        {/* Indicador de scroll */}
        <motion.div
          style={{ opacity: scrollHintOpacity }}
          className="pointer-events-none absolute bottom-4 left-1/2 z-30 flex -translate-x-1/2 items-center gap-2 rounded-full border border-[#E4E4E7] bg-white/95 px-4 py-1.5 text-[10px] font-bold uppercase tracking-[0.2em] text-[#18181B] shadow-sm"
        >
          <span>Desliza para recorrer</span>
          <ArrowDown className="h-3.5 w-3.5 text-[#FF2E5B]" />
        </motion.div>
      </div>
    </section>
  );
}
