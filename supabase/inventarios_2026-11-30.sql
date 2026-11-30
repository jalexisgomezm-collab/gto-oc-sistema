-- =====================================================================
-- Inventarios GTO (30/11/2026)
--  1) Catálogo de productos con código único PRD-00001 (sin clasificación en el código)
--  2) Inventario de almacén: ubicaciones UBI-0001, stock por ubicación y movimientos
--  3) Inventario patrimonial: áreas U1–U24, activos PAT-00001 (uno por unidad física)
-- Todos los códigos caben en una etiqueta RFID UHF de 96 bits (EPC = código en ASCII, en hex,
-- completado con ceros a 24 caracteres). Ej.: PRD-00001 -> 5052442D3030303031000000
-- =====================================================================

-- ---------- EPC (RFID) ----------
create or replace function public.epc_de_codigo(p text) returns text
language sql immutable as $$
  select case when p is null then null
              else upper(rpad(encode(convert_to(p, 'UTF8'), 'hex'), 24, '0')) end
$$;

-- ---------- 1) Catálogo ----------
alter table public.catalogo_productos
  add column if not exists codigo_anterior text,
  add column if not exists codigo_contanet text,
  add column if not exists categoria text,
  add column if not exists marca text,
  add column if not exists n_parte text,
  add column if not exists stock_minimo numeric,
  add column if not exists stock_ref_2024 numeric,
  add column if not exists ubicacion_ref_2024 text,
  add column if not exists costo_ref numeric;

alter table public.catalogo_productos
  add column if not exists epc text generated always as (public.epc_de_codigo(codigo)) stored;

create sequence if not exists public.catalogo_prd_seq;
create index if not exists catalogo_productos_codigo_anterior_idx on public.catalogo_productos (codigo_anterior);
create index if not exists catalogo_productos_epc_idx on public.catalogo_productos (epc);

-- El código ya no depende de la familia: PRD-00001 y no cambia nunca.
create or replace function public.trg_catalogo_codigo() returns trigger
language plpgsql security definer set search_path to 'public' as $function$
begin
  new.um := public.normalizar_um(new.um);
  if new.familia is null then new.familia := public.familia_sugerida(new.descripcion); end if;
  if tg_op = 'UPDATE' and old.codigo ~ '^PRD-[0-9]{5,}$' then
    new.codigo := old.codigo;                       -- el código asignado no se cambia
  elsif new.codigo is null or new.codigo !~ '^PRD-[0-9]{5,}$' then
    new.codigo := 'PRD-' || lpad(nextval('public.catalogo_prd_seq')::text, 5, '0');
  end if;
  return new;
end $function$;

-- Productos que ya existían: se guarda su código de familia y reciben su PRD.
update public.catalogo_productos
   set codigo_anterior = coalesce(codigo_anterior, codigo), codigo = null
 where codigo !~ '^PRD-[0-9]{5,}$';
update public.catalogo_productos set categoria = coalesce(categoria, (select nombre from catalogo_familias f where f.codigo = catalogo_productos.familia));

-- Importación por lotes (desde la pantalla /importar). Solo Compras/Administración.
create or replace function public.importar_catalogo(items jsonb) returns jsonb
language plpgsql security definer set search_path to 'public' as $function$
declare it jsonb; v_id uuid; nuevos int := 0; actualizados int := 0;
begin
  if not public.es_compras() then raise exception 'Sin permiso'; end if;
  for it in select * from jsonb_array_elements(items) loop
    select id into v_id from catalogo_productos
     where (it->>'codigo_anterior' is not null and codigo_anterior = it->>'codigo_anterior')
        or lower(descripcion) = lower(it->>'descripcion')
     limit 1;
    if v_id is null then
      insert into catalogo_productos (descripcion, um, familia, categoria, activo, imagen_url, codigo_anterior, codigo_contanet,
                                      marca, n_parte, stock_minimo, stock_ref_2024, ubicacion_ref_2024, costo_ref)
      values (it->>'descripcion', it->>'um', it->>'familia', it->>'categoria', true, it->>'imagen_url', it->>'codigo_anterior',
              it->>'codigo_contanet', it->>'marca', it->>'n_parte', (it->>'stock_minimo')::numeric, (it->>'stock_ref_2024')::numeric,
              it->>'ubicacion_ref_2024', (it->>'costo_ref')::numeric);
      nuevos := nuevos + 1;
    else
      update catalogo_productos set
        codigo_anterior = coalesce(codigo_anterior, it->>'codigo_anterior'),
        codigo_contanet = coalesce(codigo_contanet, it->>'codigo_contanet'),
        categoria = coalesce(it->>'categoria', categoria),
        imagen_url = coalesce(imagen_url, it->>'imagen_url'),
        marca = coalesce(marca, it->>'marca'),
        n_parte = coalesce(n_parte, it->>'n_parte'),
        stock_minimo = coalesce(stock_minimo, (it->>'stock_minimo')::numeric),
        stock_ref_2024 = coalesce(stock_ref_2024, (it->>'stock_ref_2024')::numeric),
        ubicacion_ref_2024 = coalesce(ubicacion_ref_2024, it->>'ubicacion_ref_2024'),
        costo_ref = coalesce(costo_ref, (it->>'costo_ref')::numeric)
      where id = v_id;
      actualizados := actualizados + 1;
    end if;
    v_id := null;
  end loop;
  return jsonb_build_object('nuevos', nuevos, 'actualizados', actualizados);
end $function$;

-- ---------- 2) Almacén ----------
create sequence if not exists public.almacen_ubi_seq;

create table if not exists public.almacen_ubicaciones (
  id uuid primary key default gen_random_uuid(),
  codigo text unique,
  nombre text not null,
  almacen text,
  zona text,
  estante text,
  nivel text,
  observaciones text,
  activo boolean not null default true,
  epc text generated always as (public.epc_de_codigo(codigo)) stored,
  created_at timestamptz not null default now()
);

create or replace function public.trg_ubicacion_codigo() returns trigger
language plpgsql as $$
begin
  if tg_op = 'UPDATE' then new.codigo := old.codigo; return new; end if;
  if new.codigo is null or new.codigo !~ '^UBI-[0-9]{4,}$' then
    new.codigo := 'UBI-' || lpad(nextval('public.almacen_ubi_seq')::text, 4, '0');
  end if;
  return new;
end $$;
drop trigger if exists trg_ubicacion_codigo on public.almacen_ubicaciones;
create trigger trg_ubicacion_codigo before insert or update on public.almacen_ubicaciones
  for each row execute function public.trg_ubicacion_codigo();

create table if not exists public.almacen_stock (
  producto_id uuid not null references public.catalogo_productos(id) on delete cascade,
  ubicacion_id uuid not null references public.almacen_ubicaciones(id) on delete restrict,
  cantidad numeric not null default 0,
  actualizado timestamptz not null default now(),
  primary key (producto_id, ubicacion_id)
);

create table if not exists public.almacen_movimientos (
  id uuid primary key default gen_random_uuid(),
  fecha timestamptz not null default now(),
  tipo text not null check (tipo in ('inventario','ingreso','salida','ajuste')),
  producto_id uuid not null references public.catalogo_productos(id) on delete cascade,
  ubicacion_id uuid references public.almacen_ubicaciones(id) on delete set null,
  cantidad numeric not null,          -- variación (+ entra, - sale)
  saldo numeric,                      -- saldo de esa ubicación después del movimiento
  referencia text,                    -- OC, RQ, OT, guía…
  observacion text,
  usuario_id uuid default auth.uid(),
  usuario_nombre text
);
create index if not exists almacen_mov_producto_idx on public.almacen_movimientos (producto_id, fecha desc);

-- Conteo físico: deja el stock de esa ubicación en la cantidad contada y registra la diferencia.
create or replace function public.almacen_registrar(p_producto uuid, p_ubicacion uuid, p_tipo text, p_cantidad numeric,
                                                    p_referencia text default null, p_observacion text default null)
returns numeric language plpgsql security definer set search_path to 'public' as $function$
declare actual numeric; nuevo numeric; delta numeric;
begin
  if not public.es_compras() then raise exception 'Sin permiso'; end if;
  if p_tipo not in ('inventario','ingreso','salida','ajuste') then raise exception 'Tipo no válido'; end if;
  select cantidad into actual from almacen_stock where producto_id = p_producto and ubicacion_id = p_ubicacion for update;
  actual := coalesce(actual, 0);
  if p_tipo = 'inventario' then nuevo := p_cantidad;
  elsif p_tipo = 'ingreso' then nuevo := actual + abs(p_cantidad);
  elsif p_tipo = 'salida' then nuevo := actual - abs(p_cantidad);
  else nuevo := actual + p_cantidad; end if;
  if nuevo < 0 then raise exception 'No hay stock suficiente en esa ubicación (hay %)', actual; end if;
  delta := nuevo - actual;
  insert into almacen_stock (producto_id, ubicacion_id, cantidad, actualizado) values (p_producto, p_ubicacion, nuevo, now())
    on conflict (producto_id, ubicacion_id) do update set cantidad = excluded.cantidad, actualizado = now();
  insert into almacen_movimientos (tipo, producto_id, ubicacion_id, cantidad, saldo, referencia, observacion, usuario_nombre)
    values (p_tipo, p_producto, p_ubicacion, delta, nuevo, p_referencia, p_observacion,
            (select nombre_completo from perfiles where id = auth.uid()));
  return nuevo;
end $function$;

create or replace view public.almacen_stock_total with (security_invoker = true) as
  select producto_id, sum(cantidad) as stock, count(*) filter (where cantidad > 0) as ubicaciones, max(actualizado) as actualizado
    from public.almacen_stock group by producto_id;

-- ---------- 3) Patrimonio ----------
create sequence if not exists public.patrimonio_seq;

create table if not exists public.patrimonio_areas (
  codigo text primary key,
  nombre text not null,
  orden int not null default 0
);

create table if not exists public.patrimonio_activos (
  id uuid primary key default gen_random_uuid(),
  codigo text unique,
  codigo_2024 text,            -- código del inventario de julio 2024 (U11-MB-04-B)
  cantidad_2024 int,           -- cantidad medida en 2024 para ese código
  item_en_grupo int,           -- 1..cantidad_2024
  clase text not null check (clase in ('MUEBLE','EQUIPO')),
  descripcion text not null,
  marca text,
  modelo text,
  n_serie text,
  unidad text default 'und',
  area_codigo text references public.patrimonio_areas(codigo),
  responsable text,
  estado text not null default 'Sin dato' check (estado in ('Bueno','Regular','Malo','Sin dato')),
  observaciones text,
  foto_url text,
  fecha_inventario date,
  ultima_verificacion timestamptz,
  activo boolean not null default true,     -- false = dado de baja
  epc text generated always as (public.epc_de_codigo(codigo)) stored,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists patrimonio_activos_area_idx on public.patrimonio_activos (area_codigo);
create index if not exists patrimonio_activos_epc_idx on public.patrimonio_activos (epc);

create or replace function public.trg_patrimonio_codigo() returns trigger
language plpgsql as $$
begin
  if tg_op = 'UPDATE' then new.codigo := old.codigo; new.updated_at := now(); return new; end if;
  if new.codigo is null or new.codigo !~ '^PAT-[0-9]{5,}$' then
    new.codigo := 'PAT-' || lpad(nextval('public.patrimonio_seq')::text, 5, '0');
  end if;
  return new;
end $$;
drop trigger if exists trg_patrimonio_codigo on public.patrimonio_activos;
create trigger trg_patrimonio_codigo before insert or update on public.patrimonio_activos
  for each row execute function public.trg_patrimonio_codigo();

create table if not exists public.patrimonio_movimientos (
  id uuid primary key default gen_random_uuid(),
  activo_id uuid not null references public.patrimonio_activos(id) on delete cascade,
  fecha timestamptz not null default now(),
  tipo text not null check (tipo in ('alta','traslado','estado','baja','verificacion','edicion')),
  detalle text,
  usuario_id uuid default auth.uid(),
  usuario_nombre text
);
create index if not exists patrimonio_mov_activo_idx on public.patrimonio_movimientos (activo_id, fecha desc);

create or replace function public.importar_patrimonio(p_areas jsonb, p_activos jsonb) returns jsonb
language plpgsql security definer set search_path to 'public' as $function$
declare a jsonb; n int := 0;
begin
  if not public.es_compras() then raise exception 'Sin permiso'; end if;
  insert into patrimonio_areas (codigo, nombre, orden)
    select x->>'codigo', x->>'nombre', (x->>'orden')::int from jsonb_array_elements(p_areas) x
    on conflict (codigo) do update set nombre = excluded.nombre, orden = excluded.orden;
  for a in select * from jsonb_array_elements(p_activos) loop
    if exists (select 1 from patrimonio_activos where codigo_2024 = a->>'codigo_2024' and item_en_grupo = (a->>'item_en_grupo')::int) then continue; end if;
    insert into patrimonio_activos (codigo_2024, cantidad_2024, item_en_grupo, clase, descripcion, marca, n_serie, unidad, area_codigo,
                                    estado, observaciones, foto_url, fecha_inventario)
    values (a->>'codigo_2024', (a->>'cantidad_2024')::int, (a->>'item_en_grupo')::int, a->>'clase', a->>'descripcion', a->>'marca',
            a->>'n_serie', a->>'unidad', a->>'area_codigo', a->>'estado', a->>'observaciones', a->>'foto_url', date '2024-07-31');
    n := n + 1;
  end loop;
  return jsonb_build_object('nuevos', n);
end $function$;

-- ---------- Permisos (RLS) ----------
alter table public.almacen_ubicaciones enable row level security;
alter table public.almacen_stock enable row level security;
alter table public.almacen_movimientos enable row level security;
alter table public.patrimonio_areas enable row level security;
alter table public.patrimonio_activos enable row level security;
alter table public.patrimonio_movimientos enable row level security;

do $$
declare t text;
begin
  foreach t in array array['almacen_ubicaciones','almacen_stock','almacen_movimientos','patrimonio_areas','patrimonio_activos','patrimonio_movimientos'] loop
    execute format('drop policy if exists %1$s_select on public.%1$s', t);
    execute format('drop policy if exists %1$s_compras on public.%1$s', t);
    execute format('create policy %1$s_select on public.%1$s for select to authenticated using (true)', t);
    execute format('create policy %1$s_compras on public.%1$s for all to authenticated using (public.es_compras()) with check (public.es_compras())', t);
  end loop;
end $$;

grant select on public.almacen_stock_total to authenticated;
revoke all on function public.importar_catalogo(jsonb) from anon;
revoke all on function public.importar_patrimonio(jsonb, jsonb) from anon;
revoke all on function public.almacen_registrar(uuid, uuid, text, numeric, text, text) from anon;

-- Almacenes base (se pueden editar o agregar estantes/niveles desde la pantalla Ubicaciones)
insert into public.almacen_ubicaciones (nombre, almacen)
select v.n, v.a from (values ('Almacén principal', 'ALMACÉN PRINCIPAL'), ('Almacén 2', 'ALMACÉN 2'),
                             ('Almacén de tránsito', 'ALMACÉN DE TRÁNSITO'), ('Almacén de laboratorio', 'LABORATORIO')) v(n, a)
where not exists (select 1 from public.almacen_ubicaciones);
