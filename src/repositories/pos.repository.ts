import type { PaymentMethod } from "@/domain/types/order.types";
import type {
  Branch,
  CashMovement,
  CashMovementCategory,
  CashShift,
  PosAuditLog,
  PosSale,
  PosSaleType,
  PosSaleWithDetails,
  StaffMember,
  StaffRole,
} from "@/domain/types/pos.types";
import { BaseRepository } from "@/repositories/base.repository";
import { MAX_CASH_SHIFT_EDITS } from "@/services/pos-security.service";

export class PosRepository extends BaseRepository {
  // ---------------- SUCURSALES ----------------
  public async findBranches(): Promise<Branch[]> {
    const { data, error } = await this.supabase
      .from("branches")
      .select("*")
      .order("created_at", { ascending: true });

    if (error) {
      return [];
    }
    return data ?? [];
  }

  public async createBranch(input: {
    readonly name: string;
    readonly address: string;
    readonly phone: string;
    readonly default_layaway_percent: number;
    readonly layaway_days_limit: number;
  }): Promise<Branch> {
    const { data, error } = await this.supabase
      .from("branches")
      .insert({
        name: input.name.trim(),
        address: input.address.trim(),
        phone: input.phone.trim(),
        default_layaway_percent: input.default_layaway_percent,
        layaway_days_limit: input.layaway_days_limit,
        is_active: true,
      })
      .select("*")
      .single();

    if (error) {
      this.handleError(error, "No se pudo crear la sucursal");
    }
    return data;
  }

  public async updateBranch(
    id: string,
    input: Partial<
      Pick<
        Branch,
        | "name"
        | "address"
        | "phone"
        | "default_layaway_percent"
        | "layaway_days_limit"
        | "is_active"
      >
    >
  ): Promise<Branch> {
    const { data, error } = await this.supabase
      .from("branches")
      .update(input)
      .eq("id", id)
      .select("*")
      .single();

    if (error) {
      this.handleError(error, "No se pudo actualizar la sucursal");
    }
    return data;
  }

  // ---------------- EMPLEADOS Y PIN ----------------
  public async findStaffMembers(): Promise<StaffMember[]> {
    const { data, error } = await this.supabase
      .from("staff_members")
      .select("*")
      .order("created_at", { ascending: true });

    if (error) {
      return [];
    }
    return data ?? [];
  }

  public async createStaffMember(input: {
    readonly full_name: string;
    readonly role: StaffRole;
    readonly branch_id: string | null;
    readonly avatar_url?: string | null;
    readonly pin_code: string;
    readonly can_view_finances: boolean;
    readonly can_cancel_sales: boolean;
    readonly can_manage_inventory: boolean;
    readonly can_manage_expenses: boolean;
    readonly can_manage_staff: boolean;
    readonly can_close_shift: boolean;
  }): Promise<StaffMember> {
    const { data, error } = await this.supabase
      .from("staff_members")
      .insert({
        full_name: input.full_name.trim(),
        role: input.role,
        branch_id: input.branch_id,
        avatar_url: input.avatar_url ?? null,
        pin_code: input.pin_code.trim(),
        can_view_finances: input.can_view_finances,
        can_cancel_sales: input.can_cancel_sales,
        can_manage_inventory: input.can_manage_inventory,
        can_manage_expenses: input.can_manage_expenses,
        can_manage_staff: input.can_manage_staff,
        can_close_shift: input.can_close_shift,
        is_active: true,
      })
      .select("*")
      .single();

    if (error) {
      this.handleError(error, "No se pudo registrar al empleado");
    }
    return data;
  }

  public async uploadAvatar(file: File): Promise<string> {
    return this.uploadPublicImage("avatars", file, "staff");
  }

  public async updateStaffMember(
    id: string,
    input: Partial<Omit<StaffMember, "id" | "created_at" | "updated_at">>
  ): Promise<StaffMember> {
    const { data, error } = await this.supabase
      .from("staff_members")
      .update(input)
      .eq("id", id)
      .select("*")
      .single();

    if (error) {
      this.handleError(error, "No se pudo actualizar el empleado");
    }
    return data;
  }

  public async deleteStaffMember(id: string): Promise<void> {
    const { error } = await this.supabase
      .from("staff_members")
      .delete()
      .eq("id", id);

    if (error) {
      this.handleError(error, "No se pudo eliminar el empleado");
    }
  }

  // ---------------- TURNOS Y CORTES DE CAJA ----------------
  public async findShifts(): Promise<CashShift[]> {
    const { data, error } = await this.supabase
      .from("cash_shifts")
      .select("*")
      .order("opened_at", { ascending: false });

    if (error) {
      return [];
    }
    return data ?? [];
  }

  public async openShift(input: {
    readonly branch_id: string | null;
    readonly staff_id: string | null;
    readonly staff_name: string;
    readonly opening_cash: number;
    readonly notes?: string;
  }): Promise<CashShift> {
    const { data, error } = await this.supabase
      .from("cash_shifts")
      .insert({
        branch_id: input.branch_id,
        staff_id: input.staff_id,
        staff_name: input.staff_name,
        status: "abierto",
        opening_cash: input.opening_cash,
        expected_cash: input.opening_cash,
        counted_cash: null,
        difference_amount: null,
        total_cash_sales: 0,
        total_transfer_sales: 0,
        total_card_sales: 0,
        total_cash_expenses: 0,
        notes: input.notes?.trim() ?? "",
        closed_at: null,
      })
      .select("*")
      .single();

    if (error) {
      this.handleError(error, "No se pudo abrir el turno de caja");
    }
    return data;
  }

  public async closeShift(
    shiftId: string,
    summary: {
      readonly expected_cash: number;
      readonly counted_cash: number;
      readonly difference_amount: number;
      readonly total_cash_sales: number;
      readonly total_transfer_sales: number;
      readonly total_card_sales: number;
      readonly total_cash_expenses: number;
      readonly notes: string;
    }
  ): Promise<CashShift> {
    const { data, error } = await this.supabase
      .from("cash_shifts")
      .update({
        status: "cerrado",
        expected_cash: summary.expected_cash,
        counted_cash: summary.counted_cash,
        difference_amount: summary.difference_amount,
        total_cash_sales: summary.total_cash_sales,
        total_transfer_sales: summary.total_transfer_sales,
        total_card_sales: summary.total_card_sales,
        total_cash_expenses: summary.total_cash_expenses,
        notes: summary.notes.trim(),
        closed_at: new Date().toISOString(),
      })
      .eq("id", shiftId)
      .select("*")
      .single();

    if (error) {
      this.handleError(error, "No se pudo cerrar el corte de caja");
    }
    return data;
  }

  public async updateClosedShiftWithAudit(params: {
    readonly shiftId: string;
    readonly opening_cash: number;
    readonly expected_cash: number;
    readonly counted_cash: number;
    readonly difference_amount: number;
    readonly total_cash_sales: number;
    readonly total_transfer_sales: number;
    readonly total_card_sales: number;
    readonly total_cash_expenses: number;
    readonly notes: string;
    readonly requestedBy: string;
    readonly authorizedBy: string;
    readonly reason: string;
  }): Promise<{ readonly shift: CashShift; readonly auditLog: PosAuditLog }> {
    const cleanReason = params.reason.trim();
    if (cleanReason.length < 10) {
      throw new Error(
        "Debes escribir un motivo detallado (mínimo 10 caracteres) para modificar el corte."
      );
    }

    // 1. Verificar el corte actual en base de datos
    const { data: currentShift, error: fetchError } = await this.supabase
      .from("cash_shifts")
      .select("*")
      .eq("id", params.shiftId)
      .single();

    if (fetchError || !currentShift) {
      throw new Error("No se encontró el corte de caja seleccionado.");
    }

    if (currentShift.status !== "cerrado") {
      throw new Error(
        "Solo se pueden modificar cortes que ya fueron cerrados."
      );
    }

    // 2. Verificar límite máximo de ediciones para evitar modificaciones recurrentes
    const { count: existingEditsCount, error: countError } = await this.supabase
      .from("pos_audit_logs")
      .select("id", { count: "exact", head: true })
      .eq("entity_type", "cash_shifts")
      .eq("entity_id", params.shiftId)
      .eq("action", "EDIT_CASH_SHIFT");

    if (countError) {
      this.handleError(
        countError,
        "No se pudo verificar el historial de auditoría del corte"
      );
    }

    const usedEdits = existingEditsCount ?? 0;
    if (usedEdits >= MAX_CASH_SHIFT_EDITS) {
      throw new Error(
        `Este corte alcanzó el límite máximo de ${MAX_CASH_SHIFT_EDITS} modificaciones y quedó bloqueado permanentemente por seguridad.`
      );
    }

    const nextEditNumber = usedEdits + 1;
    const beforeSnapshot = {
      opening_cash: Number(currentShift.opening_cash),
      expected_cash: Number(currentShift.expected_cash),
      counted_cash:
        currentShift.counted_cash !== null
          ? Number(currentShift.counted_cash)
          : 0,
      difference_amount:
        currentShift.difference_amount !== null
          ? Number(currentShift.difference_amount)
          : 0,
      total_cash_sales: Number(currentShift.total_cash_sales),
      total_transfer_sales: Number(currentShift.total_transfer_sales),
      total_card_sales: Number(currentShift.total_card_sales),
      total_cash_expenses: Number(currentShift.total_cash_expenses),
      notes: currentShift.notes,
    };

    const afterSnapshot = {
      opening_cash: params.opening_cash,
      expected_cash: params.expected_cash,
      counted_cash: params.counted_cash,
      difference_amount: params.difference_amount,
      total_cash_sales: params.total_cash_sales,
      total_transfer_sales: params.total_transfer_sales,
      total_card_sales: params.total_card_sales,
      total_cash_expenses: params.total_cash_expenses,
      notes: params.notes.trim(),
    };

    const changedFields = (
      Object.keys(afterSnapshot) as Array<keyof typeof afterSnapshot>
    ).filter((key) => beforeSnapshot[key] !== afterSnapshot[key]);

    if (changedFields.length === 0) {
      throw new Error("No se detectaron cambios en las cifras ni en las notas.");
    }

    // Agregar sello de auditoría a las notas para que aparezca también en el PDF
    const timestampLabel = new Date().toLocaleString("es-MX");
    const auditNoteStamp = `[CORTE MODIFICADO #${nextEditNumber}/${MAX_CASH_SHIFT_EDITS} · ${timestampLabel} · Autorizó: ${params.authorizedBy.trim()} · Motivo: ${cleanReason}]`;
    const finalNotes = [params.notes.trim(), auditNoteStamp]
      .filter(Boolean)
      .join(" | ");

    // 3. Actualizar el corte cerrado
    const { data: updatedShift, error: updateError } = await this.supabase
      .from("cash_shifts")
      .update({
        opening_cash: params.opening_cash,
        expected_cash: params.expected_cash,
        counted_cash: params.counted_cash,
        difference_amount: params.difference_amount,
        total_cash_sales: params.total_cash_sales,
        total_transfer_sales: params.total_transfer_sales,
        total_card_sales: params.total_card_sales,
        total_cash_expenses: params.total_cash_expenses,
        notes: finalNotes,
      })
      .eq("id", params.shiftId)
      .select("*")
      .single();

    if (updateError || !updatedShift) {
      this.handleError(
        updateError ?? new Error("Sin respuesta"),
        "No se pudo actualizar el corte de caja"
      );
    }

    // 4. Guardar registro inmutable en la bitácora de auditoría
    const { data: auditLog, error: auditError } = await this.supabase
      .from("pos_audit_logs")
      .insert({
        action: "EDIT_CASH_SHIFT",
        entity_type: "cash_shifts",
        entity_id: params.shiftId,
        requested_by: params.requestedBy.trim() || "Administrador",
        authorized_by: params.authorizedBy.trim() || "Administrador",
        reason: cleanReason,
        metadata: {
          edit_number: nextEditNumber,
          max_edits: MAX_CASH_SHIFT_EDITS,
          changed_fields: changedFields,
          before: beforeSnapshot,
          after: {
            ...afterSnapshot,
            notes: finalNotes,
          },
        },
      })
      .select("*")
      .single();

    if (auditError || !auditLog) {
      this.handleError(
        auditError ?? new Error("Sin respuesta"),
        "El corte se actualizó pero falló el registro de auditoría"
      );
    }

    return { shift: updatedShift, auditLog };
  }

  // ---------------- VENTAS POS Y APARTADOS ----------------
  public async findPosSalesWithDetails(): Promise<PosSaleWithDetails[]> {
    const { data, error } = await this.supabase
      .from("pos_sales")
      .select(
        `
        *,
        pos_sale_items (*),
        layaway_payments (*)
      `
      )
      .order("created_at", { ascending: false });

    if (error) {
      return [];
    }
    return (data ?? []) as PosSaleWithDetails[];
  }

  public async createPosSale(params: {
    readonly branchId: string | null;
    readonly shiftId: string | null;
    readonly staffId: string | null;
    readonly staffName: string;
    readonly saleType: PosSaleType;
    readonly customerName: string;
    readonly customerPhone: string;
    readonly paymentMethod: PaymentMethod;
    readonly amountPaid: number;
    readonly layawayPercent: number | null;
    readonly dueDate: string | null;
    readonly items: readonly { product_id: string; quantity: number }[];
    readonly notes?: string;
  }): Promise<PosSale> {
    const { data, error } = await this.supabase.rpc("create_pos_sale_atomic", {
      p_branch_id: params.branchId,
      p_shift_id: params.shiftId,
      p_staff_id: params.staffId,
      p_staff_name: params.staffName,
      p_sale_type: params.saleType,
      p_customer_name: params.customerName,
      p_customer_phone: params.customerPhone,
      p_payment_method: params.paymentMethod,
      p_amount_paid: params.amountPaid,
      p_layaway_percent: params.layawayPercent,
      p_due_date: params.dueDate,
      p_items: params.items.map((item) => ({
        product_id: item.product_id,
        quantity: item.quantity,
      })),
      p_notes: params.notes ?? "",
    });

    if (error) {
      this.handleError(error, "No se pudo registrar la venta");
    }
    return data;
  }

  public async addLayawayPayment(params: {
    readonly saleId: string;
    readonly shiftId: string | null;
    readonly staffId: string | null;
    readonly staffName: string;
    readonly amount: number;
    readonly paymentMethod: PaymentMethod;
    readonly notes?: string;
  }): Promise<PosSale> {
    const { data, error } = await this.supabase.rpc(
      "add_layaway_payment_atomic",
      {
        p_sale_id: params.saleId,
        p_shift_id: params.shiftId,
        p_staff_id: params.staffId,
        p_staff_name: params.staffName,
        p_amount: params.amount,
        p_payment_method: params.paymentMethod,
        p_notes: params.notes ?? "",
      }
    );

    if (error) {
      this.handleError(error, "No se pudo registrar el abono");
    }
    return data;
  }

  public async cancelPosSale(params: {
    readonly saleId: string;
    readonly reason: string;
    readonly requestedBy: string;
    readonly authorizedBy: string;
  }): Promise<PosSale> {
    const { data, error } = await this.supabase.rpc("cancel_pos_sale_atomic", {
      p_sale_id: params.saleId,
      p_reason: params.reason,
      p_requested_by: params.requestedBy,
      p_authorized_by: params.authorizedBy,
    });

    if (error) {
      this.handleError(error, "No se pudo cancelar la venta");
    }
    return data;
  }

  // ---------------- SALIDAS DE DINERO Y SERVICIOS ----------------
  public async findCashMovements(): Promise<CashMovement[]> {
    const { data, error } = await this.supabase
      .from("cash_movements")
      .select("*")
      .order("created_at", { ascending: false });

    if (error) {
      return [];
    }
    return data ?? [];
  }

  public async createCashMovement(input: {
    readonly branch_id: string | null;
    readonly shift_id: string | null;
    readonly staff_id: string | null;
    readonly staff_name: string;
    readonly category: CashMovementCategory;
    readonly concept: string;
    readonly amount: number;
    readonly payment_method: PaymentMethod;
    readonly authorized_by: string | null;
    readonly notes?: string;
  }): Promise<CashMovement> {
    const { data, error } = await this.supabase
      .from("cash_movements")
      .insert({
        branch_id: input.branch_id,
        shift_id: input.shift_id,
        staff_id: input.staff_id,
        staff_name: input.staff_name,
        movement_type: "salida",
        category: input.category,
        concept: input.concept.trim(),
        amount: input.amount,
        payment_method: input.payment_method,
        authorized_by: input.authorized_by,
        notes: input.notes?.trim() ?? "",
      })
      .select("*")
      .single();

    if (error) {
      this.handleError(error, "No se pudo registrar la salida de dinero");
    }
    return data;
  }

  // ---------------- AUDITORÍA ANTI-ROBO ----------------
  public async findAuditLogs(): Promise<PosAuditLog[]> {
    const { data, error } = await this.supabase
      .from("pos_audit_logs")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(50);

    if (error) {
      return [];
    }
    return data ?? [];
  }

  public async findShiftEditAuditLogs(): Promise<PosAuditLog[]> {
    const { data, error } = await this.supabase
      .from("pos_audit_logs")
      .select("*")
      .eq("entity_type", "cash_shifts")
      .eq("action", "EDIT_CASH_SHIFT")
      .order("created_at", { ascending: false })
      .limit(200);

    if (error) {
      return [];
    }
    return data ?? [];
  }
}
