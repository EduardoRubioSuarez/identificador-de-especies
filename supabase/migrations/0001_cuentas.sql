-- Fase 2: perfiles, roles y máximo 3 sesiones activas.
-- Ejecutar una vez en Supabase: SQL Editor > New query > pegar > Run.

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text not null,
  full_name text not null default '',
  role text not null default 'usuario' check (role in ('admin', 'profesor', 'usuario')),
  created_at timestamptz not null default now()
);

-- El perfil se crea solo al registrarse. Desde el registro nunca se puede obtener el rol admin.
create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, email, full_name, role)
  values (
    new.id,
    new.email,
    left(coalesce(new.raw_user_meta_data ->> 'full_name', ''), 120),
    case when new.raw_user_meta_data ->> 'role' = 'profesor' then 'profesor' else 'usuario' end
  );
  return new;
end $$;

create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

create function public.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role = 'admin')
$$;

alter table public.profiles enable row level security;
revoke all on public.profiles from anon, authenticated;
grant select on public.profiles to authenticated;
grant update (full_name) on public.profiles to authenticated; -- el rol y el correo no se pueden cambiar

create policy "ver el propio perfil o ser admin" on public.profiles
  for select to authenticated using (id = auth.uid() or public.is_admin());
create policy "editar el propio nombre" on public.profiles
  for update to authenticated using (id = auth.uid()) with check (id = auth.uid());

-- Último uso de cada sesión, para cerrar la que lleve más tiempo sin usarse.
create table public.session_activity (
  session_id uuid primary key references auth.sessions (id) on delete cascade,
  last_seen timestamptz not null default now()
);
alter table public.session_activity enable row level security; -- sin políticas: solo las funciones de abajo
revoke all on public.session_activity from anon, authenticated;

-- ¿La sesión del token actual sigue abierta? (La usará el contenido protegido en la fase 3.)
create function public.session_is_active() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from auth.sessions
    where id = (auth.jwt() ->> 'session_id')::uuid and user_id = auth.uid()
  )
$$;

-- Marca la sesión actual como usada y cierra las que sobren de 3. Devuelve false si la actual ya fue cerrada.
create function public.touch_session() returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  current_session uuid := (auth.jwt() ->> 'session_id')::uuid;
begin
  if not public.session_is_active() then
    return false;
  end if;

  insert into public.session_activity (session_id) values (current_session)
  on conflict (session_id) do update set last_seen = now();

  delete from auth.sessions where id in (
    select s.id from auth.sessions s
    left join public.session_activity a on a.session_id = s.id
    where s.user_id = auth.uid() and s.id <> current_session
    order by coalesce(a.last_seen, s.created_at) desc
    offset 2 -- la actual más otras 2
  );
  return true;
end $$;

revoke execute on function public.handle_new_user() from public, anon, authenticated;
revoke execute on function public.is_admin(), public.session_is_active(), public.touch_session() from public, anon;
grant execute on function public.is_admin(), public.session_is_active(), public.touch_session() to authenticated;

-- Para nombrar al primer administrador (después de que se registre), ejecutar aparte:
-- update public.profiles set role = 'admin' where email = 'correo@ejemplo.com';
