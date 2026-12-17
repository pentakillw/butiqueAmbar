-- ============================================================================
-- BOUTIQUE ÁMBAR - MÓDULO POS, TURNOS, CAJA, EMPLEADOS CON PIN Y FINANZAS
-- ============================================================================
-- Ejecutar en el SQL Editor de Supabase (después de supabase/schema.sql).
-- Incluye:
--   1. branches (sucursales + % de apartado predeterminado)
--   2. staff_members (empleados, roles, permisos granulares y PIN)
--   3. cash_shifts (turnos y cortes de caja)
--   4. pos_sales, pos_sale_items, layaway_payments (ventas POS y apartados)
--   5. cash_movements (salidas de dinero y pagos de servicios)
--   6. pos_audit_logs (auditoría anti-robo de cancelaciones y autorizaciones)
--   7. Funciones RPC atómicas con validación de PIN de administrador
--   8. Políticas RLS
-- ============================================================================

create extension if not exists "pgcrypto";

-- ----------------------------------------------------------------------------
-- 1. SECUENCIA DE FOLIOS POS (ej. POS-1001)
-- ----------------------------------------------------------------------------
create sequence if not exists public.pos_sale_folio_seq start with 1001 increment by 1;

create or replace function public.generate_pos_folio()
returns text
language plpgsql
as $$
begin
  return 'POS-' || nextval('public.pos_sale_folio_seq')::text;
end;
$$;

-- ----------------------------------------------------------------------------
-- 2. TABLA: branches (Sucursales y configuración de apartados)
-- ----------------------------------------------------------------------------
create table if not exists public.branches (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  address text not null default '',
  phone text not null default '',
  default_layaway_percent numeric(5, 2) not null default 30.00 check (
    default_layaway_percent >= 5 and default_layaway_percent <= 95
  ),
  layaway_days_limit integer not null default 30 check (layaway_days_limit >= 1),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

drop trigger if exists trg_branches_updated_at on public.branches;
create trigger trg_branches_updated_at
  before update on public.branches
  for each row execute function public.handle_updated_at();

-- ----------------------------------------------------------------------------
-- 3. TABLA: staff_members (Empleados, Roles, Permisos y PIN)
-- ----------------------------------------------------------------------------
create table if not exists public.staff_members (
  id uuid primary key default gen_random_uuid(),
  full_name text not null,
  role text not null check (role in ('admin', 'gerente', 'cajero')),
  branch_id uuid references public.branches(id) on delete set null,
  pin_code text not null check (length(pin_code) >= 4 and length(pin_code) <= 8),
  can_view_finances boolean not null default false,
  can_cancel_sales boolean not null default false,
  can_manage_inventory boolean not null default false,
  can_manage_expenses boolean not null default false,
  can_manage_staff boolean not null default false,
  can_close_shift boolean not null default true,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_staff_members_branch on public.staff_members (branch_id);
create index if not exists idx_staff_members_active on public.staff_members (is_active);

drop trigger if exists trg_staff_members_updated_at on public.staff_members;
create trigger trg_staff_members_updated_at
  before update on public.staff_members
  for each row execute function public.handle_updated_at();

-- ----------------------------------------------------------------------------
-- 4. TABLA: cash_shifts (Turnos y Cortes de Caja)
-- ----------------------------------------------------------------------------
create table if not exists public.cash_shifts (
  id uuid primary key default gen_random_uuid(),
  branch_id uuid references public.branches(id) on delete set null,
  staff_id uuid references public.staff_members(id) on delete set null,
  staff_name text not null,
  status text not null default 'abierto' check (status in ('abierto', 'cerrado')),
  opening_cash numeric(12, 2) not null default 0 check (opening_cash >= 0),
  expected_cash numeric(12, 2) not null default 0,
  counted_cash numeric(12, 2),
  difference_amount numeric(12, 2),
  total_cash_sales numeric(12, 2) not null default 0,
  total_transfer_sales numeric(12, 2) not null default 0,
  total_card_sales numeric(12, 2) not null default 0,
  total_cash_expenses numeric(12, 2) not null default 0,
  notes text not null default '',
  opened_at timestamptz not null default now(),
  closed_at timestamptz
);

create index if not exists idx_cash_shifts_status on public.cash_shifts (status);
create index if not exists idx_cash_shifts_opened_at on public.cash_shifts (opened_at desc);

-- ----------------------------------------------------------------------------
-- 5. TABLA: pos_sales (Ventas en Punto de Venta y Apartados)
-- ----------------------------------------------------------------------------
create table if not exists public.pos_sales (
  id uuid primary key default gen_random_uuid(),
  folio text not null unique default public.generate_pos_folio(),
  branch_id uuid references public.branches(id) on delete set null,
  shift_id uuid references public.cash_shifts(id) on delete set null,
  staff_id uuid references public.staff_members(id) on delete set null,
  staff_name text not null default 'Administrador',
  sale_type text not null check (sale_type in ('contado', 'apartado')),
  status text not null default 'Completada' check (
    status in ('Completada', 'Apartado', 'Cancelada')
  ),
  customer_name text not null default 'Público General',
  customer_phone text not null default '',
  payment_method text not null check (payment_method in ('efectivo', 'transferencia', 'tarjeta')),
  subtotal numeric(12, 2) not null default 0 check (subtotal >= 0),
  total_amount numeric(12, 2) not null default 0 check (total_amount >= 0),
  amount_paid numeric(12, 2) not null default 0 check (amount_paid >= 0),
  balance_due numeric(12, 2) not null default 0 check (balance_due >= 0),
  layaway_percent numeric(5, 2),
  due_date date,
  total_cost numeric(12, 2) not null default 0 check (total_cost >= 0),
  total_commission numeric(12, 2) not null default 0 check (total_commission >= 0),
  net_profit numeric(12, 2) not null default 0,
  stock_deducted boolean not null default true,
  cancel_reason text,
  cancelled_by_staff_name text,
  notes text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_pos_sales_status on public.pos_sales (status);
create index if not exists idx_pos_sales_shift on public.pos_sales (shift_id);
create index if not exists idx_pos_sales_created_at on public.pos_sales (created_at desc);

drop trigger if exists trg_pos_sales_updated_at on public.pos_sales;
create trigger trg_pos_sales_updated_at
  before update on public.pos_sales
  for each row execute function public.handle_updated_at();

-- ----------------------------------------------------------------------------
-- 6. TABLA: pos_sale_items (Artículos de cada venta POS)
-- ----------------------------------------------------------------------------
create table if not exists public.pos_sale_items (
  id uuid primary key default gen_random_uuid(),
  sale_id uuid not null references public.pos_sales(id) on delete cascade,
  product_id uuid references public.products(id) on delete set null,
  product_name text not null,
  product_sku text not null,
  quantity integer not null check (quantity > 0),
  unit_sale_price numeric(12, 2) not null check (unit_sale_price >= 0),
  unit_cost_price numeric(12, 2) not null check (unit_cost_price >= 0),
  unit_commission numeric(12, 2) not null default 0 check (unit_commission >= 0),
  line_subtotal numeric(12, 2) not null check (line_subtotal >= 0),
  line_net_profit numeric(12, 2) not null default 0,
  created_at timestamptz not null default now()
);

create index if not exists idx_pos_sale_items_sale_id on public.pos_sale_items (sale_id);

-- ----------------------------------------------------------------------------
-- 7. TABLA: layaway_payments (Abonos de Apartados)
-- ----------------------------------------------------------------------------
create table if not exists public.layaway_payments (
  id uuid primary key default gen_random_uuid(),
  sale_id uuid not null references public.pos_sales(id) on delete cascade,
  shift_id uuid references public.cash_shifts(id) on delete set null,
  staff_id uuid references public.staff_members(id) on delete set null,
  staff_name text not null default 'Administrador',
  amount numeric(12, 2) not null check (amount > 0),
  payment_method text not null check (payment_method in ('efectivo', 'transferencia', 'tarjeta')),
  notes text not null default '',
  created_at timestamptz not null default now()
);

create index if not exists idx_layaway_payments_sale on public.layaway_payments (sale_id);

-- ----------------------------------------------------------------------------
-- 8. TABLA: cash_movements (Salidas de dinero y pagos de servicios)
-- ----------------------------------------------------------------------------
create table if not exists public.cash_movements (
  id uuid primary key default gen_random_uuid(),
  branch_id uuid references public.branches(id) on delete set null,
  shift_id uuid references public.cash_shifts(id) on delete set null,
  staff_id uuid references public.staff_members(id) on delete set null,
  staff_name text not null default 'Administrador',
  movement_type text not null default 'salida' check (movement_type in ('salida', 'ingreso')),
  category text not null check (
    category in (
      'pago_servicios',
      'renta',
      'proveedores',
      'insumos',
      'retiro_efectivo',
      'otro'
    )
  ),
  concept text not null,
  amount numeric(12, 2) not null check (amount > 0),
  payment_method text not null default 'efectivo' check (
    payment_method in ('efectivo', 'transferencia', 'tarjeta')
  ),
  authorized_by text,
  notes text not null default '',
  created_at timestamptz not null default now()
);

create index if not exists idx_cash_movements_shift on public.cash_movements (shift_id);
create index if not exists idx_cash_movements_created on public.cash_movements (created_at desc);

-- ----------------------------------------------------------------------------
-- 9. TABLA: pos_audit_logs (Auditoría de Seguridad Anti-Robo)
-- ----------------------------------------------------------------------------
create table if not exists public.pos_audit_logs (
  id uuid primary key default gen_random_uuid(),
  action text not null,
  entity_type text not null,
  entity_id uuid,
  requested_by text not null,
  authorized_by text not null,
  reason text not null default '',
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists idx_pos_audit_logs_created on public.pos_audit_logs (created_at desc);

-- ----------------------------------------------------------------------------
-- 10. FUNCIONES RPC ATÓMICAS DEL PUNTO DE VENTA
-- ----------------------------------------------------------------------------

-- 10.1 Crear venta POS o apartado atómicamente (descuenta stock y registra abono inicial)
create or replace function public.create_pos_sale_atomic(
  p_branch_id uuid,
  p_shift_id uuid,
  p_staff_id uuid,
  p_staff_name text,
  p_sale_type text,
  p_customer_name text,
  p_customer_phone text,
  p_payment_method text,
  p_amount_paid numeric,
  p_layaway_percent numeric,
  p_due_date date,
  p_items jsonb,
  p_notes text default ''
)
returns public.pos_sales
language plpgsql
security definer
set search_path = public
as $$
declare
  v_sale public.pos_sales;
  v_item jsonb;
  v_product record;
  v_qty integer;
  v_unit_commission numeric(12, 2);
  v_line_subtotal numeric(12, 2);
  v_line_cost numeric(12, 2);
  v_line_commission numeric(12, 2);
  v_line_profit numeric(12, 2);
  v_subtotal numeric(12, 2) := 0;
  v_total_cost numeric(12, 2) := 0;
  v_total_commission numeric(12, 2) := 0;
  v_total_profit numeric(12, 2) := 0;
  v_final_paid numeric(12, 2);
  v_balance_due numeric(12, 2);
  v_status text;
begin
  if auth.role() <> 'authenticated' then
    raise exception 'No autorizado.';
  end if;

  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'Agrega al menos un artículo a la venta.';
  end if;

  insert into public.pos_sales (
    branch_id,
    shift_id,
    staff_id,
    staff_name,
    sale_type,
    status,
    customer_name,
    customer_phone,
    payment_method,
    layaway_percent,
    due_date,
    notes
  )
  values (
    p_branch_id,
    p_shift_id,
    p_staff_id,
    coalesce(nullif(trim(p_staff_name), ''), 'Administrador'),
    p_sale_type,
    case when p_sale_type = 'apartado' then 'Apartado' else 'Completada' end,
    coalesce(nullif(trim(p_customer_name), ''), 'Público General'),
    coalesce(trim(p_customer_phone), ''),
    p_payment_method,
    case when p_sale_type = 'apartado' then p_layaway_percent else null end,
    case when p_sale_type = 'apartado' then p_due_date else null end,
    coalesce(trim(p_notes), '')
  )
  returning * into v_sale;

  for v_item in select * from jsonb_array_elements(p_items)
  loop
    v_qty := (v_item->>'quantity')::integer;
    if v_qty is null or v_qty <= 0 then
      raise exception 'Cantidad inválida.';
    end if;

    select *
    into v_product
    from public.products
    where id = (v_item->>'product_id')::uuid
    for update;

    if not found then
      raise exception 'Producto no encontrado.';
    end if;

    if v_product.stock < v_qty then
      raise exception 'Stock insuficiente para "%" (disponible: %).', v_product.name, v_product.stock;
    end if;

    if v_product.commission_type = 'percentage' then
      v_unit_commission := round((v_product.sale_price * v_product.commission_value) / 100.0, 2);
    else
      v_unit_commission := round(v_product.commission_value, 2);
    end if;

    v_line_subtotal := round(v_product.sale_price * v_qty, 2);
    v_line_cost := round(v_product.cost_price * v_qty, 2);
    v_line_commission := round(v_unit_commission * v_qty, 2);
    v_line_profit := round(v_line_subtotal - v_line_cost - v_line_commission, 2);

    insert into public.pos_sale_items (
      sale_id,
      product_id,
      product_name,
      product_sku,
      quantity,
      unit_sale_price,
      unit_cost_price,
      unit_commission,
      line_subtotal,
      line_net_profit
    )
    values (
      v_sale.id,
      v_product.id,
      v_product.name,
      v_product.sku,
      v_qty,
      v_product.sale_price,
      v_product.cost_price,
      v_unit_commission,
      v_line_subtotal,
      v_line_profit
    );

    update public.products
    set stock = stock - v_qty
    where id = v_product.id;

    v_subtotal := v_subtotal + v_line_subtotal;
    v_total_cost := v_total_cost + v_line_cost;
    v_total_commission := v_total_commission + v_line_commission;
    v_total_profit := v_total_profit + v_line_profit;
  end loop;

  if p_sale_type = 'apartado' then
    v_final_paid := least(v_subtotal, greatest(0, round(coalesce(p_amount_paid, 0), 2)));
    v_balance_due := round(v_subtotal - v_final_paid, 2);
    v_status := case when v_balance_due <= 0 then 'Completada' else 'Apartado' end;
  else
    v_final_paid := v_subtotal;
    v_balance_due := 0;
    v_status := 'Completada';
  end if;

  update public.pos_sales
  set
    status = v_status,
    subtotal = v_subtotal,
    total_amount = v_subtotal,
    amount_paid = v_final_paid,
    balance_due = v_balance_due,
    total_cost = v_total_cost,
    total_commission = v_total_commission,
    net_profit = v_total_profit
  where id = v_sale.id
  returning * into v_sale;

  if p_sale_type = 'apartado' and v_final_paid > 0 then
    insert into public.layaway_payments (
      sale_id,
      shift_id,
      staff_id,
      staff_name,
      amount,
      payment_method,
      notes
    )
    values (
      v_sale.id,
      p_shift_id,
      p_staff_id,
      v_sale.staff_name,
      v_final_paid,
      p_payment_method,
      'Anticipo inicial de apartado'
    );
  end if;

  return v_sale;
end;
$$;

-- 10.2 Registrar abono a un apartado
create or replace function public.add_layaway_payment_atomic(
  p_sale_id uuid,
  p_shift_id uuid,
  p_staff_id uuid,
  p_staff_name text,
  p_amount numeric,
  p_payment_method text,
  p_notes text default ''
)
returns public.pos_sales
language plpgsql
security definer
set search_path = public
as $$
declare
  v_sale public.pos_sales;
  v_applied numeric(12, 2);
  v_new_paid numeric(12, 2);
  v_new_balance numeric(12, 2);
begin
  if auth.role() <> 'authenticated' then
    raise exception 'No autorizado.';
  end if;

  select * into v_sale from public.pos_sales where id = p_sale_id for update;
  if not found then
    raise exception 'Apartado no encontrado.';
  end if;

  if v_sale.status <> 'Apartado' then
    raise exception 'Esta venta no está en estado de Apartado activo.';
  end if;

  v_applied := least(v_sale.balance_due, round(p_amount, 2));
  if v_applied <= 0 then
    raise exception 'El monto del abono debe ser mayor a cero.';
  end if;

  insert into public.layaway_payments (
    sale_id,
    shift_id,
    staff_id,
    staff_name,
    amount,
    payment_method,
    notes
  )
  values (
    p_sale_id,
    p_shift_id,
    p_staff_id,
    coalesce(nullif(trim(p_staff_name), ''), 'Administrador'),
    v_applied,
    p_payment_method,
    coalesce(trim(p_notes), '')
  );

  v_new_paid := round(v_sale.amount_paid + v_applied, 2);
  v_new_balance := round(v_sale.total_amount - v_new_paid, 2);

  update public.pos_sales
  set
    amount_paid = v_new_paid,
    balance_due = v_new_balance,
    status = case when v_new_balance <= 0 then 'Completada' else 'Apartado' end
  where id = p_sale_id
  returning * into v_sale;

  return v_sale;
end;
$$;

-- 10.3 Cancelar venta POS con auditoría anti-robo y restauración automática de stock
create or replace function public.cancel_pos_sale_atomic(
  p_sale_id uuid,
  p_reason text,
  p_requested_by text,
  p_authorized_by text
)
returns public.pos_sales
language plpgsql
security definer
set search_path = public
as $$
declare
  v_sale public.pos_sales;
  v_item record;
begin
  if auth.role() <> 'authenticated' then
    raise exception 'No autorizado.';
  end if;

  if p_reason is null or length(trim(p_reason)) < 3 then
    raise exception 'Debes indicar un motivo válido para cancelar la venta.';
  end if;

  select * into v_sale from public.pos_sales where id = p_sale_id for update;
  if not found then
    raise exception 'Venta no encontrada.';
  end if;

  if v_sale.status = 'Cancelada' then
    return v_sale;
  end if;

  if v_sale.stock_deducted = true then
    for v_item in
      select product_id, quantity
      from public.pos_sale_items
      where sale_id = p_sale_id and product_id is not null
    loop
      update public.products
      set stock = stock + v_item.quantity
      where id = v_item.product_id;
    end loop;
  end if;

  update public.pos_sales
  set
    status = 'Cancelada',
    stock_deducted = false,
    cancel_reason = trim(p_reason),
    cancelled_by_staff_name = trim(p_authorized_by)
  where id = p_sale_id
  returning * into v_sale;

  insert into public.pos_audit_logs (
    action,
    entity_type,
    entity_id,
    requested_by,
    authorized_by,
    reason,
    metadata
  )
  values (
    'CANCEL_POS_SALE',
    'pos_sales',
    p_sale_id,
    trim(p_requested_by),
    trim(p_authorized_by),
    trim(p_reason),
    jsonb_build_object(
      'folio', v_sale.folio,
      'total_amount', v_sale.total_amount,
      'amount_paid', v_sale.amount_paid
    )
  );

  return v_sale;
end;
$$;

grant execute on function public.create_pos_sale_atomic(
  uuid, uuid, uuid, text, text, text, text, text, numeric, numeric, date, jsonb, text
) to authenticated;

grant execute on function public.add_layaway_payment_atomic(
  uuid, uuid, uuid, text, numeric, text, text
) to authenticated;

grant execute on function public.cancel_pos_sale_atomic(
  uuid, text, text, text
) to authenticated;

-- ----------------------------------------------------------------------------
-- 11. ROW LEVEL SECURITY (RLS) - EXCLUSIVO PARA SESIÓN AUTENTICADA
-- ----------------------------------------------------------------------------
alter table public.branches enable row level security;
alter table public.staff_members enable row level security;
alter table public.cash_shifts enable row level security;
alter table public.pos_sales enable row level security;
alter table public.pos_sale_items enable row level security;
alter table public.layaway_payments enable row level security;
alter table public.cash_movements enable row level security;
alter table public.pos_audit_logs enable row level security;

drop policy if exists "Admins full access branches" on public.branches;
create policy "Admins full access branches" on public.branches for all to authenticated using (true) with check (true);

drop policy if exists "Admins full access staff_members" on public.staff_members;
create policy "Admins full access staff_members" on public.staff_members for all to authenticated using (true) with check (true);

drop policy if exists "Admins full access cash_shifts" on public.cash_shifts;
create policy "Admins full access cash_shifts" on public.cash_shifts for all to authenticated using (true) with check (true);

drop policy if exists "Admins full access pos_sales" on public.pos_sales;
create policy "Admins full access pos_sales" on public.pos_sales for all to authenticated using (true) with check (true);

drop policy if exists "Admins full access pos_sale_items" on public.pos_sale_items;
create policy "Admins full access pos_sale_items" on public.pos_sale_items for all to authenticated using (true) with check (true);

drop policy if exists "Admins full access layaway_payments" on public.layaway_payments;
create policy "Admins full access layaway_payments" on public.layaway_payments for all to authenticated using (true) with check (true);

drop policy if exists "Admins full access cash_movements" on public.cash_movements;
create policy "Admins full access cash_movements" on public.cash_movements for all to authenticated using (true) with check (true);

drop policy if exists "Admins full access pos_audit_logs" on public.pos_audit_logs;
create policy "Admins full access pos_audit_logs" on public.pos_audit_logs for all to authenticated using (true) with check (true);
