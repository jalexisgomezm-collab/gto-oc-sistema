-- Agente de Compras: conexión del buzón logistica@gtoperu.com (Microsoft 365 / Graph)
-- 07/12/2026. Guarda el token de actualización (delegado) en una tabla privada.
-- Nadie con la llave publicable (anon/authenticated) puede leerla; solo se escribe
-- con la función ms_guardar_conexion, que exige un usuario de Compras/Administrador.

create table if not exists public.ms_conexion (
  id smallint primary key default 1 check (id = 1),
  cuenta text not null,
  refresh_token text not null,
  conectado_por uuid,
  actualizado timestamptz not null default now()
);

alter table public.ms_conexion enable row level security;
revoke all on public.ms_conexion from anon, authenticated;

create or replace function public.ms_guardar_conexion(p_cuenta text, p_refresh text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_ok boolean;
begin
  select coalesce(p.es_compras, false) or p.rol in ('admin', 'usuario', 'compras')
    into v_ok
  from public.mi_perfil() p
  limit 1;

  if not coalesce(v_ok, false) then
    raise exception 'Sin permiso para conectar el correo';
  end if;
  if lower(p_cuenta) <> 'logistica@gtoperu.com' then
    raise exception 'Solo se puede conectar logistica@gtoperu.com';
  end if;

  insert into public.ms_conexion (id, cuenta, refresh_token, conectado_por, actualizado)
  values (1, lower(p_cuenta), p_refresh, auth.uid(), now())
  on conflict (id) do update
    set cuenta = excluded.cuenta,
        refresh_token = excluded.refresh_token,
        conectado_por = excluded.conectado_por,
        actualizado = now();
end;
$$;

revoke all on function public.ms_guardar_conexion(text, text) from public, anon;
grant execute on function public.ms_guardar_conexion(text, text) to authenticated;

-- Estado visible (sin el token) para mostrar en la app
create or replace function public.ms_estado_conexion()
returns table (cuenta text, actualizado timestamptz)
language sql
security definer
set search_path = public
as $$
  select cuenta, actualizado from public.ms_conexion where id = 1;
$$;

revoke all on function public.ms_estado_conexion() from public, anon;
grant execute on function public.ms_estado_conexion() to authenticated;
