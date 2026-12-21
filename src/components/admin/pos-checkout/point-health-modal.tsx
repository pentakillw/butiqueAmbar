"use client";

import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Loader2,
  RefreshCw,
  X,
  XCircle,
} from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import type { PointHealthCheckResult } from "@/lib/payments/point-adapter";

interface PointHealthModalProps {
  readonly onClose: () => void;
}

export function PointHealthModal({ onClose }: PointHealthModalProps) {
  const [health, setHealth] = useState<
    (PointHealthCheckResult & { checkedBy?: string }) | null
  >(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const runHealthCheck = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/pos/point/health", { cache: "no-store" });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "No se pudo consultar el diagnóstico.");
      }
      setHealth(data);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Error al verificar Point Smart 2."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    runHealthCheck();
  }, [runHealthCheck]);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-[max(1rem,env(safe-area-inset-top))] backdrop-blur-xs">
      <div className="flex max-h-[calc(100dvh-env(safe-area-inset-top)-env(safe-area-inset-bottom)-2rem)] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-2xl">
        <div className="flex items-center justify-between bg-[#18181B] px-5 py-4 text-white">
          <div className="flex items-center gap-2.5">
            <Activity className="h-5 w-5 text-[#FF2E5B]" />
            <div>
              <h3 className="text-base font-extrabold">
                Diagnóstico Mercado Pago Point Smart 2
              </h3>
              <p className="text-xs text-zinc-400">
                Verificación de variables de entorno y conectividad (sin exponer secretos)
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={runHealthCheck}
              className="rounded-lg border border-zinc-700 bg-zinc-900 p-2 text-zinc-300 hover:text-white"
              aria-label="Re-ejecutar diagnóstico"
            >
              <RefreshCw className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-white"
              aria-label="Cerrar diagnóstico"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto p-5">
          {loading ? (
            <div className="flex items-center justify-center py-12 text-zinc-500">
              <Loader2 className="mr-2 h-5 w-5 animate-spin text-[#E11D62]" />
              Probando configuración y conectividad con Mercado Pago...
            </div>
          ) : error ? (
            <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
              {error}
            </div>
          ) : health ? (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-zinc-200 bg-zinc-50 p-4">
                <div className="flex items-center gap-2.5">
                  {health.ok ? (
                    <CheckCircle2 className="h-6 w-6 text-emerald-600" />
                  ) : (
                    <XCircle className="h-6 w-6 text-red-600" />
                  )}
                  <div>
                    <p className="text-sm font-extrabold text-zinc-900">
                      Estado General:{" "}
                      {health.ok ? "OPERATIVO" : "REQUIERE CONFIGURACIÓN"}
                    </p>
                    <p className="text-xs text-zinc-500">
                      Modo: <strong>{health.mode}</strong> • Latencia:{" "}
                      {health.latencyMs}ms • Dispositivos detectados:{" "}
                      {health.connectivity.devicesCount}
                    </p>
                  </div>
                </div>
                <span className="rounded-full bg-zinc-900 px-3 py-1 text-xs font-bold text-white">
                  {health.mode}
                </span>
              </div>

              {health.warnings.length > 0 && (
                <div className="space-y-1.5 rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-900">
                  {health.warnings.map((w, idx) => (
                    <div key={idx} className="flex items-start gap-2">
                      <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600" />
                      <span>{w}</span>
                    </div>
                  ))}
                </div>
              )}

              {health.connectivity.errorMessage && (
                <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-800">
                  <strong>Error de conectividad:</strong>{" "}
                  {health.connectivity.errorMessage}
                </div>
              )}

              <div>
                <h4 className="mb-2 text-xs font-bold uppercase tracking-wider text-zinc-500">
                  Variables de entorno en servidor
                </h4>
                <div className="divide-y divide-zinc-200 rounded-xl border border-zinc-200">
                  {health.envChecks.map((check) => (
                    <div
                      key={check.key}
                      className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-xs"
                    >
                      <div className="min-w-0">
                        <p className="font-mono font-bold text-zinc-900">
                          {check.key}
                        </p>
                        <p className="text-[11px] text-zinc-500">{check.hint}</p>
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        {check.maskedPreview && (
                          <span className="rounded bg-zinc-100 px-2 py-0.5 font-mono text-[10px] text-zinc-600">
                            {check.maskedPreview}
                          </span>
                        )}
                        {check.present && check.validFormat ? (
                          <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 font-bold text-emerald-800">
                            OK
                          </span>
                        ) : check.requiredInCurrentMode ? (
                          <span className="rounded-full bg-red-100 px-2.5 py-0.5 font-bold text-red-800">
                            Falta / Inválida
                          </span>
                        ) : (
                          <span className="rounded-full bg-zinc-100 px-2.5 py-0.5 font-semibold text-zinc-600">
                            Opcional ({health.mode})
                          </span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </>
          ) : null}
        </div>
      </div>
    </div>
  );
}
