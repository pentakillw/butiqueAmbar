"use client";

import {
  motion,
  useScroll,
  useSpring,
  useTransform,
  type MotionValue,
} from "framer-motion";
import { ArrowUpRight, Compass } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { PRODUCT_CATEGORIES } from "@/domain/constants/store.constants";
import type { ProductCategory } from "@/domain/types/product.types";

interface CategoryShowcaseParallaxProps {
  readonly onSelectCategory: (category: ProductCategory) => void;
}

const CHAPTER_SUBTITLES: Record<ProductCategory, string> = {
  ropa: "Lino, seda y caídas orgánicas en tonos arena y crema.",
  joyeria: "Chapa de oro escultórica que captura la luz natural.",
  perfumes: "Estelas cálidas de ámbar, vainilla y flores blancas.",
  accesorios: "Detalles atemporales que completan tu silueta.",
};

interface RunwayCardProps {
  readonly index: number;
  readonly value: ProductCategory;
  readonly label: string;
  readonly description: string;
  readonly imagePath: string;
  readonly progress: MotionValue<number>;
  readonly onSelect: (category: ProductCategory) => void;
}

function RunwayCard({
  index,
  value,
  label,
  description,
  imagePath,
  progress,
  onSelect,
}: RunwayCardProps) {
  // Parallax interno fluido dentro de la ventana de la tarjeta
  const innerImageX = useTransform(progress, [0, 1], ["-8%", "8%"]);
  const numeralX = useTransform(progress, [0, 1], ["14%", "-16%"]);
  const cardLift = useTransform(
    progress,
    [0, 0.5, 1],
    index % 2 === 0 ? [10, -8, 8] : [-10, 10, -8]
  );

  return (
    <motion.button
      type="button"
      style={{ y: cardLift }}
      onClick={() => onSelect(value)}
      className="group relative flex h-[60dvh] w-[82vw] shrink-0 flex-col overflow-hidden rounded-[1.75rem] border border-[#E4E4E7]/80 bg-white text-left shadow-xl transition-shadow duration-500 hover:shadow-2xl active:scale-[0.99] sm:h-[66dvh] sm:w-[58vw] sm:rounded-[2rem] md:w-[46vw] lg:h-[70dvh] lg:w-[36vw]"
    >
      <div className="relative h-full w-full overflow-hidden bg-[#F4F4F5]">
        <motion.img
          style={{ x: innerImageX, scale: 1.18 }}
          src={imagePath}
          alt={label}
          className="h-full w-full object-cover will-change-transform transition-transform duration-700 group-hover:scale-125"
        />

        <div className="absolute inset-0 bg-gradient-to-t from-[#18181B]/88 via-[#18181B]/25 to-transparent" />

        <motion.span
          style={{ x: numeralX }}
          aria-hidden="true"
          className="pointer-events-none absolute right-5 top-3 font-extrabold text-7xl font-light italic text-[#FFFFFF]/25 will-change-transform sm:right-6 sm:top-4 sm:text-9xl"
        >
          0{index + 1}
        </motion.span>

        <span className="absolute left-5 top-5 inline-flex items-center gap-2 rounded-full border border-[#FFFFFF]/35 bg-[#18181B]/45 px-3 py-1 text-[10px] font-semibold uppercase tracking-[0.2em] text-[#FF2E5B] backdrop-blur-md sm:left-6 sm:top-6 sm:px-3.5 sm:py-1.5">
          Colección 0{index + 1}
        </span>

        <div className="absolute inset-x-0 bottom-0 p-5 sm:p-8">
          <p className="text-[11px] font-medium text-[#FF2E5B] sm:text-xs">
            {CHAPTER_SUBTITLES[value]}
          </p>
          <div className="mt-1.5 flex items-end justify-between gap-3 sm:mt-2 sm:gap-4">
            <div>
              <h3 className="font-extrabold text-3xl font-medium text-[#FFFFFF] sm:text-5xl">
                {label}
              </h3>
              <p className="mt-1.5 line-clamp-2 max-w-xs text-[11px] leading-relaxed text-[#FFFFFF]/80 sm:mt-2 sm:text-xs">
                {description}
              </p>
            </div>

            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#FFFFFF] text-[#18181B] transition-all duration-300 group-hover:rotate-12 group-hover:bg-[#FF2E5B] group-hover:text-white sm:h-12 sm:w-12">
              <ArrowUpRight className="h-4 w-4 sm:h-5 sm:w-5" />
            </span>
          </div>
        </div>
      </div>
    </motion.button>
  );
}

export function CategoryShowcaseParallax({
  onSelectCategory,
}: CategoryShowcaseParallaxProps) {
  const sectionRef = useRef<HTMLElement | null>(null);
  const trackRef = useRef<HTMLDivElement | null>(null);
  const [maxTranslateX, setMaxTranslateX] = useState(0);

  // Calcula dinámicamente el recorrido exacto en píxeles para móvil y escritorio
  useEffect(() => {
    const measureTrack = () => {
      if (!trackRef.current) return;
      const trackWidth = trackRef.current.scrollWidth;
      const viewportWidth = window.innerWidth;
      const distance = Math.max(0, trackWidth - viewportWidth);
      setMaxTranslateX(distance);
    };

    measureTrack();
    window.addEventListener("resize", measureTrack);
    return () => window.removeEventListener("resize", measureTrack);
  }, []);

  const { scrollYProgress } = useScroll({
    target: sectionRef,
    offset: ["start start", "end end"],
  });

  const smoothProgress = useSpring(scrollYProgress, {
    stiffness: 90,
    damping: 26,
    mass: 0.4,
  });

  const trackX = useTransform(smoothProgress, [0, 1], [0, -maxTranslateX]);
  const bgMarqueeX = useTransform(smoothProgress, [0, 1], ["8%", "-34%"]);
  const progressBarScale = useTransform(smoothProgress, [0, 1], [0.08, 1]);

  const handleChoose = (category: ProductCategory) => {
    onSelectCategory(category);
    const catalogElement = document.getElementById("catalogo");
    catalogElement?.scrollIntoView({ behavior: "smooth" });
  };

  return (
    <section
      id="colecciones"
      ref={sectionRef}
      className="relative h-[270vh] w-full bg-[#FFFFFF] md:h-[320vh]"
    >
      <div className="sticky top-0 flex h-[100dvh] w-full flex-col justify-between overflow-hidden pb-6 pt-20 sm:py-14">
        {/* Tipografía monumental de fondo */}
        <motion.div
          style={{ x: bgMarqueeX }}
          aria-hidden="true"
          className="pointer-events-none absolute top-1/2 -z-0 -translate-y-1/2 whitespace-nowrap font-extrabold text-[16vh] font-light italic tracking-tight text-[#FF2E5B]/[0.07] will-change-transform sm:text-[22vh]"
        >
          BOUTIQUE ÁMBAR · PASARELA EDITORIAL · ROPA · JOYERÍA · PERFUMES ·
          ACCESORIOS ·
        </motion.div>

        {/* Encabezado */}
        <div className="relative z-10 mx-auto flex w-full max-w-7xl items-end justify-between px-4 sm:px-6 lg:px-8">
          <div>
            <div className="inline-flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.22em] text-[#FF2E5B] sm:gap-2 sm:text-xs sm:tracking-[0.24em]">
              <Compass className="h-3.5 w-3.5" />
              <span>Recorrido Editorial · Desliza hacia abajo</span>
            </div>
            <h2 className="mt-1 font-extrabold text-2xl font-medium text-[#18181B] sm:mt-1.5 sm:text-5xl">
              Explora nuestras cuatro colecciones
            </h2>
          </div>

          <div className="hidden items-center gap-3 md:flex">
            <span className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#52525B]">
              Progreso del recorrido
            </span>
            <div className="h-1.5 w-32 overflow-hidden rounded-full bg-[#E4E4E7]">
              <motion.div
                style={{ scaleX: progressBarScale }}
                className="h-full origin-left rounded-full bg-[#FF2E5B]"
              />
            </div>
          </div>
        </div>

        {/* Carril horizontal exacto para cualquier pantalla */}
        <div className="relative z-10 flex items-center overflow-visible">
          <motion.div
            ref={trackRef}
            style={{ x: trackX }}
            className="flex items-center gap-4 px-5 will-change-transform sm:gap-8 sm:px-12 lg:px-20"
          >
            {/* Panel de apertura */}
            <div className="flex h-[60dvh] w-[78vw] shrink-0 flex-col justify-between rounded-[1.75rem] border border-[#E4E4E7] bg-[#18181B] p-6 text-[#FFFFFF] shadow-xl sm:h-[66dvh] sm:w-[44vw] sm:rounded-[2rem] sm:p-8 lg:h-[70dvh] lg:w-[28vw]">
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-[0.24em] text-[#FF2E5B] sm:text-[11px]">
                  Lookbook 2026
                </p>
                <h3 className="mt-3 font-extrabold text-3xl font-light leading-tight sm:mt-4 sm:text-5xl">
                  Cada pieza cuenta una historia de{" "}
                  <span className="italic text-[#FF2E5B]">calidez</span>.
                </h3>
              </div>

              <div>
                <p className="text-xs leading-relaxed text-[#D4D4D8]">
                  Sigue bajando para recorrer nuestra galería completa. Toca
                  cualquier colección para filtrar el catálogo al instante.
                </p>
                <div className="mt-5 flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.22em] text-[#FF2E5B] sm:mt-6 sm:text-[11px]">
                  <span>04 Colecciones curadas</span>
                </div>
              </div>
            </div>

            {PRODUCT_CATEGORIES.map((category, index) => (
              <RunwayCard
                key={category.value}
                index={index}
                value={category.value}
                label={category.label}
                description={category.description}
                imagePath={category.imagePath}
                progress={smoothProgress}
                onSelect={handleChoose}
              />
            ))}
          </motion.div>
        </div>

        {/* Progreso táctil móvil */}
        <div className="relative z-10 mx-auto flex w-full max-w-7xl items-center justify-between px-5 md:hidden">
          <span className="text-[10px] font-semibold uppercase tracking-[0.2em] text-[#52525B]">
            Galería horizontal
          </span>
          <div className="h-1.5 w-32 overflow-hidden rounded-full bg-[#E4E4E7]">
            <motion.div
              style={{ scaleX: progressBarScale }}
              className="h-full origin-left rounded-full bg-[#FF2E5B]"
            />
          </div>
        </div>
      </div>
    </section>
  );
}
