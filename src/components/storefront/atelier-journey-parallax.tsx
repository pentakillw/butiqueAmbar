"use client";

import {
  motion,
  useScroll,
  useSpring,
  useTransform,
  type MotionValue,
} from "framer-motion";
import { MapPin, MessageCircle, ShieldCheck, Sparkles } from "lucide-react";
import { useRef } from "react";
import { STORE_COVERAGE_NOTICE } from "@/domain/constants/store.constants";

interface StepCardData {
  readonly number: string;
  readonly tag: string;
  readonly title: string;
  readonly description: string;
  readonly image: string;
  readonly icon: "sparkles" | "message" | "map";
}

const ATELIER_STEPS: readonly StepCardData[] = [
  {
    number: "01",
    tag: "Curaduría Real",
    title: "Piezas seleccionadas con stock verificado al instante",
    description:
      "Cada vestido, joya, perfume y accesorio muestra existencias reales. Sin esperas inciertas ni compras a ciegas.",
    image: "/images/cat-ropa.webp",
    icon: "sparkles",
  },
  {
    number: "02",
    tag: "Reserva Directa",
    title: "Tu folio único y atención personal por WhatsApp",
    description:
      "Al confirmar tu carrito generamos tu folio AMB y apartamos tus piezas automáticamente para coordinar cada detalle contigo.",
    image: "/images/cat-accesorios.webp",
    icon: "message",
  },
  {
    number: "03",
    tag: "Entrega Boutique",
    title: "Punto de venta sin costo o entrega local dedicada",
    description: `${STORE_COVERAGE_NOTICE}. Paga en efectivo, transferencia o con terminal bancaria al recibir.`,
    image: "/images/promo-navidad.webp",
    icon: "map",
  },
] as const;

interface StackedChapterCardProps {
  readonly step: StepCardData;
  readonly index: number;
  readonly progress: MotionValue<number>;
}

function StackedChapterCard({
  step,
  index,
  progress,
}: StackedChapterCardProps) {
  const start = index * 0.28;
  const peak = start + 0.24;

  const y = useTransform(progress, [start, peak], [120, index * 14]);
  const scale = useTransform(
    progress,
    [start, peak, 1],
    [0.93, 1, 1 - (2 - index) * 0.03]
  );
  const opacity = useTransform(
    progress,
    [Math.max(0, start - 0.05), start + 0.14],
    index === 0 ? [1, 1] : [0, 1]
  );
  const imgScale = useTransform(progress, [start, 1], [1.16, 1.02]);

  const Icon =
    step.icon === "sparkles"
      ? Sparkles
      : step.icon === "message"
        ? MessageCircle
        : MapPin;

  return (
    <motion.div
      style={{ y, scale, opacity, zIndex: index + 1 }}
      className="absolute inset-x-0 top-0 mx-auto w-full max-w-5xl will-change-transform"
    >
      <div className="grid overflow-hidden rounded-[1.75rem] border border-[#E4E4E7] bg-white shadow-2xl sm:rounded-[2rem] md:grid-cols-12">
        <div className="relative h-44 overflow-hidden bg-[#F8F9FA] sm:h-56 md:col-span-6 md:h-[430px]">
          <motion.img
            style={{ scale: imgScale }}
            src={step.image}
            alt={step.title}
            className="h-full w-full object-cover will-change-transform"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#18181B]/65 via-transparent to-transparent" />
          <span className="absolute bottom-3 left-5 font-extrabold text-5xl font-light italic text-[#FFFFFF]/90 sm:bottom-5 sm:left-6 sm:text-7xl">
            {step.number}
          </span>
        </div>

        <div className="flex flex-col justify-between p-5 sm:p-8 md:col-span-6 md:p-10">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#FFFFFF] px-3 py-1 text-[10px] font-semibold uppercase tracking-[0.2em] text-[#FF2E5B] ring-1 ring-[#E4E4E7] sm:gap-2 sm:px-3.5 sm:py-1.5 sm:text-[11px]">
              <Icon className="h-3.5 w-3.5" />
              <span>{step.tag}</span>
            </span>

            <h3 className="mt-3.5 font-extrabold text-2xl font-medium leading-tight text-[#18181B] sm:mt-5 sm:text-4xl">
              {step.title}
            </h3>

            <p className="mt-2.5 text-xs leading-relaxed text-[#52525B] sm:mt-4 sm:text-sm">
              {step.description}
            </p>
          </div>

          <div className="mt-5 flex items-center justify-between border-t border-[#E4E4E7] pt-3.5 text-[11px] text-[#52525B] sm:mt-8 sm:pt-4 sm:text-xs">
            <span className="inline-flex items-center gap-1.5 font-medium text-[#18181B]">
              <ShieldCheck className="h-4 w-4 text-[#FF2E5B]" />
              <span>Experiencia Boutique Ámbar</span>
            </span>
            <span className="font-extrabold text-sm italic text-[#FF2E5B] sm:text-base">
              Paso {step.number} / 03
            </span>
          </div>
        </div>
      </div>
    </motion.div>
  );
}

export function AtelierJourneyParallax() {
  const sectionRef = useRef<HTMLElement | null>(null);
  const { scrollYProgress } = useScroll({
    target: sectionRef,
    offset: ["start start", "end end"],
  });

  const smoothProgress = useSpring(scrollYProgress, {
    stiffness: 90,
    damping: 26,
    mass: 0.4,
  });

  const lineHeight = useTransform(smoothProgress, [0, 1], ["10%", "100%"]);

  return (
    <section
      ref={sectionRef}
      className="relative h-[220vh] w-full bg-[#F8F9FA]/70 md:h-[260vh]"
    >
      <div className="sticky top-0 flex h-[100dvh] w-full flex-col justify-center overflow-hidden px-4 pb-6 pt-20 sm:px-6 sm:py-10 lg:px-8">
        <div className="mx-auto mb-5 flex w-full max-w-5xl items-end justify-between sm:mb-8">
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-[0.22em] text-[#FF2E5B] sm:text-xs sm:tracking-[0.24em]">
              Ritual de Compra
            </p>
            <h2 className="mt-1 font-extrabold text-2xl font-medium text-[#18181B] sm:mt-1.5 sm:text-5xl">
              Cómo funciona tu experiencia
            </h2>
          </div>

          <div className="flex items-center gap-2.5 sm:gap-3">
            <span className="hidden text-[11px] font-semibold uppercase tracking-[0.2em] text-[#52525B] sm:inline">
              Sigue bajando
            </span>
            <div className="h-9 w-1 overflow-hidden rounded-full bg-[#E4E4E7] sm:h-12">
              <motion.div
                style={{ height: lineHeight }}
                className="w-full rounded-full bg-[#FF2E5B]"
              />
            </div>
          </div>
        </div>

        <div className="relative mx-auto h-[450px] w-full max-w-5xl sm:h-[460px]">
          {ATELIER_STEPS.map((step, index) => (
            <StackedChapterCard
              key={step.number}
              step={step}
              index={index}
              progress={smoothProgress}
            />
          ))}
        </div>
      </div>
    </section>
  );
}
