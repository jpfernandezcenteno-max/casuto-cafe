-- Casuto · base de datos de la carta (pegar una vez en Supabase → SQL Editor → Run)

-- La carta completa vive en una sola fila (id = 1) como JSON.
create table if not exists public.casuto_menu (
  id int primary key check (id = 1),
  data jsonb not null,
  updated_at timestamptz not null default now()
);

-- Seguridad: sin políticas = nadie puede leer ni escribir desde el navegador.
-- Solo el servidor del sitio, con la clave secreta, accede a la tabla.
alter table public.casuto_menu enable row level security;

-- Fotos de los productos: bucket público (cualquiera las ve), solo el servidor sube.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('productos', 'productos', true, 4194304, array['image/webp', 'image/jpeg', 'image/png'])
on conflict (id) do nothing;
