-- ============================================================================
-- BOUTIQUE ÁMBAR - SOPORTE OPCIONAL EN BD PARA COBROS RÁPIDOS (MONTO LIBRE)
-- ============================================================================
-- NOTA: El módulo de Cobro Rápido y Asociación Posterior funciona desde el primer
-- minuto con el esquema existente (sin requerir correr este script antes de abrir),
-- ya que `pos_sale_items.product_id` y `pos_order_items.product_id` ya admiten NULL.
--
-- Este script es OPCIONAL y solo agrega un índice parcial rápido para consultar
-- conceptos pendientes por asociar (`product_id IS NULL`).
-- ============================================================================

create index if not exists idx_pos_sale_items_unlinked
  on public.pos_sale_items (sale_id)
  where product_id is null;

create index if not exists idx_pos_order_items_unlinked
  on public.pos_order_items (order_id)
  where product_id is null;
