"use client";

import {
  Building2,
  Camera,
  KeyRound,
  Pencil,
  Plus,
  ShieldAlert,
  Trash2,
  User,
  Users,
  X,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type {
  Branch,
  PosAuditLog,
  StaffMember,
  StaffRole,
} from "@/domain/types/pos.types";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { PosRepository } from "@/repositories/pos.repository";
import { posSecurityService } from "@/services/pos-security.service";

interface StaffBranchesManagerProps {
  readonly initialBranches: readonly Branch[];
  readonly initialStaff: readonly StaffMember[];
  readonly initialAuditLogs: readonly PosAuditLog[];
}

type TeamTab = "empleados" | "sucursales" | "auditoria";

const PERMISSION_LABELS = [
  ["can_view_finances", "Ver Finanzas, Balance y Ganancias"],
  ["can_cancel_sales", "Cancelar ventas sin pedir PIN Admin"],
  ["can_manage_inventory", "Editar Inventario, Costos y Compras"],
  ["can_manage_expenses", "Registrar salidas de caja sin PIN"],
  ["can_manage_staff", "Gestionar Empleados y Sucursales"],
  ["can_close_shift", "Realizar Cortes de Caja"],
] as const;

export function StaffBranchesManager({
  initialBranches,
  initialStaff,
  initialAuditLogs,
}: StaffBranchesManagerProps) {
  const router = useRouter();
  const [tab, setTab] = useState<TeamTab>("empleados");
  const [branches, setBranches] = useState<Branch[]>([...initialBranches]);
  const [staff, setStaff] = useState<StaffMember[]>([...initialStaff]);

  // Crear / editar sucursal
  const [editingBranch, setEditingBranch] = useState<Branch | null>(null);
  const [branchName, setBranchName] = useState("");
  const [branchAddress, setBranchAddress] = useState("");
  const [branchPhone, setBranchPhone] = useState("");
  const [layawayPercent, setLayawayPercent] = useState("30");
  const [layawayDays, setLayawayDays] = useState("30");
  const [isSavingBranch, setIsSavingBranch] = useState(false);

  // Crear / editar empleado
  const [editingStaff, setEditingStaff] = useState<StaffMember | null>(null);
  const [fullName, setFullName] = useState("");
  const [role, setRole] = useState<StaffRole>("cajero");
  const [branchId, setBranchId] = useState(initialBranches[0]?.id ?? "");
  const [pinCode, setPinCode] = useState("");
  const [isActive, setIsActive] = useState(true);
  const [avatarFile, setAvatarFile] = useState<File | null>(null);
  const [avatarPreview, setAvatarPreview] = useState<string | null>(null);
  const [perms, setPerms] = useState(() =>
    posSecurityService.getRolePreset("cajero")
  );
  const [isSavingStaff, setIsSavingStaff] = useState(false);

  const resetStaffForm = () => {
    setEditingStaff(null);
    setFullName("");
    setRole("cajero");
    setBranchId(branches[0]?.id ?? "");
    setPinCode("");
    setIsActive(true);
    setAvatarFile(null);
    setAvatarPreview(null);
    setPerms(posSecurityService.getRolePreset("cajero"));
  };

  const startEditingStaff = (member: StaffMember) => {
    setEditingStaff(member);
    setFullName(member.full_name);
    setRole(member.role);
    setBranchId(member.branch_id ?? "");
    setPinCode(member.pin_code);
    setIsActive(member.is_active);
    setAvatarFile(null);
    setAvatarPreview(member.avatar_url ?? null);
    setPerms({
      can_view_finances: member.can_view_finances,
      can_cancel_sales: member.can_cancel_sales,
      can_manage_inventory: member.can_manage_inventory,
      can_manage_expenses: member.can_manage_expenses,
      can_manage_staff: member.can_manage_staff,
      can_close_shift: member.can_close_shift,
    });
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const startEditingBranch = (branch: Branch) => {
    setEditingBranch(branch);
    setBranchName(branch.name);
    setBranchAddress(branch.address);
    setBranchPhone(branch.phone);
    setLayawayPercent(String(branch.default_layaway_percent));
    setLayawayDays(String(branch.layaway_days_limit));
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const resetBranchForm = () => {
    setEditingBranch(null);
    setBranchName("");
    setBranchAddress("");
    setBranchPhone("");
    setLayawayPercent("30");
    setLayawayDays("30");
  };

  const handleRoleChange = (nextRole: StaffRole) => {
    setRole(nextRole);
    setPerms(posSecurityService.getRolePreset(nextRole));
  };

  const handleAvatarChange = (file: File | null) => {
    setAvatarFile(file);
    if (file) {
      setAvatarPreview(URL.createObjectURL(file));
    }
  };

  const handleSaveBranch = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setIsSavingBranch(true);
    try {
      const supabase = createSupabaseBrowserClient();
      const posRepo = new PosRepository(supabase);

      const payload = {
        name: branchName,
        address: branchAddress,
        phone: branchPhone,
        default_layaway_percent: Number(layawayPercent) || 30,
        layaway_days_limit: Math.max(1, Math.trunc(Number(layawayDays) || 30)),
      };

      if (editingBranch) {
        const updated = await posRepo.updateBranch(editingBranch.id, payload);
        setBranches((prev) =>
          prev.map((b) => (b.id === updated.id ? updated : b))
        );
      } else {
        const created = await posRepo.createBranch(payload);
        setBranches((prev) => [...prev, created]);
        if (!branchId) setBranchId(created.id);
      }

      resetBranchForm();
      router.refresh();
    } catch (error) {
      window.alert(
        error instanceof Error ? error.message : "Error al guardar sucursal."
      );
    } finally {
      setIsSavingBranch(false);
    }
  };

  const handleSaveStaff = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!posSecurityService.isValidPinFormat(pinCode)) {
      window.alert("El PIN debe tener entre 4 y 6 dígitos numéricos.");
      return;
    }

    setIsSavingStaff(true);
    try {
      const supabase = createSupabaseBrowserClient();
      const posRepo = new PosRepository(supabase);

      let uploadedAvatarUrl: string | null | undefined = editingStaff
        ? editingStaff.avatar_url
        : null;

      if (avatarFile) {
        uploadedAvatarUrl = await posRepo.uploadAvatar(avatarFile);
      }

      if (editingStaff) {
        const updated = await posRepo.updateStaffMember(editingStaff.id, {
          full_name: fullName.trim(),
          role,
          branch_id: branchId || null,
          avatar_url: uploadedAvatarUrl ?? null,
          pin_code: pinCode.trim(),
          is_active: isActive,
          ...perms,
        });
        setStaff((prev) =>
          prev.map((member) => (member.id === updated.id ? updated : member))
        );
      } else {
        const created = await posRepo.createStaffMember({
          full_name: fullName,
          role,
          branch_id: branchId || null,
          avatar_url: uploadedAvatarUrl ?? null,
          pin_code: pinCode,
          ...perms,
        });
        setStaff((prev) => [...prev, created]);
      }

      resetStaffForm();
      router.refresh();
    } catch (error) {
      window.alert(
        error instanceof Error
          ? error.message
          : "Error al guardar el perfil del empleado."
      );
    } finally {
      setIsSavingStaff(false);
    }
  };

  const handleDeleteStaff = async (member: StaffMember) => {
    if (!window.confirm(`¿Eliminar a ${member.full_name} del equipo?`)) return;
    try {
      const supabase = createSupabaseBrowserClient();
      const posRepo = new PosRepository(supabase);
      await posRepo.deleteStaffMember(member.id);
      setStaff((prev) => prev.filter((s) => s.id !== member.id));
      if (editingStaff?.id === member.id) {
        resetStaffForm();
      }
      router.refresh();
    } catch (error) {
      window.alert(
        error instanceof Error ? error.message : "No se pudo eliminar."
      );
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#E11D62]">
          Seguridad, Roles y Control
        </p>
        <h1 className="mt-1 text-2xl font-extrabold text-[#18181B] sm:text-3xl">
          Sucursales, Empleados y PIN
        </h1>
      </div>

      {/* Pestañas */}
      <div className="grid grid-cols-3 gap-2 rounded-xl border border-[#E4E4E7] bg-white p-1.5">
        {(
          [
            { id: "empleados", label: `Equipo (${staff.length})` },
            { id: "sucursales", label: `Sucursales (${branches.length})` },
            { id: "auditoria", label: `Auditoría (${initialAuditLogs.length})` },
          ] as const
        ).map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id)}
            className={`rounded-lg py-2.5 text-xs font-bold transition-all ${
              tab === item.id
                ? "bg-[#E11D62] text-white"
                : "text-[#52525B] hover:bg-[#F8F9FA]"
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {/* TAB 1: EMPLEADOS, FOTO DE PERFIL Y PIN */}
      {tab === "empleados" && (
        <div className="space-y-6">
          <div className="rounded-xl border border-[#FECDD8] bg-[#FFF0F4] p-4 text-xs text-[#18181B]">
            <strong className="text-[#E11D62]">Seguridad por PIN:</strong> Cada
            perfil puede tener su <strong>foto circular</strong>, su PIN de 4 a
            6 dígitos y permisos personalizados. Toca el botón{" "}
            <strong>Editar</strong> en cualquier tarjeta para modificar su
            configuración en cualquier momento.
          </div>

          <form
            onSubmit={handleSaveStaff}
            className="space-y-5 rounded-2xl border border-[#E4E4E7] bg-white p-5 shadow-xs sm:p-6"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Users className="h-4 w-4 text-[#E11D62]" />
                <h2 className="text-lg font-extrabold text-[#18181B]">
                  {editingStaff
                    ? `Editando perfil: ${editingStaff.full_name}`
                    : "Agregar Empleado o Administrador"}
                </h2>
              </div>

              {editingStaff && (
                <button
                  type="button"
                  onClick={resetStaffForm}
                  className="inline-flex items-center gap-1 rounded-lg border border-[#E4E4E7] px-3 py-1.5 text-xs font-bold text-[#52525B] hover:text-[#18181B]"
                >
                  <X className="h-3.5 w-3.5" />
                  <span>Cancelar edición</span>
                </button>
              )}
            </div>

            {/* Selector circular de Foto de Perfil */}
            <div className="flex flex-wrap items-center gap-4 rounded-xl bg-[#F8F9FA] p-4">
              <div className="relative h-16 w-16 shrink-0 overflow-hidden rounded-full border-2 border-[#E11D62] bg-white shadow-sm">
                {avatarPreview ? (
                  <img
                    src={avatarPreview}
                    alt="Foto de perfil"
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className="flex h-full w-full items-center justify-center bg-[#FFF0F4] text-[#E11D62]">
                    <User className="h-7 w-7" />
                  </div>
                )}
              </div>

              <div className="flex-1">
                <p className="text-xs font-bold text-[#18181B]">
                  Foto de perfil (aparece en pantalla PIN y sesión activa)
                </p>
                <label className="mt-2 inline-flex cursor-pointer items-center gap-2 rounded-lg border border-[#E11D62]/40 bg-white px-3.5 py-2 text-xs font-bold text-[#E11D62] transition-colors hover:bg-[#E11D62] hover:text-white">
                  <Camera className="h-3.5 w-3.5" />
                  <span>
                    {avatarFile
                      ? avatarFile.name
                      : avatarPreview
                        ? "Cambiar foto"
                        : "Subir o tomar foto"}
                  </span>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(e) =>
                      handleAvatarChange(e.target.files?.[0] ?? null)
                    }
                    className="hidden"
                  />
                </label>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div>
                <label className="mb-1 block text-xs font-bold uppercase text-[#52525B]">
                  Nombre completo *
                </label>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Ej. Ana García"
                  className="w-full rounded-lg border border-[#E4E4E7] px-3 py-2.5 text-sm focus:border-[#E11D62] focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold uppercase text-[#52525B]">
                  Rol *
                </label>
                <select
                  value={role}
                  onChange={(e) => handleRoleChange(e.target.value as StaffRole)}
                  className="w-full rounded-lg border border-[#E4E4E7] bg-white px-3 py-2.5 text-sm font-semibold focus:border-[#E11D62] focus:outline-none"
                >
                  <option value="cajero">
                    Cajero / Vendedora (Restringido)
                  </option>
                  <option value="gerente">Gerente de Sucursal</option>
                  <option value="admin">Administrador (Control Total)</option>
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold uppercase text-[#52525B]">
                  Sucursal asignada
                </label>
                <select
                  value={branchId}
                  onChange={(e) => setBranchId(e.target.value)}
                  className="w-full rounded-lg border border-[#E4E4E7] bg-white px-3 py-2.5 text-sm focus:border-[#E11D62] focus:outline-none"
                >
                  <option value="">Todas / Matriz</option>
                  {branches.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold uppercase text-[#E11D62]">
                  PIN de acceso (4-6 dígitos) *
                </label>
                <input
                  type="password"
                  inputMode="numeric"
                  required
                  minLength={4}
                  maxLength={6}
                  value={pinCode}
                  onChange={(e) =>
                    setPinCode(e.target.value.replace(/\D/g, ""))
                  }
                  placeholder="Ej. 1234"
                  className="w-full rounded-lg border border-[#FECDD8] bg-[#FFF0F4]/40 px-3 py-2.5 text-center text-sm font-extrabold tracking-[0.25em] focus:border-[#E11D62] focus:bg-white focus:outline-none"
                />
              </div>
            </div>

            {/* Permisos granulares */}
            <div className="rounded-xl bg-[#F8F9FA] p-4">
              <p className="mb-3 text-xs font-bold uppercase tracking-wider text-[#52525B]">
                Permisos especiales de este perfil:
              </p>
              <div className="grid grid-cols-1 gap-2.5 text-xs sm:grid-cols-2 lg:grid-cols-3">
                {PERMISSION_LABELS.map(([key, label]) => (
                  <label
                    key={key}
                    className="flex items-center gap-2 font-medium text-[#18181B]"
                  >
                    <input
                      type="checkbox"
                      checked={perms[key]}
                      onChange={(e) =>
                        setPerms((prev) => ({
                          ...prev,
                          [key]: e.target.checked,
                        }))
                      }
                      className="h-4 w-4 accent-[#E11D62]"
                    />
                    <span>{label}</span>
                  </label>
                ))}
              </div>

              {editingStaff && (
                <label className="mt-4 flex items-center gap-2 border-t border-[#E4E4E7] pt-3 text-xs font-bold text-[#18181B]">
                  <input
                    type="checkbox"
                    checked={isActive}
                    onChange={(e) => setIsActive(e.target.checked)}
                    className="h-4 w-4 accent-[#E11D62]"
                  />
                  <span>Perfil activo (puede iniciar sesión con PIN)</span>
                </label>
              )}
            </div>

            <div className="flex justify-end gap-2">
              {editingStaff && (
                <Button
                  type="button"
                  variant="outline"
                  onClick={resetStaffForm}
                >
                  Cancelar
                </Button>
              )}
              <Button type="submit" isLoading={isSavingStaff}>
                {editingStaff ? (
                  <span>Guardar cambios</span>
                ) : (
                  <>
                    <Plus className="h-4 w-4" />
                    <span>Guardar perfil con PIN</span>
                  </>
                )}
              </Button>
            </div>
          </form>

          {/* Lista de equipo con avatares y botón Editar */}
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {staff.map((member) => (
              <div
                key={member.id}
                className="flex flex-col justify-between rounded-2xl border border-[#E4E4E7] bg-white p-5 shadow-xs"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3.5">
                    <div className="h-12 w-12 shrink-0 overflow-hidden rounded-full border-2 border-[#E11D62]/40 bg-[#FFF0F4]">
                      {member.avatar_url ? (
                        <img
                          src={member.avatar_url}
                          alt={member.full_name}
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center text-sm font-extrabold text-[#E11D62]">
                          {member.full_name.slice(0, 2).toUpperCase()}
                        </div>
                      )}
                    </div>

                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-base font-extrabold text-[#18181B]">
                          {member.full_name}
                        </h3>
                        <Badge
                          variant={
                            member.role === "admin"
                              ? "amber"
                              : member.role === "gerente"
                                ? "charcoal"
                                : "neutral"
                          }
                        >
                          {member.role}
                        </Badge>
                        {!member.is_active && (
                          <Badge variant="danger">Inactivo</Badge>
                        )}
                      </div>
                      <p className="mt-1 inline-flex items-center gap-1 text-xs text-[#52525B]">
                        <KeyRound className="h-3.5 w-3.5 text-[#E11D62]" />
                        <span>
                          PIN configurado ({member.pin_code.length} dígitos)
                        </span>
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => startEditingStaff(member)}
                      aria-label={`Editar ${member.full_name}`}
                      className="rounded-lg border border-[#E4E4E7] p-2 text-[#52525B] hover:border-[#E11D62] hover:text-[#E11D62]"
                    >
                      <Pencil className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteStaff(member)}
                      aria-label={`Eliminar ${member.full_name}`}
                      className="rounded-lg border border-[#E4E4E7] p-2 text-zinc-400 hover:border-red-300 hover:text-red-600"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>

                <div className="mt-4 flex flex-wrap gap-1.5 border-t border-[#F4F4F5] pt-3">
                  {member.can_view_finances && (
                    <Badge variant="success">Finanzas</Badge>
                  )}
                  {member.can_cancel_sales && (
                    <Badge variant="warning">Cancelar ventas</Badge>
                  )}
                  {member.can_manage_inventory && (
                    <Badge variant="neutral">Inventario</Badge>
                  )}
                  {member.can_manage_expenses && (
                    <Badge variant="neutral">Gastos</Badge>
                  )}
                  {!member.can_view_finances && !member.can_cancel_sales && (
                    <Badge variant="champagne">
                      Modo Cajero Seguro (Anti-Robo)
                    </Badge>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 2: SUCURSALES */}
      {tab === "sucursales" && (
        <div className="space-y-6">
          <form
            onSubmit={handleSaveBranch}
            className="space-y-4 rounded-2xl border border-[#E4E4E7] bg-white p-5 shadow-xs sm:p-6"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Building2 className="h-4 w-4 text-[#E11D62]" />
                <h2 className="text-lg font-extrabold text-[#18181B]">
                  {editingBranch
                    ? `Editando sucursal: ${editingBranch.name}`
                    : "Nueva Sucursal y Regla de Apartados"}
                </h2>
              </div>

              {editingBranch && (
                <button
                  type="button"
                  onClick={resetBranchForm}
                  className="text-xs font-bold text-[#52525B] hover:text-[#18181B]"
                >
                  Cancelar
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              <div>
                <label className="mb-1 block text-xs font-bold uppercase text-[#52525B]">
                  Nombre de sucursal *
                </label>
                <input
                  type="text"
                  required
                  value={branchName}
                  onChange={(e) => setBranchName(e.target.value)}
                  placeholder="Ej. Sucursal Cuautitlán Centro"
                  className="w-full rounded-lg border border-[#E4E4E7] px-3 py-2.5 text-sm focus:border-[#E11D62] focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold uppercase text-[#52525B]">
                  Dirección
                </label>
                <input
                  type="text"
                  value={branchAddress}
                  onChange={(e) => setBranchAddress(e.target.value)}
                  placeholder="Calle, colonia..."
                  className="w-full rounded-lg border border-[#E4E4E7] px-3 py-2.5 text-sm focus:border-[#E11D62] focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold uppercase text-[#52525B]">
                  Teléfono
                </label>
                <input
                  type="tel"
                  value={branchPhone}
                  onChange={(e) => setBranchPhone(e.target.value)}
                  placeholder="55 1234 5678"
                  className="w-full rounded-lg border border-[#E4E4E7] px-3 py-2.5 text-sm focus:border-[#E11D62] focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold uppercase text-[#E11D62]">
                  % de Apartado predeterminado *
                </label>
                <input
                  type="number"
                  min="5"
                  max="95"
                  required
                  value={layawayPercent}
                  onChange={(e) => setLayawayPercent(e.target.value)}
                  className="w-full rounded-lg border border-[#FECDD8] px-3 py-2.5 text-sm font-extrabold"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold uppercase text-[#52525B]">
                  Días límite para liquidar
                </label>
                <input
                  type="number"
                  min="1"
                  max="180"
                  required
                  value={layawayDays}
                  onChange={(e) => setLayawayDays(e.target.value)}
                  className="w-full rounded-lg border border-[#E4E4E7] px-3 py-2.5 text-sm font-bold"
                />
              </div>
            </div>

            <div className="flex justify-end">
              <Button type="submit" isLoading={isSavingBranch}>
                {editingBranch ? (
                  <span>Guardar cambios</span>
                ) : (
                  <>
                    <Plus className="h-4 w-4" />
                    <span>Guardar sucursal</span>
                  </>
                )}
              </Button>
            </div>
          </form>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {branches.map((branch) => (
              <div
                key={branch.id}
                className="rounded-2xl border border-[#E4E4E7] bg-white p-5 shadow-xs"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="text-base font-extrabold text-[#18181B]">
                      {branch.name}
                    </h3>
                    <p className="mt-1 text-xs text-[#52525B]">
                      {branch.address || "Sin dirección"} ·{" "}
                      {branch.phone || "Sin teléfono"}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge variant="amber">
                      Apartado {branch.default_layaway_percent}%
                    </Badge>
                    <button
                      type="button"
                      onClick={() => startEditingBranch(branch)}
                      aria-label={`Editar ${branch.name}`}
                      className="rounded-lg border border-[#E4E4E7] p-1.5 text-[#52525B] hover:border-[#E11D62] hover:text-[#E11D62]"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
                <p className="mt-3 text-xs text-[#52525B]">
                  Plazo predeterminado de apartado:{" "}
                  <strong>{branch.layaway_days_limit} días</strong>
                </p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 3: AUDITORÍA ANTI-ROBO */}
      {tab === "auditoria" && (
        <div className="space-y-3 rounded-2xl border border-[#E4E4E7] bg-white p-5 shadow-xs">
          <div className="flex items-center gap-2">
            <ShieldAlert className="h-4 w-4 text-[#E11D62]" />
            <h2 className="text-lg font-extrabold text-[#18181B]">
              Bitácora de Seguridad Anti-Robo
            </h2>
          </div>

          {initialAuditLogs.length === 0 ? (
            <p className="py-8 text-center text-xs text-[#52525B]">
              No hay eventos de cancelación o autorización registrados todavía.
            </p>
          ) : (
            <div className="space-y-2.5">
              {initialAuditLogs.map((log) => (
                <div
                  key={log.id}
                  className="rounded-xl border border-[#E4E4E7] bg-[#F8F9FA] p-3.5 text-xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <Badge variant="danger">{log.action}</Badge>
                    <span className="text-zinc-500">
                      {new Date(log.created_at).toLocaleString("es-MX")}
                    </span>
                  </div>
                  <p className="mt-2 font-bold text-[#18181B]">
                    Motivo: {log.reason}
                  </p>
                  <p className="mt-1 text-[#52525B]">
                    Solicitó: <strong>{log.requested_by}</strong> · Autorizó:{" "}
                    <strong className="text-[#E11D62]">
                      {log.authorized_by}
                    </strong>
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
