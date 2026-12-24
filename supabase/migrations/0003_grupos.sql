-- Fase 4: grupos, códigos de acceso y licencias de grupo. Ejecutar después de 0002, en SQL Editor.
-- El acceso de un integrante se calcula a partir del grupo: quitarlo, cambiar extensiones o renovar
-- surte efecto sin reescribir nada, y lo que cada quien compró (tabla grants) nunca se modifica.

create table public.packages (
  id bigint generated always as identity primary key,
  teacher_id uuid references public.profiles (id) on delete set null, -- puede no haber (códigos de prueba)
  name text not null check (length(name) between 1 and 120),
  origin text not null check (origin in ('paddle', 'externo', 'prueba')),
  seats int not null check (seats between 1 and 10000),
  extra_accounts int not null default 0 check (extra_accounts >= 0), -- ampliación del tope por el admin
  code text not null unique,
  group_discount int not null default 30 check (group_discount between 0 and 100),
  extra_discount int not null default 20 check (extra_discount between 0 and 100),
  purchased_at timestamptz not null default now(),
  expires_at timestamptz not null
);

create table public.package_extensions (
  package_id bigint not null references public.packages (id) on delete cascade,
  extension_id text not null references public.extensions (id) on delete cascade,
  primary key (package_id, extension_id)
);

create table public.members (
  package_id bigint not null references public.packages (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  status text not null default 'activo' check (status in ('activo', 'quitado', 'reiniciado')),
  counted boolean not null default true, -- cuenta para el tope de reemplazos del periodo
  joined_at timestamptz not null default now(),
  primary key (package_id, user_id)
);

create table public.redeem_failures (user_id uuid not null, at timestamptz not null default now());
create index redeem_failures_user on public.redeem_failures (user_id, at);

create table public.audit_log (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  user_id uuid,
  action text not null,
  package_id bigint,
  detail jsonb
);

-- Las tablas nuevas solo se tocan a través de las funciones de abajo.
alter table public.packages enable row level security;
alter table public.package_extensions enable row level security;
alter table public.members enable row level security;
alter table public.redeem_failures enable row level security;
alter table public.audit_log enable row level security;
revoke all on public.packages, public.package_extensions, public.members, public.redeem_failures, public.audit_log
  from anon, authenticated;

-- Acceso: compra propia, integrante de un grupo vigente, profesor del grupo o administrador.
create function public.access_until(who uuid, extension text) returns timestamptz
language sql stable security definer set search_path = '' as $$
  select max(expires_at) from (
    select expires_at from public.grants
      where user_id = who and extension_id = extension and revoked_at is null and starts_at <= now()
    union all
    select p.expires_at from public.packages p
      join public.package_extensions e on e.package_id = p.id and e.extension_id = extension
      where p.teacher_id = who
    union all
    select p.expires_at from public.members m
      join public.packages p on p.id = m.package_id
      join public.package_extensions e on e.package_id = p.id and e.extension_id = extension
      where m.user_id = who and m.status = 'activo'
  ) t where expires_at > now()
$$;

create or replace function public.has_access(extension text) returns boolean
language sql stable security definer set search_path = '' as $$
  select public.session_is_active() and (public.is_admin() or public.access_until(auth.uid(), extension) is not null)
$$;

create function public.my_access() returns table (extension_id text, name text, expires_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select e.id, e.name, public.access_until(auth.uid(), e.id) from public.extensions e
  where public.session_is_active() and public.access_until(auth.uid(), e.id) is not null
  order by e.name
$$;

create function public.new_code() returns text language sql volatile set search_path = '' as $$
  select upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 10))
$$;

create function public.require_admin() returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if not (public.session_is_active() and public.is_admin()) then raise exception 'sin_permiso'; end if;
end $$;

-- Bloquea el grupo y comprueba que quien llama sea su profesor o un administrador.
create function public.require_manager(package bigint) returns public.packages
language plpgsql security definer set search_path = '' as $$
declare p public.packages;
begin
  select * into p from public.packages where id = package for update;
  if not found or not public.session_is_active()
     or not (public.is_admin() or coalesce(p.teacher_id = auth.uid(), false)) then
    raise exception 'sin_permiso';
  end if;
  return p;
end $$;

-- Devuelve un resultado en texto (no lanza error) para que los intentos fallidos queden registrados.
create function public.redeem_code(input text) returns text
language plpgsql security definer set search_path = '' as $$
declare
  p public.packages;
  m public.members;
  me uuid := auth.uid();
begin
  if not public.session_is_active() then raise exception 'sin_permiso'; end if;
  if (select count(*) from public.redeem_failures where user_id = me and at > now() - interval '1 hour') >= 10 then
    return 'demasiados_intentos';
  end if;

  -- El bloqueo de la fila evita que dos canjes a la vez superen los lugares.
  select * into p from public.packages where code = upper(trim(input)) for update;
  if not found then
    insert into public.redeem_failures (user_id) values (me);
    return 'codigo_invalido';
  end if;
  if p.expires_at <= now() then return 'vencido'; end if;
  if p.teacher_id = me then return 'propio'; end if;

  select * into m from public.members where package_id = p.id and user_id = me;
  if m.status = 'activo' then return 'ya_canjeado'; end if;
  if m.status = 'quitado' then return 'quitado'; end if;
  if (select count(*) from public.members where package_id = p.id and status = 'activo') >= p.seats then
    return 'sin_lugares';
  end if;
  -- Tope de reemplazos: cuentas distintas = lugares + 20 %. Quien ya contaba no vuelve a contar.
  if not coalesce(m.counted, false)
     and (select count(*) from public.members where package_id = p.id and counted)
         >= p.seats + p.seats / 5 + p.extra_accounts then
    return 'tope';
  end if;

  insert into public.members (package_id, user_id) values (p.id, me)
  on conflict (package_id, user_id) do update set status = 'activo', counted = true, joined_at = now();
  insert into public.audit_log (user_id, action, package_id) values (me, 'canje', p.id);
  return 'ok';
end $$;

create function public.set_member(package bigint, member uuid, active boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare p public.packages := public.require_manager(package);
begin
  if active and (select count(*) from public.members where package_id = p.id and status = 'activo') >= p.seats then
    raise exception 'sin_lugares';
  end if;
  update public.members set status = case when active then 'activo' else 'quitado' end
    where package_id = p.id and user_id = member and (not active or status = 'quitado');
  insert into public.audit_log (user_id, action, package_id, detail)
    values (auth.uid(), case when active then 'restaurar' else 'quitar' end, p.id, jsonb_build_object('cuenta', member));
end $$;

create function public.regenerate_code(package bigint) returns text
language plpgsql security definer set search_path = '' as $$
declare
  p public.packages := public.require_manager(package);
  next_code text := public.new_code();
begin
  update public.packages set code = next_code where id = p.id;
  insert into public.audit_log (user_id, action, package_id) values (auth.uid(), 'codigo_nuevo', p.id);
  return next_code;
end $$;

-- Reinicia la lista: todos deben volver a ingresar el código, que cambia. La vigencia no cambia.
create function public.reset_members(package bigint) returns text
language plpgsql security definer set search_path = '' as $$
declare p public.packages := public.require_manager(package);
begin
  update public.members set status = 'reiniciado' where package_id = p.id and status = 'activo';
  insert into public.audit_log (user_id, action, package_id) values (auth.uid(), 'reiniciar', p.id);
  return public.regenerate_code(p.id);
end $$;

create function public.set_package_extensions(package bigint, extensions text[]) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.require_admin();
  if coalesce(cardinality(extensions), 0) = 0 then raise exception 'sin_extensiones'; end if;
  delete from public.package_extensions where package_id = package;
  insert into public.package_extensions select package, x from unnest(extensions) x group by x;
end $$;

-- Grupos pagados por fuera y códigos de prueba: sin mínimo de integrantes, 6 meses.
create function public.admin_create_group(
  group_name text, teacher_email text, seat_count int, extensions text[], kind text
) returns text
language plpgsql security definer set search_path = '' as $$
declare
  teacher uuid;
  new_id bigint;
  next_code text := public.new_code();
begin
  perform public.require_admin();
  if kind not in ('externo', 'prueba') then raise exception 'tipo_invalido'; end if;
  if nullif(trim(teacher_email), '') is not null then
    select id into teacher from public.profiles where lower(email) = lower(trim(teacher_email));
    if teacher is null then raise exception 'profesor_no_existe'; end if;
    update public.profiles set role = 'profesor' where id = teacher and role = 'usuario';
  elsif kind = 'externo' then
    raise exception 'profesor_no_existe';
  end if;

  insert into public.packages (teacher_id, name, origin, seats, code, expires_at)
    values (teacher, group_name, kind, seat_count, next_code, now() + interval '6 months')
    returning id into new_id;
  perform public.set_package_extensions(new_id, extensions);
  insert into public.audit_log (user_id, action, package_id) values (auth.uid(), 'crear_grupo', new_id);
  return next_code;
end $$;

create function public.admin_update_group(
  package bigint, seat_count int, extensions text[], discount int, discount_extra int, accounts_extra int
) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.require_admin();
  perform public.require_manager(package);
  if (select count(*) from public.members m where m.package_id = package and m.status = 'activo') > seat_count then
    raise exception 'hay_mas_integrantes';
  end if;
  update public.packages set seats = seat_count, group_discount = discount, extra_discount = discount_extra,
    extra_accounts = accounts_extra where id = package;
  perform public.set_package_extensions(package, extensions);
  insert into public.audit_log (user_id, action, package_id, detail) values (auth.uid(), 'ajustar_grupo', package,
    jsonb_build_object('lugares', seat_count, 'extensiones', extensions, 'descuento', discount,
                       'descuento_extra', discount_extra, 'cuentas_extra', accounts_extra));
end $$;

-- Suma 6 meses a la fecha anterior. Un grupo vencido se pierde: hay que crear otro.
create function public.admin_renew_group(package bigint) returns void
language plpgsql security definer set search_path = '' as $$
declare p public.packages;
begin
  perform public.require_admin();
  p := public.require_manager(package);
  if p.expires_at <= now() then raise exception 'grupo_vencido'; end if;
  update public.packages set expires_at = expires_at + interval '6 months' where id = p.id;
  update public.members set counted = (status = 'activo') where package_id = p.id; -- se reinicia el tope
  insert into public.audit_log (user_id, action, package_id) values (auth.uid(), 'renovar', p.id);
end $$;

-- Grupos que administra quien llama (todos, si es administrador). Precio base provisional: 100 MXN.
create function public.my_groups() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(g order by g.expires_at, g.id), '[]'::jsonb) from (
    select p.id, p.name, p.origin, p.seats, p.code, p.expires_at, p.group_discount, p.extra_discount,
      p.extra_accounts, t.email as teacher_email,
      p.seats + p.seats / 5 + p.extra_accounts as account_limit,
      (select count(*) from public.members m where m.package_id = p.id and m.counted) as accounts_used,
      (select coalesce(jsonb_agg(e.extension_id order by e.extension_id), '[]')
         from public.package_extensions e where e.package_id = p.id) as extensions,
      (select coalesce(jsonb_agg(jsonb_build_object(
                'id', u.id, 'name', u.full_name, 'email', u.email, 'status', m.status) order by u.full_name), '[]')
         from public.members m join public.profiles u on u.id = m.user_id
         where m.package_id = p.id and m.status <> 'reiniciado') as members,
      p.seats * (
        100 * (100 - p.group_discount) / 100.0
        + 100 * (100 - p.extra_discount) / 100.0
          * greatest((select count(*) from public.package_extensions e where e.package_id = p.id) - 1, 0)
      ) as amount
    from public.packages p left join public.profiles t on t.id = p.teacher_id
    where public.session_is_active() and (public.is_admin() or p.teacher_id = auth.uid())
  ) g
$$;

revoke execute on all functions in schema public from public, anon;
revoke execute on function public.access_until(uuid, text), public.new_code(), public.require_admin(),
  public.require_manager(bigint), public.handle_new_user() from authenticated;
grant execute on function public.is_admin(), public.session_is_active(), public.touch_session(),
  public.has_access(text), public.my_access(), public.redeem_code(text), public.set_member(bigint, uuid, boolean),
  public.regenerate_code(bigint), public.reset_members(bigint), public.set_package_extensions(bigint, text[]),
  public.admin_create_group(text, text, int, text[], text),
  public.admin_update_group(bigint, int, text[], int, int, int), public.admin_renew_group(bigint),
  public.my_groups()
  to authenticated;
