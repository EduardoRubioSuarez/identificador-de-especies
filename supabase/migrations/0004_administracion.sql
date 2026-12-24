-- Fase 5: gestión de cuentas, licencias a mano, publicación de contenido y bitácora. Ejecutar después de 0003.

create function public.admin_accounts(search text) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  perform public.require_admin();
  return (
    select coalesce(jsonb_agg(a order by a.email), '[]'::jsonb) from (
      select p.id, p.full_name, p.email, p.role,
        (select coalesce(jsonb_agg(jsonb_build_object(
                  'id', g.id, 'extension', g.extension_id, 'expires_at', g.expires_at) order by g.expires_at), '[]')
           from public.grants g
           where g.user_id = p.id and g.revoked_at is null and g.expires_at > now()) as grants
      from public.profiles p
      where trim(search) = '' or strpos(lower(p.email || ' ' || p.full_name), lower(trim(search))) > 0
      order by p.email limit 50
    ) a
  );
end $$;

create function public.admin_set_role(account uuid, new_role text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.require_admin();
  if account = auth.uid() then raise exception 'cuenta_propia'; end if;
  update public.profiles set role = new_role where id = account; -- la tabla solo admite roles válidos
  insert into public.audit_log (user_id, action, detail)
    values (auth.uid(), 'cambiar_rol', jsonb_build_object('cuenta', account, 'rol', new_role));
end $$;

-- Activación a mano: 6 meses; si ya tiene la extensión, se suman a partir de su vencimiento.
create function public.admin_grant(account uuid, extension text) returns void
language plpgsql security definer set search_path = '' as $$
declare since timestamptz;
begin
  perform public.require_admin();
  select greatest(now(), max(expires_at)) into since from public.grants
    where user_id = account and extension_id = extension and revoked_at is null;
  insert into public.grants (user_id, extension_id, origin, expires_at)
    values (account, extension, 'compra', coalesce(since, now()) + interval '6 months');
  insert into public.audit_log (user_id, action, detail)
    values (auth.uid(), 'dar_licencia', jsonb_build_object('cuenta', account, 'extension', extension));
end $$;

create function public.admin_revoke_grant(grant_id bigint) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.require_admin();
  update public.grants set revoked_at = now() where id = grant_id;
  insert into public.audit_log (user_id, action, detail)
    values (auth.uid(), 'quitar_licencia', jsonb_build_object('licencia', grant_id));
end $$;

-- Publica una versión nueva. La aplicación valida el árbol antes; aquí solo la forma general.
create function public.admin_publish(extension text, content jsonb) returns int
language plpgsql security definer set search_path = '' as $$
declare next_version int;
begin
  perform public.require_admin();
  if jsonb_typeof(content -> 'keys') is distinct from 'array'
     or jsonb_typeof(content -> 'taxa') is distinct from 'array' then
    raise exception 'contenido_invalido';
  end if;
  perform 1 from public.extensions where id = extension for update; -- una publicación a la vez
  if not found then raise exception 'extension_no_existe'; end if;
  select coalesce(max(version), 0) + 1 into next_version from public.content_versions where extension_id = extension;
  insert into public.content_versions (extension_id, version, status, data, published_at)
    values (extension, next_version, 'publicada', content, now());
  insert into public.audit_log (user_id, action, detail)
    values (auth.uid(), 'publicar', jsonb_build_object('extension', extension, 'version', next_version));
  return next_version;
end $$;

create function public.admin_versions(extension text) returns table (version int, published_at timestamptz)
language plpgsql security definer set search_path = '' as $$
begin
  perform public.require_admin();
  return query select v.version, v.published_at from public.content_versions v
    where v.extension_id = extension and v.status = 'publicada' order by v.version desc limit 20;
end $$;

-- Volver a una versión anterior la publica de nuevo como la más reciente: no se borra nada.
create function public.admin_restore(extension text, old_version int) returns int
language plpgsql security definer set search_path = '' as $$
declare content jsonb;
begin
  perform public.require_admin();
  select data into content from public.content_versions v
    where v.extension_id = extension and v.version = old_version;
  if content is null then raise exception 'version_no_existe'; end if;
  return public.admin_publish(extension, content);
end $$;

create function public.admin_log() returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  perform public.require_admin();
  return (
    select coalesce(jsonb_agg(l order by l.id desc), '[]'::jsonb) from (
      select a.id, a.at, p.email as who, a.action, g.name as group_name
      from public.audit_log a
      left join public.profiles p on p.id = a.user_id
      left join public.packages g on g.id = a.package_id
      order by a.id desc limit 100
    ) l
  );
end $$;

revoke execute on function public.admin_accounts(text), public.admin_set_role(uuid, text),
  public.admin_grant(uuid, text), public.admin_revoke_grant(bigint), public.admin_publish(text, jsonb),
  public.admin_versions(text), public.admin_restore(text, int), public.admin_log() from public, anon;
grant execute on function public.admin_accounts(text), public.admin_set_role(uuid, text),
  public.admin_grant(uuid, text), public.admin_revoke_grant(bigint), public.admin_publish(text, jsonb),
  public.admin_versions(text), public.admin_restore(text, int), public.admin_log() to authenticated;
