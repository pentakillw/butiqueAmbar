"use client";

import { AlertCircle, Camera, Loader2, ScanBarcode, X } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { Button } from "@/components/ui/button";

interface BarcodeScannerModalProps {
  readonly title?: string;
  readonly subtitle?: string;
  readonly onDetected: (code: string) => void;
  readonly onClose: () => void;
}

function playScanBeep() {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(1180, ctx.currentTime);
    gain.gain.setValueAtTime(0.12, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.12);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.13);
    setTimeout(() => {
      void ctx.close().catch(() => {});
    }, 220);
  } catch {
    // Silencioso si el navegador bloquea audio sin gesto
  }
}

export function BarcodeScannerModal({
  title = "Escanear código de barras",
  subtitle = "Apunta la cámara trasera al código de barras o QR de la etiqueta.",
  onDetected,
  onClose,
}: BarcodeScannerModalProps) {
  const reactId = useId().replace(/:/g, "");
  const containerId = `ambar-barcode-reader-${reactId}`;

  const [status, setStatus] = useState<"starting" | "scanning" | "error">(
    "starting"
  );
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const hasDetectedRef = useRef(false);
  const onDetectedRef = useRef(onDetected);
  onDetectedRef.current = onDetected;

  useEffect(() => {
    let active = true;
    let scannerInstance: {
      stop: () => Promise<void>;
      clear: () => void;
      isScanning: boolean;
    } | null = null;

    const startScanner = async () => {
      try {
        if (
          typeof window === "undefined" ||
          !navigator.mediaDevices ||
          !navigator.mediaDevices.getUserMedia
        ) {
          throw new Error(
            "Tu navegador no permite acceso a la cámara. Asegúrate de abrir la app en HTTPS."
          );
        }

        const { Html5Qrcode, Html5QrcodeSupportedFormats } = await import(
          "html5-qrcode"
        );

        if (!active) return;

        const scanner = new Html5Qrcode(containerId, {
          verbose: false,
          formatsToSupport: [
            Html5QrcodeSupportedFormats.EAN_13,
            Html5QrcodeSupportedFormats.EAN_8,
            Html5QrcodeSupportedFormats.UPC_A,
            Html5QrcodeSupportedFormats.UPC_E,
            Html5QrcodeSupportedFormats.CODE_128,
            Html5QrcodeSupportedFormats.CODE_39,
            Html5QrcodeSupportedFormats.CODE_93,
            Html5QrcodeSupportedFormats.ITF,
            Html5QrcodeSupportedFormats.CODABAR,
            Html5QrcodeSupportedFormats.QR_CODE,
          ],
        });

        scannerInstance = scanner;

        await scanner.start(
          { facingMode: "environment" },
          {
            fps: 12,
            qrbox: (viewfinderWidth: number, viewfinderHeight: number) => {
              const width = Math.min(
                280,
                Math.max(200, Math.floor(viewfinderWidth * 0.82))
              );
              const height = Math.min(
                150,
                Math.max(100, Math.floor(viewfinderHeight * 0.45))
              );
              return { width, height };
            },
            aspectRatio: 1.5,
          },
          (decodedText: string) => {
            if (hasDetectedRef.current || !active) return;
            const cleaned = decodedText.trim().toUpperCase();
            if (!cleaned) return;

            hasDetectedRef.current = true;
            playScanBeep();
            if (typeof navigator !== "undefined" && "vibrate" in navigator) {
              try {
                navigator.vibrate(70);
              } catch {
                // Ignorar si vibración no está disponible
              }
            }

            void scanner
              .stop()
              .catch(() => {})
              .finally(() => {
                try {
                  scanner.clear();
                } catch {
                  // Ignorar
                }
                if (active) {
                  onDetectedRef.current(cleaned);
                }
              });
          },
          () => {
            // Frame sin código detectado: ignorar silenciosamente
          }
        );

        if (active) {
          setStatus("scanning");
        }
      } catch (err) {
        if (!active) return;
        const rawMsg =
          err instanceof Error ? err.message : String(err ?? "");
        const friendly =
          rawMsg.toLowerCase().includes("permission") ||
          rawMsg.toLowerCase().includes("notallowed")
            ? "Permiso de cámara denegado. Habilita el acceso a la cámara en los ajustes de tu navegador y vuelve a intentar."
            : rawMsg.toLowerCase().includes("notfound") ||
                rawMsg.toLowerCase().includes("overconstrained")
              ? "No se encontró una cámara trasera disponible en este dispositivo."
              : rawMsg ||
                "No se pudo iniciar la cámara para escanear el código.";

        setErrorMessage(friendly);
        setStatus("error");
      }
    };

    void startScanner();

    return () => {
      active = false;
      if (scannerInstance) {
        const ref = scannerInstance;
        if (ref.isScanning) {
          void ref
            .stop()
            .catch(() => {})
            .finally(() => {
              try {
                ref.clear();
              } catch {
                // Ignorar
              }
            });
        } else {
          try {
            ref.clear();
          } catch {
            // Ignorar
          }
        }
      }
    };
  }, [containerId]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="barcode-scanner-title"
      className="fixed inset-0 z-50 flex items-end justify-center bg-[#18181B]/80 px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-[max(0.75rem,env(safe-area-inset-top))] backdrop-blur-xs sm:items-center sm:p-4"
    >
      <div className="w-full max-w-md overflow-hidden rounded-3xl border border-zinc-800 bg-[#18181B] text-white shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-zinc-800 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#E11D62] text-white">
              <ScanBarcode className="h-5 w-5" />
            </span>
            <div>
              <h2
                id="barcode-scanner-title"
                className="text-base font-extrabold text-white"
              >
                {title}
              </h2>
              <p className="text-xs text-zinc-400">{subtitle}</p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar escáner"
            className="rounded-xl border border-zinc-700 bg-zinc-900 p-2 text-zinc-300 hover:border-[#E11D62] hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Visor de cámara */}
        <div className="p-4">
          <div className="relative overflow-hidden rounded-2xl bg-black">
            <div
              id={containerId}
              className="min-h-[260px] w-full [&_video]:w-full [&_video]:rounded-2xl [&_video]:object-cover"
            />

            {status === "starting" && (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-2.5 bg-zinc-950/90 p-6 text-center">
                <Loader2 className="h-7 w-7 animate-spin text-[#FF2E5B]" />
                <p className="text-sm font-bold text-white">
                  Activando cámara trasera...
                </p>
                <p className="text-xs text-zinc-400">
                  Acepta el permiso de cámara si tu teléfono lo solicita.
                </p>
              </div>
            )}

            {status === "error" && (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-zinc-950/95 p-6 text-center">
                <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-red-500/15 text-red-400">
                  <AlertCircle className="h-6 w-6" />
                </span>
                <p className="text-sm font-bold text-white">
                  No se pudo abrir la cámara
                </p>
                <p className="text-xs leading-relaxed text-zinc-400">
                  {errorMessage}
                </p>
              </div>
            )}
          </div>

          <div className="mt-3.5 flex items-center justify-between gap-2 text-xs text-zinc-400">
            <span className="inline-flex items-center gap-1.5">
              <Camera className="h-3.5 w-3.5 text-[#FF6B8B]" />
              <span>Compatible con EAN, UPC, Code 128 y QR</span>
            </span>
          </div>

          <div className="mt-4">
            <Button
              type="button"
              variant="outline"
              size="lg"
              onClick={onClose}
              className="w-full border-zinc-700 bg-zinc-900 text-white hover:bg-zinc-800 hover:text-white"
            >
              Cancelar
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
