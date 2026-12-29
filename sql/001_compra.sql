-- Lista de la compra compartida.
-- Nadie lee las tablas directamente. Cada móvil cambia la contraseña común por una llave larga
-- (compra_entra) y con ella lee y escribe (compra_sync).
create extension if not exists pgcrypto with schema extensions;
create schema if not exists compra;
revoke all on schema compra from public;

create table compra.casas (
  id uuid primary key default gen_random_uuid(),
  contrasena_hash text,
  alta_hash text unique, -- enlace de un solo uso para poner la contraseña
  rev bigint not null default 0,
  creada timestamptz not null default now()
);

create table compra.accesos (
  clave_hash text primary key,
  casa uuid not null references compra.casas(id) on delete cascade,
  creado timestamptz not null default now()
);
create index accesos_casa on compra.accesos (casa);
create table compra.fallos (momento timestamptz not null default now());

create table compra.docs (
  casa uuid not null references compra.casas(id) on delete cascade,
  tipo text not null check (tipo in ('item','codigo','seccion','ajuste')),
  id text not null check (length(id) between 1 and 120),
  data jsonb not null default '{}'::jsonb check (pg_column_size(data) < 4000),
  borrado boolean not null default false,
  rev bigint not null,
  cambiado timestamptz not null default now(),
  primary key (casa, tipo, id)
);
create index docs_casa_rev on compra.docs (casa, rev);
alter table compra.casas enable row level security;
alter table compra.docs enable row level security;
alter table compra.accesos enable row level security;
alter table compra.fallos enable row level security;

create function compra.huella(t text) returns text language sql immutable set search_path = ''
  as $$ select encode(sha256(convert_to(t, 'UTF8')), 'hex') $$;

create function compra.nuevo_acceso(p_casa uuid) returns text language plpgsql set search_path = '' as $$
declare v text := encode(extensions.gen_random_bytes(24), 'hex');
begin
  insert into compra.accesos (clave_hash, casa) values (compra.huella(v), p_casa);
  return v;
end $$;

-- Devuelve el resultado en vez de lanzar error: un error desharía la cuenta de fallos.
create function public.compra_entra(contrasena text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_casa uuid;
begin
  perform pg_advisory_xact_lock(7203301);
  delete from compra.fallos where momento < now() - interval '1 hour';
  if (select count(*) from compra.fallos) >= 10 then
    return jsonb_build_object('ok', false, 'motivo', 'espera');
  end if;
  select k.id into v_casa from compra.casas k
    where k.contrasena_hash is not null and length(contrasena) between 8 and 72
      and k.contrasena_hash = extensions.crypt(contrasena, k.contrasena_hash) limit 1;
  if v_casa is null then
    insert into compra.fallos default values;
    return jsonb_build_object('ok', false, 'motivo', 'mal');
  end if;
  return jsonb_build_object('ok', true, 'clave', compra.nuevo_acceso(v_casa));
end $$;

-- Pone la contraseña con el enlace de alta, lo gasta y echa a los móviles que hubiera dentro.
create function public.compra_alta(alta text, contrasena text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_casa uuid;
begin
  if contrasena is null or length(contrasena) < 8 or octet_length(contrasena) > 72 then
    return jsonb_build_object('ok', false, 'motivo', 'corta');
  end if;
  update compra.casas k set alta_hash = null,
      contrasena_hash = extensions.crypt(contrasena, extensions.gen_salt('bf', 10))
    where k.alta_hash = compra.huella(alta) returning k.id into v_casa;
  if v_casa is null then return jsonb_build_object('ok', false, 'motivo', 'gastado'); end if;
  delete from compra.accesos a where a.casa = v_casa;
  return jsonb_build_object('ok', true, 'clave', compra.nuevo_acceso(v_casa));
end $$;

create function public.compra_sync(clave text, desde bigint default 0, cambios jsonb default '[]'::jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_casa uuid;
  v_rev bigint;
  c jsonb;
  v_docs jsonb;
begin
  if clave is null or length(clave) < 20 then
    raise exception 'clave no valida' using errcode = '28000';
  end if;
  if jsonb_typeof(cambios) <> 'array' or jsonb_array_length(cambios) > 200 then
    raise exception 'cambios no validos' using errcode = '22023';
  end if;

  -- Solo se bloquea la casa cuando hay algo que escribir. Asi las revisiones salen en orden.
  if jsonb_array_length(cambios) > 0 then
    select k.id, k.rev into v_casa, v_rev from compra.casas k
      where k.id = (select a.casa from compra.accesos a where a.clave_hash = compra.huella(clave)) for update;
  else
    select k.id, k.rev into v_casa, v_rev from compra.casas k
      where k.id = (select a.casa from compra.accesos a where a.clave_hash = compra.huella(clave));
  end if;
  if v_casa is null then
    raise exception 'clave no valida' using errcode = '28000';
  end if;

  if jsonb_array_length(cambios) > 0 then
    -- Limpieza: lo borrado hace mas de 90 dias.
    delete from compra.docs d
      where d.casa = v_casa and d.borrado and d.cambiado < now() - interval '90 days';
    if (select count(*) from compra.docs d where d.casa = v_casa) > 10000 then
      raise exception 'lista llena' using errcode = '54000';
    end if;
    for c in select value from jsonb_array_elements(cambios) loop
      v_rev := v_rev + 1;
      insert into compra.docs as d (casa, tipo, id, data, borrado, rev)
        values (v_casa, c->>'tipo', c->>'id', coalesce(c->'data', '{}'::jsonb),
                coalesce((c->>'borrado')::boolean, false), v_rev)
      on conflict (casa, tipo, id) do update set
        data = excluded.data,
        -- Un producto quitado no resucita porque el otro movil lo edite tarde.
        borrado = case when d.tipo = 'item' then d.borrado or excluded.borrado else excluded.borrado end,
        rev = excluded.rev,
        cambiado = now();
    end loop;
    update compra.casas set rev = v_rev where id = v_casa;
  end if;

  select coalesce(jsonb_agg(jsonb_build_object(
      'tipo', d.tipo, 'id', d.id, 'data', d.data, 'borrado', d.borrado) order by d.rev), '[]'::jsonb)
    into v_docs
    from compra.docs d where d.casa = v_casa and d.rev > coalesce(desde, 0);
  return jsonb_build_object('rev', v_rev, 'docs', v_docs);
end $$;

revoke all on function public.compra_sync(text, bigint, jsonb) from public;
grant execute on function public.compra_sync(text, bigint, jsonb) to anon;
revoke all on function public.compra_entra(text), public.compra_alta(text, text) from public, authenticated;
grant execute on function public.compra_entra(text), public.compra_alta(text, text) to anon;
revoke all on function public.compra_sync(text, bigint, jsonb) from authenticated;
