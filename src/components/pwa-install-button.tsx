"use client";

import { Download, MoreVertical, Share, Smartphone, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";

interface PwaInstallButtonProps {
  readonly variant?: "dark" | "light";
  readonly compact?: boolean;
  readonly className?: string;
}

export function PwaInstallButton({
  variant = "dark",
  compact = false,
  className = "",
}: PwaInstallButtonProps) {
  const [mounted, setMounted] = useState(false);
  const [isStandalone, setIsStandalone] = useState(false);
  const [canNativePrompt, setCanNativePrompt] = useState(false);
  const [isIos, setIsIos] = useState(false);
  const [showGuide, setShowGuide] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setMounted(true);
    if (typeof window === "undefined") return;

    const standalone =
      window.matchMedia("(display-mode: standalone)").matches ||
      Boolean(
        (window.navigator as Navigator & { standalone?: boolean }).standalone
      );
    setIsStandalone(standalone);

    const ua = window.navigator.userAgent;
    setIsIos(/iPhone|iPad|iPod/i.test(ua));

    if (window.__ambarDeferredInstallPrompt) {
      setCanNativePrompt(true);
    }

    const onReady = () => setCanNativePrompt(true);
    const onInstalled = () => {
      setCanNativePrompt(false);
      setIsStandalone(true);
      setShowGuide(false);
    };

    window.addEventListener("ambar:pwa-install-ready", onReady);
    window.addEventListener("ambar:pwa-installed", onInstalled);

    return () => {
      window.removeEventListener("ambar:pwa-install-ready", onReady);
      window.removeEventListener("ambar:pwa-installed", onInstalled);
    };
  }, []);

  useEffect(() => {
    if (!showGuide) return;

    const handleClickOutside = (event: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setShowGuide(false);
      }
    };

    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [showGuide]);

  // No mostrar si ya está instalada como PWA o antes de hidratar
  if (!mounted || isStandalone) {
    return null;
  }

  const handleClick = async () => {
    const promptEvent = window.__ambarDeferredInstallPrompt;
    if (promptEvent) {
      setShowGuide(false);
      await promptEvent.prompt();
      const choice = await promptEvent.userChoice;
      if (choice.outcome === "accepted") {
        window.__ambarDeferredInstallPrompt = null;
        setCanNativePrompt(false);
      }
      return;
    }

    setShowGuide((prev) => !prev);
  };

  const buttonStyles =
    variant === "dark"
      ? "border-zinc-700/80 bg-zinc-900/75 text-zinc-200 hover:border-[#FF2E5B]/80 hover:text-white"
      : "border-[#E4E4E7] bg-white text-[#18181B] hover:border-[#E11D62] hover:text-[#E11D62]";

  return (
    <div ref={containerRef} className={`relative ${className}`}>
      <button
        type="button"
        onClick={handleClick}
        aria-label="Instalar aplicación"
        title={
          canNativePrompt
            ? "Instalar Boutique Ámbar como app"
            : "Cómo instalar Boutique Ámbar como app"
        }
        className={`inline-flex items-center gap-1.5 rounded-full border transition-all active:scale-95 ${
          compact ? "px-2.5 py-1.5 text-[11px]" : "px-3 py-1.5 text-xs"
        } font-semibold ${buttonStyles}`}
      >
        <Download className="h-3.5 w-3.5 shrink-0 text-[#FF2E5B]" />
        {compact ? (
          <>
            <span className="sm:hidden">App</span>
            <span className="hidden sm:inline">Instalar app</span>
          </>
        ) : (
          <span>Instalar app</span>
        )}
      </button>

      {showGuide && (
        <div
          role="region"
          aria-label="Instrucciones para instalar aplicación"
          className="absolute right-0 top-full z-50 mt-2 w-72 rounded-2xl border border-[#E4E4E7] bg-white p-4 text-left text-[#18181B] shadow-xl"
        >
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#FFF0F4] text-[#E11D62]">
                <Smartphone className="h-3.5 w-3.5" />
              </span>
              <div>
                <p className="text-xs font-extrabold text-[#18181B]">
                  Instalar Boutique Ámbar
                </p>
                <p className="text-[11px] text-[#71717A]">
                  Úsala como app en tu pantalla de inicio
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setShowGuide(false)}
              aria-label="Cerrar instrucciones"
              className="rounded-lg p-1 text-zinc-400 hover:bg-zinc-100 hover:text-[#18181B]"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>

          {isIos ? (
            <ol className="mt-3 space-y-2 text-xs text-[#52525B]">
              <li className="flex items-start gap-2">
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#FFF0F4] text-[11px] font-extrabold text-[#E11D62]">
                  1
                </span>
                <span>
                  Toca{" "}
                  <Share className="inline h-3.5 w-3.5 text-[#18181B]" />{" "}
                  <strong>Compartir</strong> en Safari.
                </span>
              </li>
              <li className="flex items-start gap-2">
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#FFF0F4] text-[11px] font-extrabold text-[#E11D62]">
                  2
                </span>
                <span>
                  Elige <strong>Agregar a inicio</strong> y confirma en{" "}
                  <strong>Agregar</strong>.
                </span>
              </li>
            </ol>
          ) : (
            <ol className="mt-3 space-y-2 text-xs text-[#52525B]">
              <li className="flex items-start gap-2">
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#FFF0F4] text-[11px] font-extrabold text-[#E11D62]">
                  1
                </span>
                <span>
                  Abre el menú{" "}
                  <MoreVertical className="inline h-3.5 w-3.5 text-[#18181B]" />{" "}
                  de tu navegador.
                </span>
              </li>
              <li className="flex items-start gap-2">
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#FFF0F4] text-[11px] font-extrabold text-[#E11D62]">
                  2
                </span>
                <span>
                  Selecciona <strong>Instalar aplicación</strong> o{" "}
                  <strong>Agregar a pantalla de inicio</strong>.
                </span>
              </li>
            </ol>
          )}
        </div>
      )}
    </div>
  );
}
