"use client";

import {
  AlertCircle,
  ArrowLeft,
  Delete,
  Heart,
  Lock,
  ShieldAlert,
  ShieldCheck,
} from "lucide-react";
import { usePathname, useRouter } from "next/navigation";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { Button } from "@/components/ui/button";
import type { Branch, StaffMember } from "@/domain/types/pos.types";
import {
  posSecurityService,
  type RolePermissionPreset,
} from "@/services/pos-security.service";

interface ApprovalRequest {
  readonly title: string;
  readonly description: string;
  readonly requiredPermission: keyof RolePermissionPreset;
  readonly requireReason?: boolean;
  readonly onApproved: (authorizedBy: string, reason: string) => Promise<void> | void;
}

interface StaffSessionContextValue {
  readonly activeStaff: StaffMember | null;
  readonly staffList: readonly StaffMember[];
  readonly branches: readonly Branch[];
  readonly isLocked: boolean;
  readonly ownerEmail: string;
  readonly activeStaffName: string;
  readonly activeBranch: Branch | null;
  readonly hasPermission: (permission: keyof RolePermissionPreset) => boolean;
  readonly lockSession: () => void;
  readonly requestAdminApproval: (request: ApprovalRequest) => void;
}

const StaffSessionContext = createContext<StaffSessionContextValue | null>(null);

const STORAGE_KEY = "ambar_active_staff_id";
const PIN_KEYS = ["1", "2", "3", "4", "5", "6", "7", "8", "9"] as const;

interface StaffSessionProviderProps {
  readonly initialStaff: readonly StaffMember[];
  readonly initialBranches: readonly Branch[];
  readonly ownerEmail: string;
  readonly children: ReactNode;
}

export function StaffSessionProvider({
  initialStaff,
  initialBranches,
  ownerEmail,
  children,
}: StaffSessionProviderProps) {
  const pathname = usePathname();
  const router = useRouter();

  const [activeStaff, setActiveStaff] = useState<StaffMember | null>(null);
  const [selectedProfileId, setSelectedProfileId] = useState<string | null>(
    null
  );
  const [isLocked, setIsLocked] = useState<boolean>(initialStaff.length > 0);
  const [pinInput, setPinInput] = useState("");
  const [pinError, setPinError] = useState<string | null>(null);

  // Estado del modal de autorización anti-robo
  const [approvalRequest, setApprovalRequest] =
    useState<ApprovalRequest | null>(null);
  const [approvalPin, setApprovalPin] = useState("");
  const [approvalReason, setApprovalReason] = useState("");
  const [approvalError, setApprovalError] = useState<string | null>(null);
  const [isApproving, setIsApproving] = useState(false);

  // Restaura sesión de PIN en sessionStorage si el empleado sigue activo
  useEffect(() => {
    if (initialStaff.length === 0) {
      setIsLocked(false);
      setActiveStaff(null);
      return;
    }

    const savedId = window.sessionStorage.getItem(STORAGE_KEY);
    if (savedId) {
      const found = initialStaff.find((s) => s.id === savedId && s.is_active);
      if (found) {
        setActiveStaff(found);
        setIsLocked(false);
        return;
      }
    }
    setIsLocked(true);
  }, [initialStaff]);

  // Protege rutas financieras si un empleado sin permiso intenta abrirlas por URL
  useEffect(() => {
    if (isLocked || !activeStaff) {
      return;
    }
    if (!posSecurityService.canAccessRoute(activeStaff, pathname)) {
      router.replace("/admin/pos");
    }
  }, [activeStaff, isLocked, pathname, router]);

  const activeBranch = useMemo(() => {
    if (activeStaff?.branch_id) {
      return (
        initialBranches.find((b) => b.id === activeStaff.branch_id) ??
        initialBranches[0] ??
        null
      );
    }
    return initialBranches[0] ?? null;
  }, [activeStaff, initialBranches]);

  const hasPermission = useCallback(
    (permission: keyof RolePermissionPreset): boolean => {
      if (initialStaff.length === 0) {
        return true;
      }
      if (!activeStaff) {
        return false;
      }
      if (activeStaff.role === "admin") {
        return true;
      }
      return Boolean(activeStaff[permission]);
    },
    [activeStaff, initialStaff.length]
  );

  const lockSession = useCallback(() => {
    if (initialStaff.length === 0) {
      return;
    }
    window.sessionStorage.removeItem(STORAGE_KEY);
    setActiveStaff(null);
    setPinInput("");
    setPinError(null);
    setIsLocked(true);
  }, [initialStaff.length]);

  const handlePinDigit = (digit: string) => {
    setPinError(null);
    setPinInput((prev) => (prev.length < 6 ? prev + digit : prev));
  };

  const handlePinBackspace = () => {
    setPinError(null);
    setPinInput((prev) => prev.slice(0, -1));
  };

  const handleUnlockSubmit = () => {
    const matched = posSecurityService.findStaffByPin(initialStaff, pinInput);
    if (!matched) {
      setPinError("PIN incorrecto o usuario inactivo.");
      setPinInput("");
      return;
    }

    window.sessionStorage.setItem(STORAGE_KEY, matched.id);
    setActiveStaff(matched);
    setIsLocked(false);
    setPinInput("");
    setPinError(null);

    if (!posSecurityService.canAccessRoute(matched, pathname)) {
      router.replace("/admin/pos");
    }
  };

  const requestAdminApproval = useCallback(
    (request: ApprovalRequest) => {
      // Si el usuario actual ya tiene el permiso y no requiere motivo obligatorio, se puede aprobar directo o pedir motivo
      if (
        !request.requireReason &&
        hasPermission(request.requiredPermission)
      ) {
        void request.onApproved(
          activeStaff?.full_name ?? "Administrador",
          "Autorizado directamente por perfil con permiso"
        );
        return;
      }

      setApprovalPin("");
      setApprovalReason("");
      setApprovalError(null);
      setApprovalRequest(request);
    },
    [activeStaff?.full_name, hasPermission]
  );

  const handleApprovalConfirm = async () => {
    if (!approvalRequest) return;
    setApprovalError(null);

    if (approvalRequest.requireReason && approvalReason.trim().length < 4) {
      setApprovalError("Escribe un motivo claro (mínimo 4 caracteres).");
      return;
    }

    let authorizerName = activeStaff?.full_name ?? "Administrador";

    // Si hay equipo con PIN configurado y el usuario actual NO tiene el permiso, exigimos PIN de Admin/Gerente autorizado
    if (
      initialStaff.length > 0 &&
      !hasPermission(approvalRequest.requiredPermission)
    ) {
      const authorizer = posSecurityService.findAuthorizerByPin(
        initialStaff,
        approvalPin,
        approvalRequest.requiredPermission
      );

      if (!authorizer) {
        setApprovalError(
          "PIN sin autorización. Solicita el PIN del Administrador."
        );
        return;
      }
      authorizerName = `${authorizer.full_name} (${authorizer.role.toUpperCase()})`;
    }

    setIsApproving(true);
    try {
      await approvalRequest.onApproved(
        authorizerName,
        approvalReason.trim() || "Autorizado por administrador"
      );
      setApprovalRequest(null);
    } catch (error) {
      setApprovalError(
        error instanceof Error
          ? error.message
          : "No se pudo completar la acción autorizada."
      );
    } finally {
      setIsApproving(false);
    }
  };

  useEffect(() => {
    if (approvalRequest) {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  }, [approvalRequest]);

  const value = useMemo<StaffSessionContextValue>(
    () => ({
      activeStaff,
      staffList: initialStaff,
      branches: initialBranches,
      isLocked,
      ownerEmail,
      activeStaffName: activeStaff?.full_name ?? "Administrador",
      activeBranch,
      hasPermission,
      lockSession,
      requestAdminApproval,
    }),
    [
      activeStaff,
      initialStaff,
      initialBranches,
      isLocked,
      ownerEmail,
      activeBranch,
      hasPermission,
      lockSession,
      requestAdminApproval,
    ]
  );

  const needsExternalAdminPin =
    approvalRequest !== null &&
    initialStaff.length > 0 &&
    !hasPermission(approvalRequest.requiredPermission);

  return (
    <StaffSessionContext.Provider value={value}>
      {/* Pantalla de bloqueo por PIN (táctil móvil) */}
      {isLocked && initialStaff.length > 0 ? (
        <div className="flex min-h-[100dvh] flex-col items-center justify-center bg-[#18181B] px-4 pb-[calc(2rem+env(safe-area-inset-bottom))] pt-[calc(2rem+env(safe-area-inset-top))] text-white">
          <div className="w-full max-w-sm rounded-3xl border border-zinc-800 bg-zinc-900/90 p-6 shadow-2xl sm:p-8">
            <div className="flex flex-col items-center text-center">
              <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#E11D62] text-white shadow-lg shadow-[#E11D62]/30">
                <Heart className="h-5 w-5 fill-white" />
              </span>
              <h1 className="mt-4 text-2xl font-extrabold tracking-tight">
                Boutique <span className="text-[#FF2E5B]">Ámbar</span>
              </h1>
              <p className="mt-1 text-xs font-medium text-zinc-400">
                Selecciona tu perfil e ingresa tu PIN
              </p>
            </div>

            {/* Bolitas circulares con fotos de perfil del equipo */}
            <div className="no-scrollbar mt-5 flex items-center justify-center gap-3 overflow-x-auto py-1">
              {initialStaff
                .filter((s) => s.is_active)
                .map((member) => {
                  const isPicked = selectedProfileId === member.id;
                  return (
                    <button
                      key={member.id}
                      type="button"
                      onClick={() => {
                        setSelectedProfileId(member.id);
                        setPinError(null);
                      }}
                      className="flex shrink-0 flex-col items-center gap-1.5 focus:outline-none"
                    >
                      <div
                        className={`h-12 w-12 overflow-hidden rounded-full border-2 transition-all ${
                          isPicked
                            ? "scale-110 border-[#FF2E5B] ring-2 ring-[#FF2E5B]/40"
                            : "border-zinc-700 opacity-80 hover:opacity-100"
                        }`}
                      >
                        {member.avatar_url ? (
                          <img
                            src={member.avatar_url}
                            alt={member.full_name}
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <div className="flex h-full w-full items-center justify-center bg-zinc-800 text-xs font-extrabold text-[#FF6B8B]">
                            {member.full_name.slice(0, 2).toUpperCase()}
                          </div>
                        )}
                      </div>
                      <span
                        className={`max-w-16 truncate text-[10px] font-bold ${
                          isPicked ? "text-[#FF6B8B]" : "text-zinc-400"
                        }`}
                      >
                        {member.full_name.split(" ")[0]}
                      </span>
                    </button>
                  );
                })}
            </div>

            {/* Indicadores de dígitos */}
            <div className="mt-6 flex items-center justify-center gap-3">
              {[0, 1, 2, 3, 4, 5].map((slot) => (
                <span
                  key={slot}
                  className={`h-3.5 w-3.5 rounded-full transition-all ${
                    slot < pinInput.length
                      ? "scale-110 bg-[#FF2E5B]"
                      : "bg-zinc-700"
                  }`}
                />
              ))}
            </div>

            {pinError && (
              <div className="mt-4 flex items-center justify-center gap-1.5 rounded-xl bg-red-500/15 px-3 py-2 text-xs font-semibold text-red-300">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{pinError}</span>
              </div>
            )}

            {/* Teclado numérico grande táctil para celular */}
            <div className="mt-6 grid grid-cols-3 gap-3">
              {PIN_KEYS.map((digit) => (
                <button
                  key={digit}
                  type="button"
                  onClick={() => handlePinDigit(digit)}
                  className="flex h-14 items-center justify-center rounded-2xl bg-zinc-800 text-xl font-bold text-white transition-all hover:bg-zinc-700 active:scale-95 active:bg-[#E11D62]"
                >
                  {digit}
                </button>
              ))}

              <button
                type="button"
                onClick={handlePinBackspace}
                aria-label="Borrar dígito"
                className="flex h-14 items-center justify-center rounded-2xl bg-zinc-800/70 text-zinc-300 hover:bg-zinc-700 active:scale-95"
              >
                <Delete className="h-5 w-5" />
              </button>

              <button
                type="button"
                onClick={() => handlePinDigit("0")}
                className="flex h-14 items-center justify-center rounded-2xl bg-zinc-800 text-xl font-bold text-white transition-all hover:bg-zinc-700 active:scale-95 active:bg-[#E11D62]"
              >
                0
              </button>

              <button
                type="button"
                onClick={handleUnlockSubmit}
                disabled={pinInput.length < 4}
                className="flex h-14 items-center justify-center rounded-2xl bg-[#E11D62] text-xs font-extrabold uppercase tracking-wider text-white transition-all hover:bg-[#FF2E5B] active:scale-95 disabled:opacity-40"
              >
                Entrar
              </button>
            </div>

            <div className="mt-6 flex items-center justify-center gap-2 text-[11px] text-zinc-500">
              <Lock className="h-3.5 w-3.5" />
              <span>Acceso protegido por rol y permisos</span>
            </div>
          </div>
        </div>
      ) : (
        <>
          <div className={approvalRequest ? "hidden" : undefined}>
            {children}
          </div>

          {/* Vista de Seguridad Anti-Robo a pantalla completa (sin modal) */}
          {approvalRequest && (
            <div className="flex min-h-[100dvh] flex-col bg-[#F8F9FA]">
              <div
                aria-hidden="true"
                className="sticky top-0 z-40 h-[env(safe-area-inset-top)] w-full shrink-0 bg-[#18181B]"
              />
              <div className="flex-1 px-4 pb-[calc(1.5rem+env(safe-area-inset-bottom))] pt-5 sm:flex sm:items-center sm:justify-center sm:p-8">
              <div className="mx-auto w-full max-w-md space-y-5">
                <button
                  type="button"
                  onClick={() => setApprovalRequest(null)}
                  className="inline-flex items-center gap-2 rounded-full border border-[#E4E4E7] bg-white px-4 py-2 text-xs font-bold text-[#18181B] shadow-2xs transition-colors hover:border-[#E11D62] hover:text-[#E11D62] active:scale-95"
                >
                  <ArrowLeft className="h-4 w-4" />
                  <span>Volver</span>
                </button>

                <div className="rounded-2xl border border-[#E4E4E7] bg-white p-5 shadow-xs sm:p-6">
                  <div className="flex items-start gap-3">
                    <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#FFF0F4] text-[#E11D62]">
                      {needsExternalAdminPin ? (
                        <ShieldAlert className="h-5 w-5" />
                      ) : (
                        <ShieldCheck className="h-5 w-5" />
                      )}
                    </span>
                    <div>
                      <p className="text-fluid-eyebrow font-extrabold uppercase text-[#E11D62]">
                        Autorización Segura
                      </p>
                      <h2 className="mt-0.5 text-lg font-extrabold text-[#18181B]">
                        {approvalRequest.title}
                      </h2>
                      <p className="mt-1 text-xs text-[#52525B]">
                        {approvalRequest.description}
                      </p>
                    </div>
                  </div>

                  {approvalError && (
                    <div className="mt-4 flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-xs font-semibold text-red-700">
                      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                      <span>{approvalError}</span>
                    </div>
                  )}

                  <div className="mt-5 space-y-4">
                    {approvalRequest.requireReason && (
                      <div>
                        <label className="mb-1 block text-xs font-bold uppercase tracking-wider text-[#52525B]">
                          Motivo obligatorio *
                        </label>
                        <input
                          type="text"
                          value={approvalReason}
                          onChange={(event) =>
                            setApprovalReason(event.target.value)
                          }
                          placeholder="Ej. Cliente cambió de talla / error de cobro"
                          className="w-full rounded-xl border border-[#E4E4E7] bg-[#F8F9FA] px-3.5 py-3 text-base text-[#18181B] focus:border-[#E11D62] focus:bg-white focus:outline-none sm:py-2.5 sm:text-sm"
                        />
                      </div>
                    )}

                    {needsExternalAdminPin && (
                      <div>
                        <label className="mb-1 block text-xs font-bold uppercase tracking-wider text-[#E11D62]">
                          PIN de Administrador requerido *
                        </label>
                        <input
                          type="password"
                          inputMode="numeric"
                          maxLength={6}
                          value={approvalPin}
                          onChange={(event) =>
                            setApprovalPin(
                              event.target.value.replace(/\D/g, "")
                            )
                          }
                          placeholder="••••"
                          className="w-full rounded-xl border border-[#FECDD8] bg-[#FFF0F4]/60 px-3.5 py-3 text-center text-xl font-extrabold tracking-[0.4em] text-[#18181B] focus:border-[#E11D62] focus:bg-white focus:outline-none"
                        />
                        <p className="mt-1.5 text-xs text-[#52525B]">
                          Esta acción quedará registrada en la bitácora de
                          auditoría.
                        </p>
                      </div>
                    )}

                    <div className="flex flex-col-reverse gap-2.5 border-t border-[#E4E4E7] pt-4 sm:flex-row">
                      <Button
                        type="button"
                        variant="outline"
                        size="lg"
                        className="w-full sm:flex-1"
                        onClick={() => setApprovalRequest(null)}
                      >
                        Cancelar
                      </Button>
                      <Button
                        type="button"
                        variant="primary"
                        size="lg"
                        className="w-full sm:flex-1"
                        isLoading={isApproving}
                        onClick={handleApprovalConfirm}
                      >
                        Autorizar y confirmar
                      </Button>
                    </div>
                  </div>
                </div>
              </div>
              </div>
            </div>
          )}
        </>
      )}
    </StaffSessionContext.Provider>
  );
}

export function useStaffSession(): StaffSessionContextValue {
  const ctx = useContext(StaffSessionContext);
  if (!ctx) {
    throw new Error(
      "useStaffSession debe utilizarse dentro de StaffSessionProvider."
    );
  }
  return ctx;
}
