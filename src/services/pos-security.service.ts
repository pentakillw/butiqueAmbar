import type { StaffMember, StaffRole } from "@/domain/types/pos.types";

/**
 * Políticas estrictas anti-abuso para la modificación de cortes de caja cerrados.
 */
export const MAX_CASH_SHIFT_EDITS = 2;
export const CASH_SHIFT_EDIT_CONFIRM_PHRASE = "MODIFICAR CORTE";
export const MIN_SHIFT_EDIT_REASON_LENGTH = 10;

export interface RolePermissionPreset {
  readonly can_view_finances: boolean;
  readonly can_cancel_sales: boolean;
  readonly can_manage_inventory: boolean;
  readonly can_manage_expenses: boolean;
  readonly can_manage_staff: boolean;
  readonly can_close_shift: boolean;
}

/**
 * Servicio POO encargado de la matriz de permisos por rol, verificación de PIN
 * y control de acceso anti-robo en el Punto de Venta y Backoffice.
 */
export class PosSecurityService {
  private readonly presets: Record<StaffRole, RolePermissionPreset> = {
    admin: {
      can_view_finances: true,
      can_cancel_sales: true,
      can_manage_inventory: true,
      can_manage_expenses: true,
      can_manage_staff: true,
      can_close_shift: true,
    },
    gerente: {
      can_view_finances: false,
      can_cancel_sales: true,
      can_manage_inventory: true,
      can_manage_expenses: true,
      can_manage_staff: false,
      can_close_shift: true,
    },
    cajero: {
      can_view_finances: false,
      can_cancel_sales: false,
      can_manage_inventory: false,
      can_manage_expenses: false,
      can_manage_staff: false,
      can_close_shift: true,
    },
  };

  public getRolePreset(role: StaffRole): RolePermissionPreset {
    return this.presets[role];
  }

  public isValidPinFormat(pin: string): boolean {
    return /^\d{4,6}$/.test(pin.trim());
  }

  public findStaffByPin(
    staffList: readonly StaffMember[],
    pin: string
  ): StaffMember | null {
    const cleanPin = pin.trim();
    return (
      staffList.find(
        (member) => member.is_active && member.pin_code === cleanPin
      ) ?? null
    );
  }

  public findAuthorizerByPin(
    staffList: readonly StaffMember[],
    pin: string,
    requiredPermission: keyof RolePermissionPreset
  ): StaffMember | null {
    const matched = this.findStaffByPin(staffList, pin);
    if (!matched) {
      return null;
    }

    if (matched.role === "admin" || matched[requiredPermission]) {
      return matched;
    }

    return null;
  }

  /**
   * Autorización estricta exclusiva para Administradores (usada en acciones
   * críticas como modificar un corte de caja ya cerrado).
   */
  public findAdminAuthorizerByPin(
    staffList: readonly StaffMember[],
    pin: string
  ): StaffMember | null {
    const matched = this.findStaffByPin(staffList, pin);
    if (!matched || matched.role !== "admin") {
      return null;
    }
    return matched;
  }

  public canAccessRoute(staff: StaffMember | null, pathname: string): boolean {
    // Si aún no hay staff configurado en DB, el propietario autenticado por Supabase tiene acceso total
    if (!staff || staff.role === "admin") {
      return true;
    }

    if (pathname === "/admin" || pathname.startsWith("/admin/finanzas")) {
      return staff.can_view_finances;
    }

    if (
      pathname.startsWith("/admin/inventario") ||
      pathname.startsWith("/admin/compras") ||
      pathname.startsWith("/admin/campanas")
    ) {
      return staff.can_manage_inventory;
    }

    if (pathname.startsWith("/admin/equipo")) {
      return staff.can_manage_staff;
    }

    // POS, Caja/Turnos y Pedidos están permitidos para operar la tienda
    return true;
  }
}

export const posSecurityService = new PosSecurityService();
