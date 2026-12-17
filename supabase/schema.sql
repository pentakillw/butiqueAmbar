-- ============================================================================
-- BOUTIQUE ÁMBAR - ESQUEMA COMPLETO DE SUPABASE (POSTGRESQL + RLS + STORAGE)
-- ============================================================================
-- Ejecutar completo en el SQL Editor de Supabase.
-- Incluye:
--   1. Tablas: products, inventory_purchases, campaigns, orders, order_items
--   2. Secuencia de folios únicos (AMB-1001, AMB-1002, ...)
--   3. Triggers de updated_at
--   4. Funciones RPC atómicas (creación de pedidos, cambio de estado con
--      restauración de stock y registro de compras con costo promedio)
--   5. Políticas de Row Level Security (RLS)
--   6. Buckets de Storage (products y campaigns) y sus políticas
-- ============================================================================

create extension if not exists "pgcrypto";

-- ----------------------------------------------------------------------------
-- 1. FUNCIÓN UTILITARIA PARA TIMESTAMPS
-- ----------------------------------------------------------------------------
create or replace function public.handle_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ----------------------------------------------------------------------------
-- 2. SECUENCIA PARA FOLIOS DE PEDIDOS (ej. AMB-1001)
-- ----------------------------------------------------------------------------
create sequence if not exists public.order_folio_seq start with 1001 increment by 1;

create or replace function public.generate_order_folio()
returns text
language plpgsql
as $$
begin
  return 'AMB-' || nextval('public.order_folio_seq')::text;
end;
$$;

-- ----------------------------------------------------------------------------
-- 3. TABLA: products (Catálogo + Costos + Comisiones + Stock)
-- ----------------------------------------------------------------------------
create table if not exists public.products (
  id uuid primary key default gen_random_uuid(),
  sku text not null unique,
  name text not null,
  description text not null default '',
  category text not null check (category in ('ropa', 'joyeria', 'perfumes', 'accesorios')),
  image_url text,
  cost_price numeric(12, 2) not null check (cost_price >= 0),
  sale_price numeric(12, 2) not null check (sale_price >= 0),
  commission_type text not null default 'percentage' check (commission_type in ('percentage', 'fixed')),
  commission_value numeric(12, 2) not null default 0 check (commission_value >= 0),
  stock integer not null default 0 check (stock >= 0),
  promo_badge text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_products_category on public.products (category);
create index if not exists idx_products_is_active on public.products (is_active);
create index if not exists idx_products_name on public.products (name);

drop trigger if exists trg_products_updated_at on public.products;
create trigger trg_products_updated_at
  before update on public.products
  for each row execute function public.handle_updated_at();

-- ----------------------------------------------------------------------------
-- 4. TABLA: inventory_purchases (Registro de Compras / Inversión de Mercancía)
-- ----------------------------------------------------------------------------
create table if not exists public.inventory_purchases (
  id uuid primary key default gen_random_uuid(),
  supplier_name text not null,
  purchase_date date not null default current_date,
  total_amount numeric(12, 2) not null check (total_amount >= 0),
  quantity integer check (quantity is null or quantity > 0),
  unit_cost numeric(12, 2) check (unit_cost is null or unit_cost >= 0),
  product_id uuid references public.products(id) on delete set null,
  notes text not null default '',
  created_at timestamptz not null default now()
);

create index if not exists idx_inventory_purchases_date on public.inventory_purchases (purchase_date desc);
create index if not exists idx_inventory_purchases_product on public.inventory_purchases (product_id);

-- ----------------------------------------------------------------------------
-- 5. TABLA: campaigns (Carrusel Dinámico de Campañas y Promociones)
-- ----------------------------------------------------------------------------
create table if not exists public.campaigns (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  subtitle text not null default '',
  description text not null default '',
  discount_label text not null default '',
  image_url text not null,
  target_category text check (
    target_category is null or target_category in ('ropa', 'joyeria', 'perfumes', 'accesorios')
  ),
  is_active boolean not null default true,
  display_order integer not null default 0,
  starts_at timestamptz,
  ends_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_campaigns_active_order on public.campaigns (is_active, display_order asc);

drop trigger if exists trg_campaigns_updated_at on public.campaigns;
create trigger trg_campaigns_updated_at
  before update on public.campaigns
  for each row execute function public.handle_updated_at();

-- ----------------------------------------------------------------------------
-- 6. TABLA: orders (Pedidos de Clientes + Snapshot Financiero)
-- ----------------------------------------------------------------------------
create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  folio text not null unique default public.generate_order_folio(),
  customer_name text not null,
  customer_email text not null,
  customer_phone text not null,
  shipping_method text not null check (shipping_method in ('punto_de_venta', 'domicilio')),
  shipping_zone text check (
    shipping_zone is null or shipping_zone in ('Cuautitlán', 'Cuautitlán Izcalli')
  ),
  shipping_address text,
  shipping_references text,
  payment_method text not null check (payment_method in ('efectivo', 'transferencia', 'tarjeta')),
  status text not null default 'Pendiente' check (
    status in ('Pendiente', 'Confirmado', 'Entregado', 'Cancelado')
  ),
  subtotal numeric(12, 2) not null check (subtotal >= 0),
  shipping_cost numeric(12, 2) not null default 0 check (shipping_cost >= 0),
  total_amount numeric(12, 2) not null check (total_amount >= 0),
  total_cost numeric(12, 2) not null default 0 check (total_cost >= 0),
  total_commission numeric(12, 2) not null default 0 check (total_commission >= 0),
  net_profit numeric(12, 2) not null default 0,
  stock_deducted boolean not null default true,
  notes text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint chk_shipping_address_required check (
    shipping_method = 'punto_de_venta'
    or (
      shipping_method = 'domicilio'
      and shipping_zone is not null
      and shipping_address is not null
      and length(trim(shipping_address)) > 0
    )
  )
);

create index if not exists idx_orders_status on public.orders (status);
create index if not exists idx_orders_created_at on public.orders (created_at desc);

drop trigger if exists trg_orders_updated_at on public.orders;
create trigger trg_orders_updated_at
  before update on public.orders
  for each row execute function public.handle_updated_at();

-- ----------------------------------------------------------------------------
-- 7. TABLA: order_items (Detalle de Artículos por Pedido)
-- ----------------------------------------------------------------------------
create table if not exists public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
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

create index if not exists idx_order_items_order_id on public.order_items (order_id);
create index if not exists idx_order_items_product_id on public.order_items (product_id);

-- ----------------------------------------------------------------------------
-- 8. FUNCIONES RPC ATÓMICAS (INTEGRIDAD TRANSACCIONAL Y SEGURIDAD)
-- ----------------------------------------------------------------------------

-- 8.1 Crear pedido desde el sitio público (valida stock, calcula montos en servidor y descuenta stock)
create or replace function public.create_order_with_items(
  p_customer_name text,
  p_customer_email text,
  p_customer_phone text,
  p_shipping_method text,
  p_shipping_zone text,
  p_shipping_address text,
  p_shipping_references text,
  p_payment_method text,
  p_items jsonb,
  p_notes text default ''
)
returns table (
  order_id uuid,
  folio text,
  total_amount numeric
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_order_id uuid;
  v_folio text;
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
begin
  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'El pedido debe contener al menos un artículo.';
  end if;

  if p_shipping_method = 'domicilio' then
    if p_shipping_zone not in ('Cuautitlán', 'Cuautitlán Izcalli') then
      raise exception 'Cobertura de envío exclusiva para Cuautitlán y Cuautitlán Izcalli.';
    end if;
    if p_shipping_address is null or length(trim(p_shipping_address)) < 5 then
      raise exception 'La dirección completa es obligatoria para envío a domicilio.';
    end if;
  end if;

  insert into public.orders (
    customer_name,
    customer_email,
    customer_phone,
    shipping_method,
    shipping_zone,
    shipping_address,
    shipping_references,
    payment_method,
    status,
    subtotal,
    shipping_cost,
    total_amount,
    total_cost,
    total_commission,
    net_profit,
    stock_deducted,
    notes
  )
  values (
    trim(p_customer_name),
    lower(trim(p_customer_email)),
    trim(p_customer_phone),
    p_shipping_method,
    case when p_shipping_method = 'domicilio' then p_shipping_zone else null end,
    case when p_shipping_method = 'domicilio' then trim(p_shipping_address) else null end,
    case when p_shipping_method = 'domicilio' then nullif(trim(coalesce(p_shipping_references, '')), '') else null end,
    p_payment_method,
    'Pendiente',
    0,
    0,
    0,
    0,
    0,
    0,
    true,
    coalesce(trim(p_notes), '')
  )
  returning id, orders.folio into v_order_id, v_folio;

  for v_item in select * from jsonb_array_elements(p_items)
  loop
    v_qty := (v_item->>'quantity')::integer;
    if v_qty is null or v_qty <= 0 then
      raise exception 'Cantidad inválida en el pedido.';
    end if;

    select *
    into v_product
    from public.products
    where id = (v_item->>'product_id')::uuid
      and is_active = true
    for update;

    if not found then
      raise exception 'Uno de los productos seleccionados ya no está disponible.';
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

    insert into public.order_items (
      order_id,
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
      v_order_id,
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

  update public.orders
  set
    subtotal = v_subtotal,
    total_amount = v_subtotal,
    total_cost = v_total_cost,
    total_commission = v_total_commission,
    net_profit = v_total_profit
  where id = v_order_id;

  return query select v_order_id, v_folio, v_subtotal;
end;
$$;

-- 8.2 Actualizar estado de pedido (restaura stock automáticamente al cancelar)
create or replace function public.update_order_status(
  p_order_id uuid,
  p_new_status text
)
returns public.orders
language plpgsql
security definer
set search_path = public
as $$
declare
  v_order public.orders;
  v_item record;
  v_product record;
begin
  if auth.role() <> 'authenticated' then
    raise exception 'No autorizado.';
  end if;

  if p_new_status not in ('Pendiente', 'Confirmado', 'Entregado', 'Cancelado') then
    raise exception 'Estado de pedido inválido.';
  end if;

  select *
  into v_order
  from public.orders
  where id = p_order_id
  for update;

  if not found then
    raise exception 'Pedido no encontrado.';
  end if;

  -- Si se cancela y el stock estaba descontado, restaurarlo
  if p_new_status = 'Cancelado' and v_order.stock_deducted = true then
    for v_item in
      select product_id, quantity
      from public.order_items
      where order_id = p_order_id and product_id is not null
    loop
      update public.products
      set stock = stock + v_item.quantity
      where id = v_item.product_id;
    end loop;

    update public.orders
    set status = p_new_status, stock_deducted = false
    where id = p_order_id
    returning * into v_order;

    return v_order;
  end if;

  -- Si se reactiva desde Cancelado, volver a descontar stock verificando disponibilidad
  if v_order.status = 'Cancelado' and p_new_status <> 'Cancelado' and v_order.stock_deducted = false then
    for v_item in
      select product_id, quantity, product_name
      from public.order_items
      where order_id = p_order_id and product_id is not null
    loop
      select * into v_product from public.products where id = v_item.product_id for update;
      if found then
        if v_product.stock < v_item.quantity then
          raise exception 'Stock insuficiente para reactivar el pedido (producto: %).', v_item.product_name;
        end if;
        update public.products
        set stock = stock - v_item.quantity
        where id = v_item.product_id;
      end if;
    end loop;

    update public.orders
    set status = p_new_status, stock_deducted = true
    where id = p_order_id
    returning * into v_order;

    return v_order;
  end if;

  update public.orders
  set status = p_new_status
  where id = p_order_id
  returning * into v_order;

  return v_order;
end;
$$;

-- 8.3 Registrar compra de mercancía (opcionalmente incrementa stock y actualiza costo promedio ponderado)
create or replace function public.register_inventory_purchase(
  p_supplier_name text,
  p_purchase_date date,
  p_total_amount numeric,
  p_quantity integer default null,
  p_product_id uuid default null,
  p_notes text default ''
)
returns public.inventory_purchases
language plpgsql
security definer
set search_path = public
as $$
declare
  v_purchase public.inventory_purchases;
  v_product public.products;
  v_unit_cost numeric(12, 2);
  v_new_stock integer;
  v_new_avg_cost numeric(12, 2);
begin
  if auth.role() <> 'authenticated' then
    raise exception 'No autorizado.';
  end if;

  if p_quantity is not null and p_quantity > 0 then
    v_unit_cost := round(p_total_amount / p_quantity, 2);
  else
    v_unit_cost := null;
  end if;

  insert into public.inventory_purchases (
    supplier_name,
    purchase_date,
    total_amount,
    quantity,
    unit_cost,
    product_id,
    notes
  )
  values (
    trim(p_supplier_name),
    coalesce(p_purchase_date, current_date),
    round(p_total_amount, 2),
    p_quantity,
    v_unit_cost,
    p_product_id,
    coalesce(trim(p_notes), '')
  )
  returning * into v_purchase;

  if p_product_id is not null and p_quantity is not null and p_quantity > 0 then
    select * into v_product from public.products where id = p_product_id for update;
    if found then
      v_new_stock := v_product.stock + p_quantity;
      v_new_avg_cost := round(
        ((v_product.stock * v_product.cost_price) + p_total_amount) / v_new_stock,
        2
      );

      update public.products
      set
        stock = v_new_stock,
        cost_price = v_new_avg_cost
      where id = p_product_id;
    end if;
  end if;

  return v_purchase;
end;
$$;

-- Permisos de ejecución de funciones RPC
grant execute on function public.create_order_with_items(
  text, text, text, text, text, text, text, text, jsonb, text
) to anon, authenticated;

grant execute on function public.update_order_status(uuid, text) to authenticated;
grant execute on function public.register_inventory_purchase(
  text, date, numeric, integer, uuid, text
) to authenticated;

-- ----------------------------------------------------------------------------
-- 9. ROW LEVEL SECURITY (RLS)
-- ----------------------------------------------------------------------------
alter table public.products enable row level security;
alter table public.inventory_purchases enable row level security;
alter table public.campaigns enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;

-- PRODUCTS: Lectura pública de activos; CRUD completo solo para administradores autenticados
drop policy if exists "Public can view active products" on public.products;
create policy "Public can view active products"
  on public.products for select
  to anon
  using (is_active = true);

drop policy if exists "Admins have full access to products" on public.products;
create policy "Admins have full access to products"
  on public.products for all
  to authenticated
  using (true)
  with check (true);

-- INVENTORY_PURCHASES: Exclusivo para administradores autenticados
drop policy if exists "Admins have full access to inventory_purchases" on public.inventory_purchases;
create policy "Admins have full access to inventory_purchases"
  on public.inventory_purchases for all
  to authenticated
  using (true)
  with check (true);

-- CAMPAIGNS: Lectura pública de campañas activas; CRUD completo solo para administradores autenticados
drop policy if exists "Public can view active campaigns" on public.campaigns;
create policy "Public can view active campaigns"
  on public.campaigns for select
  to anon
  using (
    is_active = true
    and (starts_at is null or starts_at <= now())
    and (ends_at is null or ends_at >= now())
  );

drop policy if exists "Admins have full access to campaigns" on public.campaigns;
create policy "Admins have full access to campaigns"
  on public.campaigns for all
  to authenticated
  using (true)
  with check (true);

-- ORDERS & ORDER_ITEMS: Exclusivo para administradores autenticados
-- (Los clientes públicos crean pedidos de forma segura a través de la función RPC create_order_with_items)
drop policy if exists "Admins have full access to orders" on public.orders;
create policy "Admins have full access to orders"
  on public.orders for all
  to authenticated
  using (true)
  with check (true);

drop policy if exists "Admins have full access to order_items" on public.order_items;
create policy "Admins have full access to order_items"
  on public.order_items for all
  to authenticated
  using (true)
  with check (true);

-- ----------------------------------------------------------------------------
-- 10. STORAGE BUCKETS (products y campaigns)
-- ----------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  (
    'products',
    'products',
    true,
    5242880,
    array['image/jpeg', 'image/png', 'image/webp', 'image/avif']
  ),
  (
    'campaigns',
    'campaigns',
    true,
    8388608,
    array['image/jpeg', 'image/png', 'image/webp', 'image/avif']
  )
on conflict (id) do nothing;

-- Políticas de Storage: lectura pública y escritura solo para administradores autenticados
drop policy if exists "Public read access for products bucket" on storage.objects;
create policy "Public read access for products bucket"
  on storage.objects for select
  to public
  using (bucket_id = 'products');

drop policy if exists "Admin manage products bucket" on storage.objects;
create policy "Admin manage products bucket"
  on storage.objects for all
  to authenticated
  using (bucket_id = 'products')
  with check (bucket_id = 'products');

drop policy if exists "Public read access for campaigns bucket" on storage.objects;
create policy "Public read access for campaigns bucket"
  on storage.objects for select
  to public
  using (bucket_id = 'campaigns');

drop policy if exists "Admin manage campaigns bucket" on storage.objects;
create policy "Admin manage campaigns bucket"
  on storage.objects for all
  to authenticated
  using (bucket_id = 'campaigns')
  with check (bucket_id = 'campaigns');
