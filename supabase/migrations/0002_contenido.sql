-- Fase 3: contenido protegido. Ejecutar después de 0001, en SQL Editor.

create table public.extensions (
  id text primary key check (id ~ '^[a-z0-9-]+$'),
  name text not null
);

-- Cada publicación es una versión nueva; la aplicación usa la publicada más reciente.
create table public.content_versions (
  id bigint generated always as identity primary key,
  extension_id text not null references public.extensions (id) on delete cascade,
  version int not null,
  status text not null default 'borrador' check (status in ('borrador', 'publicada')),
  data jsonb not null, -- { "keys": [...], "taxa": [...] }
  published_at timestamptz,
  unique (extension_id, version)
);

-- Qué extensiones puede abrir cada usuario y hasta cuándo.
create table public.grants (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  extension_id text not null references public.extensions (id) on delete cascade,
  origin text not null check (origin in ('compra', 'paquete')),
  starts_at timestamptz not null default now(),
  expires_at timestamptz not null,
  revoked_at timestamptz
);
create index grants_user on public.grants (user_id, extension_id);

create function public.has_access(extension text) returns boolean
language sql stable security definer set search_path = '' as $$
  select public.session_is_active() and (
    public.is_admin() or exists (
      select 1 from public.grants
      where user_id = auth.uid() and extension_id = extension
        and revoked_at is null and starts_at <= now() and expires_at > now()
    )
  )
$$;
revoke execute on function public.has_access(text) from public, anon;
grant execute on function public.has_access(text) to authenticated;

alter table public.extensions enable row level security;
alter table public.content_versions enable row level security;
alter table public.grants enable row level security;
revoke all on public.extensions, public.content_versions, public.grants from anon, authenticated;
grant select on public.extensions, public.content_versions, public.grants to authenticated;

create policy "lista de extensiones" on public.extensions for select to authenticated using (true);
create policy "contenido publicado con licencia" on public.content_versions
  for select to authenticated using (status = 'publicada' and public.has_access(extension_id));
create policy "ver las propias licencias" on public.grants
  for select to authenticated using (user_id = auth.uid() or public.is_admin());

-- Imágenes: depósito privado, una carpeta por extensión (cangrejos/…).
insert into storage.buckets (id, name, public) values ('extensiones', 'extensiones', false);
create policy "imagenes con licencia" on storage.objects
  for select to authenticated
  using (bucket_id = 'extensiones' and public.has_access((storage.foldername(name))[1]));

insert into public.extensions (id, name) values ('cangrejos', 'Cangrejos');
