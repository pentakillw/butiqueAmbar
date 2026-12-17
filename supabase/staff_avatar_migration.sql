-- ============================================================================
-- BOUTIQUE ÁMBAR - FOTO DE PERFIL PARA EMPLEADOS Y BUCKET DE AVATARES
-- ============================================================================
-- Ejecutar en el SQL Editor de Supabase.
-- ============================================================================

alter table public.staff_members
  add column if not exists avatar_url text;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'avatars',
  'avatars',
  true,
  3145728,
  array['image/jpeg', 'image/png', 'image/webp', 'image/avif']
)
on conflict (id) do nothing;

drop policy if exists "Public read access for avatars bucket" on storage.objects;
create policy "Public read access for avatars bucket"
  on storage.objects for select
  to public
  using (bucket_id = 'avatars');

drop policy if exists "Admin manage avatars bucket" on storage.objects;
create policy "Admin manage avatars bucket"
  on storage.objects for all
  to authenticated
  using (bucket_id = 'avatars')
  with check (bucket_id = 'avatars');
