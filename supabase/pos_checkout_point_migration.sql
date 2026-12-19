-- ============================================================================
-- BOUTIQUE ÁMBAR - MÓDULO POS CHECKOUT UNIFICADO + MERCADO PAGO POINT SMART 2
-- ============================================================================
-- Ejecutar en el SQL Editor de Supabase después de schema.sql y pos_finance_migration.sql.
--
-- Nota de arquitectura:
--   El proyecto ya cuenta con `public.orders` y `public.order_items` para pedidos
--   de la tienda web (folios AMB-xxxx). Para no romper el storefront ni `/admin/pedidos`,
--   este módulo crea las tablas unificadas de POS Checkout:
--     1. `pos_orders`            (órdenes POS con ciclo de pago seguro: pending_payment -> paid)
--     2. `pos_order_items`       (detalle con SKU, talla, color, precio y descuento por línea)
--     3. `payments`              (pagos individuales o mixtos: cash, transfer, point_api, manual_terminal)
--     4. `inventory_movements`   (kardex atómico de salidas/entradas/reservas de stock)
--     5. `point_devices`         (registro de terminales Mercado Pago Point Smart 2)
--     6. `reconciliation_alerts` (alertas de conciliación por pagos tardíos o duplicados)
--   Además agrega columnas opcionales `size` y `color` a `public.products`.
-- ============================================================================

create extension if not exists "pgcrypto";

-- ----------------------------------------------------------------------------
-- 1. EXTENSIÓN NO DESTRUCTIVA DE `products` (Talla y Color para POS Boutique)
-- ----------------------------------------------------------------------------
alter table public.products
  add column if not exists size text,
  add column if not exists color text;

-- ----------------------------------------------------------------------------
-- 2. SECUENCIA DE FOLIOS UNIFICADOS DE TICKET POS (ej. TKT-1001)
-- ----------------------------------------------------------------------------
create sequence if not exists public.pos_ticket_folio_seq start with 1001 increment by 1;

create or replace function public.generate_pos_ticket_folio()
returns text
language plpgsql
as $$
begin
  return 'TKT-' || nextval('public.pos_ticket_folio_seq')::text;
end;
$$;

-- ----------------------------------------------------------------------------
-- 3. TABLA: point_devices (Terminales Mercado Pago Point Smart 2 por Caja)
-- ----------------------------------------------------------------------------
create table if not exists public.point_devices (
  id uuid primary key default gen_random_uuid(),
  branch_id uuid references public.branches(id) on delete set null,
  label text not null,
  mp_device_id text not null unique,
  mp_store_id text,
  mp_pos_external_id text,
  operating_mode text not null default 'PDV' check (operating_mode in ('PDV', 'STANDALONE')),
  is_active boolean not null default true,
  last_health_check_at timestamptz,
  last_health_status text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

drop trigger if exists trg_point_devices_updated_at on public.point_devices;
create trigger trg_point_devices_updated_at
  before update on public.point_devices
  for each row execute function public.handle_updated_at();

-- ----------------------------------------------------------------------------
-- 4. TABLA: pos_orders (Órdenes POS - Fuente Única de Verdad del Checkout)
-- ----------------------------------------------------------------------------
create table if not exists public.pos_orders (
  id uuid primary key default gen_random_uuid(),
  folio text not null unique default public.generate_pos_ticket_folio(),
  branch_id uuid references public.branches(id) on delete set null,
  shift_id uuid references public.cash_shifts(id) on delete set null,
  staff_id uuid references public.staff_members(id) on delete set null,
  staff_name text not null default 'Cajero',
  customer_name text not null default 'Público General',
  customer_phone text not null default '',
  status text not null default 'pending_payment' check (
    status in (
      'draft',
      'pending_payment',
      'paid',
      'partially_paid',
      'cancelled',
      'refunded'
    )
  ),
  payment_mode text not null default 'cash' check (
    payment_mode in ('cash', 'point_api', 'transfer', 'manual_terminal', 'mixed')
  ),
  subtotal numeric(12, 2) not null default 0 check (subtotal >= 0),
  discount_total numeric(12, 2) not null default 0 check (discount_total >= 0),
  total_amount numeric(12, 2) not null default 0 check (total_amount >= 0),
  amount_paid numeric(12, 2) not null default 0 check (amount_paid >= 0),
  change_given numeric(12, 2) not null default 0 check (change_given >= 0),
  stock_deducted boolean not null default false,
  stock_deducted_at timestamptz,
  active_point_intent_id text,
  active_point_device_id text,
  exchange_policy text not null default 'Cambios físicos dentro de 15 días con ticket y prenda sin uso ni alteraciones. No hay devoluciones en efectivo.',
  notes text not null default '',
  paid_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_pos_orders_status on public.pos_orders (status);
create index if not exists idx_pos_orders_created_at on public.pos_orders (created_at desc);
create index if not exists idx_pos_orders_active_intent on public.pos_orders (active_point_intent_id)
  where active_point_intent_id is not null;

drop trigger if exists trg_pos_orders_updated_at on public.pos_orders;
create trigger trg_pos_orders_updated_at
  before update on public.pos_orders
  for each row execute function public.handle_updated_at();

-- ----------------------------------------------------------------------------
-- 5. TABLA: pos_order_items (Artículos de la Orden POS con Talla/Color/SKU)
-- ----------------------------------------------------------------------------
create table if not exists public.pos_order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.pos_orders(id) on delete cascade,
  product_id uuid references public.products(id) on delete set null,
  product_sku text not null,
  product_name text not null,
  product_size text,
  product_color text,
  quantity integer not null check (quantity > 0),
  unit_price numeric(12, 2) not null check (unit_price >= 0),
  unit_cost numeric(12, 2) not null default 0 check (unit_cost >= 0),
  discount_amount numeric(12, 2) not null default 0 check (discount_amount >= 0),
  line_subtotal numeric(12, 2) not null check (line_subtotal >= 0),
  line_total numeric(12, 2) not null check (line_total >= 0),
  created_at timestamptz not null default now()
);

create index if not exists idx_pos_order_items_order_id on public.pos_order_items (order_id);
create index if not exists idx_pos_order_items_product_id on public.pos_order_items (product_id);

-- ----------------------------------------------------------------------------
-- 6. TABLA: payments (Pagos / Intentos Point / Efectivo / Transferencia / Manual)
-- ----------------------------------------------------------------------------
create table if not exists public.payments (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.pos_orders(id) on delete cascade,
  method text not null check (
    method in ('cash', 'transfer', 'point_api', 'manual_terminal')
  ),
  channel text not null default 'pos_app' check (
    channel in ('pos_app', 'mp_point_api', 'manual_contingency')
  ),
  status text not null default 'pending' check (
    status in (
      'pending',
      'processing',
      'approved',
      'rejected',
      'cancelled',
      'timeout',
      'late_approval',
      'refunded'
    )
  ),
  amount numeric(12, 2) not null check (amount > 0),
  cash_received numeric(12, 2),
  change_given numeric(12, 2),
  idempotency_key text unique,
  point_device_id text,
  external_intent_id text,
  external_payment_id text,
  external_reference text,
  authorization_code text,
  card_last4 text,
  transfer_reference text,
  provider_mode text not null default 'MOCK' check (
    provider_mode in ('MOCK', 'SANDBOX', 'PRODUCTION', 'MANUAL')
  ),
  failure_reason text,
  raw_provider_payload jsonb not null default '{}'::jsonb,
  confirmed_at timestamptz,
  cancelled_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_payments_order_id on public.payments (order_id);
create index if not exists idx_payments_status on public.payments (status);
create index if not exists idx_payments_external_intent on public.payments (external_intent_id)
  where external_intent_id is not null;
create index if not exists idx_payments_external_payment on public.payments (external_payment_id)
  where external_payment_id is not null;
create index if not exists idx_payments_created_at on public.payments (created_at desc);

drop trigger if exists trg_payments_updated_at on public.payments;
create trigger trg_payments_updated_at
  before update on public.payments
  for each row execute function public.handle_updated_at();

-- ----------------------------------------------------------------------------
-- 7. TABLA: inventory_movements (Kardex Atómico de Inventario)
-- ----------------------------------------------------------------------------
create table if not exists public.inventory_movements (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products(id) on delete cascade,
  order_id uuid references public.pos_orders(id) on delete set null,
  movement_type text not null check (
    movement_type in ('sale_deduction', 'sale_reversal', 'manual_adjustment', 'purchase_in')
  ),
  quantity_delta integer not null,
  stock_before integer not null,
  stock_after integer not null,
  reason text not null default '',
  staff_name text not null default 'Sistema',
  created_at timestamptz not null default now()
);

create index if not exists idx_inventory_movements_product on public.inventory_movements (product_id);
create index if not exists idx_inventory_movements_order on public.inventory_movements (order_id);
create index if not exists idx_inventory_movements_created on public.inventory_movements (created_at desc);

-- ----------------------------------------------------------------------------
-- 8. TABLA: reconciliation_alerts (Protección contra Doble Cobro / Late Approval)
-- ----------------------------------------------------------------------------
create table if not exists public.reconciliation_alerts (
  id uuid primary key default gen_random_uuid(),
  order_id uuid references public.pos_orders(id) on delete set null,
  payment_id uuid references public.payments(id) on delete set null,
  alert_type text not null check (
    alert_type in (
      'late_approval_after_cancel',
      'duplicate_payment_detected',
      'amount_mismatch',
      'manual_contingency_review'
    )
  ),
  severity text not null default 'high' check (severity in ('low', 'medium', 'high', 'critical')),
  status text not null default 'open' check (status in ('open', 'investigating', 'resolved', 'refunded')),
  external_intent_id text,
  external_payment_id text,
  amount numeric(12, 2) not null default 0,
  message text not null,
  resolution_notes text not null default '',
  resolved_by text,
  resolved_at timestamptz,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_reconciliation_alerts_status on public.reconciliation_alerts (status);
create index if not exists idx_reconciliation_alerts_order on public.reconciliation_alerts (order_id);
create index if not exists idx_reconciliation_alerts_created on public.reconciliation_alerts (created_at desc);

drop trigger if exists trg_reconciliation_alerts_updated_at on public.reconciliation_alerts;
create trigger trg_reconciliation_alerts_updated_at
  before update on public.reconciliation_alerts
  for each row execute function public.handle_updated_at();

-- ----------------------------------------------------------------------------
-- 9. FUNCIONES RPC ATÓMICAS (TRANSACCIÓN BD + PROTECCIÓN CONTRA DOBLE DESCUENTO)
-- ----------------------------------------------------------------------------

-- 9.1 Crear orden interna `pending_payment` SIN descontar stock aún
--     (valida precios y disponibilidad actual en servidor desde `products`).
create or replace function public.create_pos_order_pending(
  p_branch_id uuid,
  p_shift_id uuid,
  p_staff_id uuid,
  p_staff_name text,
  p_customer_name text,
  p_customer_phone text,
  p_payment_mode text,
  p_global_discount numeric,
  p_notes text,
  p_items jsonb
)
returns public.pos_orders
language plpgsql
security definer
set search_path = public
as $$
declare
  v_order public.pos_orders;
  v_item jsonb;
  v_product record;
  v_qty integer;
  v_item_discount numeric(12, 2);
  v_line_subtotal numeric(12, 2);
  v_line_total numeric(12, 2);
  v_subtotal numeric(12, 2) := 0;
  v_item_discounts_sum numeric(12, 2) := 0;
  v_global_discount numeric(12, 2) := greatest(0, round(coalesce(p_global_discount, 0), 2));
  v_total_discount numeric(12, 2) := 0;
  v_total numeric(12, 2) := 0;
begin
  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'La orden debe contener al menos un producto.';
  end if;

  insert into public.pos_orders (
    branch_id,
    shift_id,
    staff_id,
    staff_name,
    customer_name,
    customer_phone,
    status,
    payment_mode,
    notes
  )
  values (
    p_branch_id,
    p_shift_id,
    p_staff_id,
    coalesce(nullif(trim(p_staff_name), ''), 'Cajero'),
    coalesce(nullif(trim(p_customer_name), ''), 'Público General'),
    coalesce(trim(p_customer_phone), ''),
    'pending_payment',
    coalesce(nullif(trim(p_payment_mode), ''), 'cash'),
    coalesce(trim(p_notes), '')
  )
  returning * into v_order;

  for v_item in select * from jsonb_array_elements(p_items)
  loop
    v_qty := (v_item->>'quantity')::integer;
    if v_qty is null or v_qty <= 0 then
      raise exception 'Cantidad inválida en la orden.';
    end if;

    select *
    into v_product
    from public.products
    where id = (v_item->>'product_id')::uuid
      and is_active = true;

    if not found then
      raise exception 'Producto no encontrado o inactivo.';
    end if;

    if v_product.stock < v_qty then
      raise exception 'Stock insuficiente para "%" (disponible: %).', v_product.name, v_product.stock;
    end if;

    v_line_subtotal := round(v_product.sale_price * v_qty, 2);
    v_item_discount := least(
      v_line_subtotal,
      greatest(0, round(coalesce((v_item->>'discount_amount')::numeric, 0), 2))
    );
    v_line_total := round(v_line_subtotal - v_item_discount, 2);

    insert into public.pos_order_items (
      order_id,
      product_id,
      product_sku,
      product_name,
      product_size,
      product_color,
      quantity,
      unit_price,
      unit_cost,
      discount_amount,
      line_subtotal,
      line_total
    )
    values (
      v_order.id,
      v_product.id,
      v_product.sku,
      v_product.name,
      coalesce(nullif(trim(v_item->>'size'), ''), v_product.size),
      coalesce(nullif(trim(v_item->>'color'), ''), v_product.color),
      v_qty,
      v_product.sale_price,
      v_product.cost_price,
      v_item_discount,
      v_line_subtotal,
      v_line_total
    );

    v_subtotal := v_subtotal + v_line_subtotal;
    v_item_discounts_sum := v_item_discounts_sum + v_item_discount;
  end loop;

  v_total_discount := least(v_subtotal, round(v_item_discounts_sum + v_global_discount, 2));
  v_total := round(greatest(0, v_subtotal - v_total_discount), 2);

  update public.pos_orders
  set
    subtotal = v_subtotal,
    discount_total = v_total_discount,
    total_amount = v_total
  where id = v_order.id
  returning * into v_order;

  return v_order;
end;
$$;

-- 9.2 Finalizar orden como `paid` y descontar stock de forma ATÓMICA e IDEMPOTENTE.
--     Si `stock_deducted` ya es true, NO vuelve a descontar stock (protección anti-doble-descuento).
create or replace function public.finalize_pos_order_paid_atomic(
  p_order_id uuid,
  p_payment_mode text default null,
  p_amount_paid numeric default null,
  p_change_given numeric default 0,
  p_staff_name text default 'Sistema'
)
returns public.pos_orders
language plpgsql
security definer
set search_path = public
as $$
declare
  v_order public.pos_orders;
  v_item record;
  v_product record;
  v_stock_before integer;
  v_stock_after integer;
begin
  select *
  into v_order
  from public.pos_orders
  where id = p_order_id
  for update;

  if not found then
    raise exception 'Orden POS no encontrada.';
  end if;

  -- Idempotencia estricta: si ya se descontó el stock y está pagada, regresar sin duplicar
  if v_order.status = 'paid' and v_order.stock_deducted = true then
    return v_order;
  end if;

  if v_order.stock_deducted = false then
    for v_item in
      select *
      from public.pos_order_items
      where order_id = p_order_id and product_id is not null
    loop
      select *
      into v_product
      from public.products
      where id = v_item.product_id
      for update;

      if not found then
        raise exception 'Producto "%" ya no existe en catálogo.', v_item.product_name;
      end if;

      if v_product.stock < v_item.quantity then
        raise exception 'Stock insuficiente al confirmar "%" (disponible: %, requerido: %).',
          v_product.name, v_product.stock, v_item.quantity;
      end if;

      v_stock_before := v_product.stock;
      v_stock_after := v_product.stock - v_item.quantity;

      update public.products
      set stock = v_stock_after
      where id = v_product.id;

      insert into public.inventory_movements (
        product_id,
        order_id,
        movement_type,
        quantity_delta,
        stock_before,
        stock_after,
        reason,
        staff_name
      )
      values (
        v_product.id,
        p_order_id,
        'sale_deduction',
        -v_item.quantity,
        v_stock_before,
        v_stock_after,
        'Venta POS confirmada ' || v_order.folio,
        coalesce(nullif(trim(p_staff_name), ''), v_order.staff_name)
      );
    end loop;
  end if;

  update public.pos_orders
  set
    status = 'paid',
    payment_mode = coalesce(nullif(trim(p_payment_mode), ''), v_order.payment_mode),
    amount_paid = coalesce(p_amount_paid, v_order.total_amount),
    change_given = greatest(0, round(coalesce(p_change_given, 0), 2)),
    stock_deducted = true,
    stock_deducted_at = coalesce(v_order.stock_deducted_at, now()),
    active_point_intent_id = null,
    paid_at = coalesce(v_order.paid_at, now())
  where id = p_order_id
  returning * into v_order;

  return v_order;
end;
$$;

-- Permisos de ejecución para service_role y authenticated
grant execute on function public.create_pos_order_pending(
  uuid, uuid, uuid, text, text, text, text, numeric, text, jsonb
) to authenticated, service_role;

grant execute on function public.finalize_pos_order_paid_atomic(
  uuid, text, numeric, numeric, text
) to authenticated, service_role;

-- ----------------------------------------------------------------------------
-- 10. ROW LEVEL SECURITY (RLS)
-- ----------------------------------------------------------------------------
alter table public.point_devices enable row level security;
alter table public.pos_orders enable row level security;
alter table public.pos_order_items enable row level security;
alter table public.payments enable row level security;
alter table public.inventory_movements enable row level security;
alter table public.reconciliation_alerts enable row level security;

drop policy if exists "Admins full access point_devices" on public.point_devices;
create policy "Admins full access point_devices" on public.point_devices
  for all to authenticated using (true) with check (true);

drop policy if exists "Admins full access pos_orders" on public.pos_orders;
create policy "Admins full access pos_orders" on public.pos_orders
  for all to authenticated using (true) with check (true);

drop policy if exists "Admins full access pos_order_items" on public.pos_order_items;
create policy "Admins full access pos_order_items" on public.pos_order_items
  for all to authenticated using (true) with check (true);

drop policy if exists "Admins full access payments" on public.payments;
create policy "Admins full access payments" on public.payments
  for all to authenticated using (true) with check (true);

drop policy if exists "Admins full access inventory_movements" on public.inventory_movements;
create policy "Admins full access inventory_movements" on public.inventory_movements
  for all to authenticated using (true) with check (true);

drop policy if exists "Admins full access reconciliation_alerts" on public.reconciliation_alerts;
create policy "Admins full access reconciliation_alerts" on public.reconciliation_alerts
  for all to authenticated using (true) with check (true);
