"use client";

import {
  Camera,
  Check,
  Loader2,
  RotateCcw,
  Sparkles,
  Upload,
  Wand2,
} from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";

export type StudioBackdrop =
  | "white"
  | "pearl"
  | "rose_boutique"
  | "transparent";

interface ProductPhotoStudioProps {
  readonly currentImageUrl?: string | null;
  readonly onProcessedFile: (file: File) => void;
}

const BACKDROP_OPTIONS: readonly {
  readonly id: StudioBackdrop;
  readonly label: string;
  readonly swatchClass: string;
}[] = [
  {
    id: "white",
    label: "Blanco Estudio",
    swatchClass: "bg-white border border-zinc-300",
  },
  {
    id: "pearl",
    label: "Gris Perla",
    swatchClass: "bg-[#F4F4F6] border border-zinc-300",
  },
  {
    id: "rose_boutique",
    label: "Rosa Boutique",
    swatchClass:
      "bg-gradient-to-br from-[#FFF0F4] to-white border border-[#FECDD8]",
  },
  {
    id: "transparent",
    label: "Sin Fondo (PNG)",
    swatchClass:
      "bg-[linear-gradient(45deg,#e4e4e7_25%,transparent_25%,transparent_75%,#e4e4e7_75%),linear-gradient(45deg,#e4e4e7_25%,#ffffff_25%,#ffffff_75%,#e4e4e7_75%)] bg-[length:10px_10px] bg-[position:0_0,5px_5px] border border-zinc-300",
  },
];

const CANVAS_WIDTH = 1080;
const CANVAS_HEIGHT = 1350;

/**
 * Estudio Fotográfico Profesional de Productos:
 * - Permite tomar foto directo desde la cámara del celular o subir de galería
 * - Elimina el fondo automáticamente con IA en el navegador (@imgly/background-removal)
 * - Encuadra el producto en proporción boutique 4:5 (1080x1350) con sombra suave y fondo coordinado
 */
export function ProductPhotoStudio({
  currentImageUrl,
  onProcessedFile,
}: ProductPhotoStudioProps) {
  const [sourceFile, setSourceFile] = useState<File | null>(null);
  const [sourcePreviewUrl, setSourcePreviewUrl] = useState<string | null>(
    currentImageUrl ?? null
  );
  const [cutoutUrl, setCutoutUrl] = useState<string | null>(null);
  const [composedPreviewUrl, setComposedPreviewUrl] = useState<string | null>(
    null
  );
  const [backdrop, setBackdrop] = useState<StudioBackdrop>("white");
  const [scalePercent, setScalePercent] = useState(86);
  const [isRemovingBg, setIsRemovingBg] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const renderStudioComposition = useCallback(
    async (
      imageUrl: string,
      selectedBackdrop: StudioBackdrop,
      scale: number,
      hasCutout: boolean
    ) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      canvas.width = CANVAS_WIDTH;
      canvas.height = CANVAS_HEIGHT;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;

      ctx.clearRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);

      // 1. Fondo profesional
      if (selectedBackdrop === "white") {
        ctx.fillStyle = "#FFFFFF";
        ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
      } else if (selectedBackdrop === "pearl") {
        const grad = ctx.createLinearGradient(0, 0, 0, CANVAS_HEIGHT);
        grad.addColorStop(0, "#FAFAFB");
        grad.addColorStop(1, "#EFEFF2");
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
      } else if (selectedBackdrop === "rose_boutique") {
        const grad = ctx.createRadialGradient(
          CANVAS_WIDTH / 2,
          CANVAS_HEIGHT * 0.42,
          100,
          CANVAS_WIDTH / 2,
          CANVAS_HEIGHT / 2,
          900
        );
        grad.addColorStop(0, "#FFFFFF");
        grad.addColorStop(1, "#FFE9F0");
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
      }

      // 2. Cargar imagen y encuadrar con sombra de estudio sutil
      const img = new Image();
      img.crossOrigin = "anonymous";
      await new Promise<void>((resolve, reject) => {
        img.onload = () => resolve();
        img.onerror = () => reject(new Error("No se pudo leer la imagen."));
        img.src = imageUrl;
      });

      const maxBoxW = CANVAS_WIDTH * (scale / 100);
      const maxBoxH = CANVAS_HEIGHT * (scale / 100);
      const ratio = Math.min(maxBoxW / img.width, maxBoxH / img.height);
      const drawW = img.width * ratio;
      const drawH = img.height * ratio;
      const drawX = (CANVAS_WIDTH - drawW) / 2;
      const drawY = (CANVAS_HEIGHT - drawH) / 2;

      if (hasCutout && selectedBackdrop !== "transparent") {
        ctx.save();
        ctx.shadowColor = "rgba(24, 24, 27, 0.14)";
        ctx.shadowBlur = 42;
        ctx.shadowOffsetX = 0;
        ctx.shadowOffsetY = 24;
        ctx.drawImage(img, drawX, drawY, drawW, drawH);
        ctx.restore();
      } else {
        ctx.drawImage(img, drawX, drawY, drawW, drawH);
      }

      const mimeType =
        selectedBackdrop === "transparent" ? "image/png" : "image/webp";
      const extension = selectedBackdrop === "transparent" ? "png" : "webp";

      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob(resolve, mimeType, 0.92)
      );

      if (!blob) return;

      const processed = new File([blob], `producto-estudio.${extension}`, {
        type: mimeType,
      });

      const previewUrl = URL.createObjectURL(blob);
      setComposedPreviewUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return previewUrl;
      });
      onProcessedFile(processed);
    },
    [onProcessedFile]
  );

  // Re-renderiza automáticamente al cambiar fondo o escala
  useEffect(() => {
    const activeImage = cutoutUrl ?? (sourceFile ? sourcePreviewUrl : null);
    if (!activeImage) return;
    void renderStudioComposition(
      activeImage,
      backdrop,
      scalePercent,
      Boolean(cutoutUrl)
    );
  }, [
    cutoutUrl,
    sourceFile,
    sourcePreviewUrl,
    backdrop,
    scalePercent,
    renderStudioComposition,
  ]);

  const handleSelectFile = (file: File | null) => {
    if (!file) return;
    setErrorMessage(null);
    setStatusMessage(null);
    setSourceFile(file);
    setCutoutUrl(null);
    const url = URL.createObjectURL(file);
    setSourcePreviewUrl(url);
  };

  const handleRemoveBackground = async () => {
    if (!sourceFile) return;
    setIsRemovingBg(true);
    setErrorMessage(null);
    setStatusMessage("Analizando producto con IA y limpiando fondo...");

    try {
      const { removeBackground } = await import("@imgly/background-removal");
      const resultBlob = await removeBackground(sourceFile, {
        progress: (key: string, current: number, total: number) => {
          if (total > 0) {
            const pct = Math.min(99, Math.round((current / total) * 100));
            setStatusMessage(
              key.includes("fetch")
                ? `Cargando motor IA (${pct}%)...`
                : `Quitando fondo (${pct}%)...`
            );
          }
        },
      });

      const url = URL.createObjectURL(resultBlob);
      setCutoutUrl(url);
      setStatusMessage("Fondo eliminado con éxito. Elige tu fondo de estudio.");
    } catch (error) {
      setErrorMessage(
        error instanceof Error
          ? `No se pudo quitar el fondo automáticamente: ${error.message}`
          : "No se pudo quitar el fondo automáticamente. La foto seguirá encuadrada en formato boutique."
      );
      setStatusMessage(null);
    } finally {
      setIsRemovingBg(false);
    }
  };

  const handleReset = () => {
    setSourceFile(null);
    setCutoutUrl(null);
    setComposedPreviewUrl(null);
    setSourcePreviewUrl(currentImageUrl ?? null);
    setStatusMessage(null);
    setErrorMessage(null);
  };

  const displayPreview = composedPreviewUrl ?? sourcePreviewUrl;

  return (
    <div className="space-y-4 rounded-2xl border border-[#E4E4E7] bg-[#F8F9FA] p-4">
      <canvas ref={canvasRef} className="hidden" />

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Sparkles className="h-4 w-4 text-[#E11D62]" />
          <p className="text-xs font-extrabold uppercase tracking-wider text-[#18181B]">
            Estudio Fotográfico de Producto (IA)
          </p>
        </div>

        {sourceFile && (
          <button
            type="button"
            onClick={handleReset}
            className="inline-flex items-center gap-1 text-[11px] font-bold text-[#52525B] hover:text-[#E11D62]"
          >
            <RotateCcw className="h-3 w-3" />
            <span>Reiniciar</span>
          </button>
        )}
      </div>

      {/* Botones de captura directa desde cámara móvil o galería */}
      <div className="grid grid-cols-2 gap-2.5">
        <label className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-[#E11D62]/40 bg-[#FFF0F4] px-3 py-2.5 text-xs font-bold text-[#E11D62] transition-colors hover:bg-[#E11D62] hover:text-white">
          <Camera className="h-4 w-4" />
          <span>Tomar foto</span>
          <input
            type="file"
            accept="image/*"
            capture="environment"
            onChange={(e) => handleSelectFile(e.target.files?.[0] ?? null)}
            className="hidden"
          />
        </label>

        <label className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-[#E4E4E7] bg-white px-3 py-2.5 text-xs font-bold text-[#18181B] transition-colors hover:border-[#E11D62] hover:text-[#E11D62]">
          <Upload className="h-4 w-4" />
          <span>Subir galería</span>
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp,image/avif"
            onChange={(e) => handleSelectFile(e.target.files?.[0] ?? null)}
            className="hidden"
          />
        </label>
      </div>

      {/* Vista previa + Controles de IA y Fondo */}
      {displayPreview && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-12">
          <div className="sm:col-span-5">
            <div className="relative aspect-[4/5] w-full overflow-hidden rounded-xl border border-[#E4E4E7] bg-white shadow-xs">
              <img
                src={displayPreview}
                alt="Vista previa de estudio"
                className="h-full w-full object-contain"
              />
              {isRemovingBg && (
                <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#18181B]/70 p-4 text-center text-white backdrop-blur-xs">
                  <Loader2 className="h-7 w-7 animate-spin text-[#FF2E5B]" />
                  <p className="mt-2 text-xs font-bold">
                    {statusMessage ?? "Procesando imagen..."}
                  </p>
                </div>
              )}
            </div>
          </div>

          <div className="flex flex-col justify-between space-y-3 sm:col-span-7">
            {sourceFile && (
              <Button
                type="button"
                variant={cutoutUrl ? "secondary" : "primary"}
                size="sm"
                isLoading={isRemovingBg}
                onClick={handleRemoveBackground}
                className="w-full"
              >
                {cutoutUrl ? (
                  <>
                    <Check className="h-4 w-4" />
                    <span>Fondo eliminado con IA</span>
                  </>
                ) : (
                  <>
                    <Wand2 className="h-4 w-4" />
                    <span>Quitar fondo automáticamente (IA)</span>
                  </>
                )}
              </Button>
            )}

            {statusMessage && !isRemovingBg && (
              <p className="text-[11px] font-semibold text-emerald-700">
                {statusMessage}
              </p>
            )}

            {errorMessage && (
              <p className="text-[11px] font-semibold text-red-600">
                {errorMessage}
              </p>
            )}

            {sourceFile && (
              <>
                <div>
                  <p className="mb-1.5 text-[11px] font-bold uppercase tracking-wider text-[#52525B]">
                    Fondo profesional de boutique
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    {BACKDROP_OPTIONS.map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setBackdrop(opt.id)}
                        className={`flex items-center gap-2 rounded-lg border px-2.5 py-2 text-left text-[11px] font-bold transition-all ${
                          backdrop === opt.id
                            ? "border-[#E11D62] bg-white text-[#E11D62] ring-1 ring-[#E11D62]"
                            : "border-[#E4E4E7] bg-white text-[#52525B]"
                        }`}
                      >
                        <span
                          className={`h-4 w-4 shrink-0 rounded-full ${opt.swatchClass}`}
                        />
                        <span className="truncate">{opt.label}</span>
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between text-[11px] font-bold text-[#52525B]">
                    <span>Tamaño y encuadre</span>
                    <span>{scalePercent}%</span>
                  </div>
                  <input
                    type="range"
                    min="65"
                    max="108"
                    value={scalePercent}
                    onChange={(e) => setScalePercent(Number(e.target.value))}
                    className="mt-1 w-full accent-[#E11D62]"
                  />
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
