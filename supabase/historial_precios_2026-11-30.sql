-- =====================================================================
-- Historial de precios (30/11/2026)
--  * cotizaciones_historicas: Maestro de cotizaciones 2025 (Drive de la asistente anterior). Solo lectura.
--  * compras_historicas: compras urgentes sin cotización 2025 y compras por proyecto. Solo historial: NO toca el stock.
--  * historial_precios (vista): junta lo anterior con las cotizaciones que se adjuntan en los requerimientos.
--  * referencia_precios(solicitud): precios anteriores parecidos para cada ítem de un requerimiento.
--  * proveedores: rubro, web y nombre comercial.
-- =====================================================================
create extension if not exists pg_trgm with schema extensions;

alter table public.proveedores
  add column if not exists rubro text,
  add column if not exists web text,
  add column if not exists nombre_comercial text;

create table if not exists public.cotizaciones_historicas (
  id uuid primary key default gen_random_uuid(),
  numero int,                       -- n.º de cotización en el Excel
  fecha date,
  proveedor_id uuid references public.proveedores(id) on delete set null,
  ruc text,
  proveedor_nombre text,
  nombre_comercial text,
  descripcion text,
  producto_id uuid references public.catalogo_productos(id) on delete set null,
  similitud numeric,               -- parecido con el producto del catálogo (1 = igual)
  cantidad numeric,
  um text,
  precio_unitario numeric,
  moneda text,
  igv numeric,
  total numeric,
  plazo_entrega text,
  validez text,
  lugar_entrega text,
  estado text,
  proyecto text,
  fuente text not null default 'Maestro de cotizaciones 2025 (Drive)',
  created_at timestamptz not null default now()
);

create table if not exists public.compras_historicas (
  id uuid primary key default gen_random_uuid(),
  fecha date,
  comprobante text,
  proveedor_id uuid references public.proveedores(id) on delete set null,
  ruc text,
  proveedor_nombre text,
  descripcion text,
  producto_id uuid references public.catalogo_productos(id) on delete set null,
  similitud numeric,
  cantidad numeric,
  um text,
  precio_unitario numeric,
  total numeric,
  moneda text,
  proyecto text,
  tipo text,
  referencia text,
  observacion text,
  fuente text not null,
  created_at timestamptz not null default now()
);
create index if not exists cot_hist_producto_idx on public.cotizaciones_historicas (producto_id);
create index if not exists comp_hist_producto_idx on public.compras_historicas (producto_id);
create index if not exists cot_hist_desc_trgm on public.cotizaciones_historicas using gin (lower(descripcion) extensions.gin_trgm_ops);
create index if not exists comp_hist_desc_trgm on public.compras_historicas using gin (lower(descripcion) extensions.gin_trgm_ops);
create index if not exists catalogo_desc_trgm on public.catalogo_productos using gin (lower(descripcion) extensions.gin_trgm_ops);

alter table public.cotizaciones_historicas enable row level security;
alter table public.compras_historicas enable row level security;
do $$
declare t text;
begin
  foreach t in array array['cotizaciones_historicas','compras_historicas'] loop
    execute format('drop policy if exists %1$s_select on public.%1$s', t);
    execute format('drop policy if exists %1$s_compras on public.%1$s', t);
    execute format('create policy %1$s_select on public.%1$s for select to authenticated using (true)', t);
    execute format('create policy %1$s_compras on public.%1$s for all to authenticated using (public.es_compras()) with check (public.es_compras())', t);
  end loop;
end $$;

-- Producto del catálogo más parecido a una descripción (solo si se parece bastante)
create or replace function public.producto_parecido(p_desc text, p_min numeric default 0.55)
returns table (producto_id uuid, similitud numeric)
language sql stable set search_path to 'public', 'extensions' as $$
  select id, round(extensions.similarity(lower(descripcion), lower(p_desc))::numeric, 3)
    from catalogo_productos
   where p_desc is not null and lower(descripcion) operator(extensions.%) lower(p_desc)
     and extensions.similarity(lower(descripcion), lower(p_desc)) >= p_min
   order by extensions.similarity(lower(descripcion), lower(p_desc)) desc
   limit 1
$$;

-- Proveedor por RUC; si no existe y el RUC es válido, se crea
create or replace function public.proveedor_por_ruc(p_ruc text, p_nombre text, p_comercial text default null)
returns uuid language plpgsql security definer set search_path to 'public' as $$
declare v uuid;
begin
  if p_ruc is null or p_ruc !~ '^[0-9]{11}$' then
    if p_nombre is null then return null; end if;
    select id into v from proveedores where upper(razon_social) = upper(trim(p_nombre)) limit 1;
    return v;
  end if;
  select id into v from proveedores where ruc = p_ruc limit 1;
  if v is null and p_nombre is not null then
    insert into proveedores (razon_social, ruc, nombre_comercial, activo) values (upper(trim(p_nombre)), p_ruc, p_comercial, true) returning id into v;
  elsif v is not null and p_comercial is not null then
    update proveedores set nombre_comercial = coalesce(nombre_comercial, p_comercial) where id = v;
  end if;
  return v;
end $$;

create or replace function public.importar_cotizaciones_historicas(items jsonb, p_borrar boolean default false) returns jsonb
language plpgsql security definer set search_path to 'public', 'extensions' as $function$
declare it jsonb; n int := 0; con_prod int := 0; v_prov uuid; v_prod uuid; v_sim numeric;
begin
  if not public.es_compras() then raise exception 'Sin permiso'; end if;
  if p_borrar then delete from cotizaciones_historicas where fuente = 'Maestro de cotizaciones 2025 (Drive)'; end if;
  for it in select * from jsonb_array_elements(items) loop
    v_prov := public.proveedor_por_ruc(it->>'ruc', it->>'proveedor', it->>'comercial');
    select producto_id, similitud into v_prod, v_sim from public.producto_parecido(it->>'descripcion');
    insert into cotizaciones_historicas (numero, fecha, proveedor_id, ruc, proveedor_nombre, nombre_comercial, descripcion, producto_id, similitud,
      cantidad, um, precio_unitario, moneda, igv, total, plazo_entrega, validez, lugar_entrega, estado, proyecto)
    values ((it->>'n')::int, (it->>'fecha')::date, v_prov, it->>'ruc', it->>'proveedor', it->>'comercial', it->>'descripcion', v_prod, v_sim,
      (it->>'cantidad')::numeric, it->>'um', (it->>'precio_unit')::numeric, it->>'moneda', (it->>'igv')::numeric, (it->>'total')::numeric,
      it->>'entrega', it->>'validez', it->>'lugar', it->>'estado', it->>'proyecto');
    n := n + 1; if v_prod is not null then con_prod := con_prod + 1; end if;
    v_prod := null; v_sim := null;
  end loop;
  return jsonb_build_object('lineas', n, 'con_producto', con_prod);
end $function$;

create or replace function public.importar_compras_historicas(items jsonb, p_borrar boolean default false) returns jsonb
language plpgsql security definer set search_path to 'public', 'extensions' as $function$
declare it jsonb; n int := 0; con_prod int := 0; v_prov uuid; v_prod uuid; v_sim numeric;
begin
  if not public.es_compras() then raise exception 'Sin permiso'; end if;
  if p_borrar then delete from compras_historicas where fuente is not null; end if;
  for it in select * from jsonb_array_elements(items) loop
    v_prov := public.proveedor_por_ruc(it->>'ruc', it->>'proveedor');
    select producto_id, similitud into v_prod, v_sim from public.producto_parecido(it->>'descripcion');
    insert into compras_historicas (fecha, comprobante, proveedor_id, ruc, proveedor_nombre, descripcion, producto_id, similitud, cantidad, um,
      precio_unitario, total, moneda, proyecto, tipo, referencia, observacion, fuente)
    values ((it->>'fecha')::date, it->>'comprobante', v_prov, it->>'ruc', it->>'proveedor', it->>'descripcion', v_prod, v_sim, (it->>'cantidad')::numeric,
      it->>'um', (it->>'precio_unitario')::numeric, (it->>'total')::numeric, coalesce(it->>'moneda','SOLES'), it->>'proyecto', it->>'tipo',
      it->>'referencia', it->>'observacion', it->>'fuente');
    n := n + 1; if v_prod is not null then con_prod := con_prod + 1; end if;
    v_prod := null; v_sim := null;
  end loop;
  return jsonb_build_object('lineas', n, 'con_producto', con_prod);
end $function$;

-- Rubro, web y datos de contacto desde la lista de proveedores (se une por nombre; solo completa lo vacío)
create or replace function public.importar_rubros_proveedores(items jsonb) returns jsonb
language plpgsql security definer set search_path to 'public', 'extensions' as $function$
declare it jsonb; v uuid; n int := 0; sin text[] := '{}';
begin
  if not public.es_compras() then raise exception 'Sin permiso'; end if;
  for it in select * from jsonb_array_elements(items) loop
    select id into v from proveedores
     where extensions.similarity(upper(razon_social), upper(it->>'nombre')) >= 0.45
        or upper(razon_social) like upper(it->>'nombre') || '%'
        or upper(coalesce(nombre_comercial,'')) = upper(it->>'nombre')
     order by (upper(coalesce(nombre_comercial,'')) = upper(it->>'nombre')) desc,
              extensions.similarity(upper(razon_social), upper(it->>'nombre')) desc
     limit 1;
    if v is null then sin := sin || (it->>'nombre'); continue; end if;
    update proveedores set rubro = coalesce(rubro, initcap(lower(it->>'rubro'))), web = coalesce(web, it->>'web'),
           contacto = coalesce(contacto, it->>'contacto'), telefono = coalesce(telefono, it->>'telefono'),
           direccion = coalesce(direccion, it->>'direccion')
     where id = v;
    n := n + 1; v := null;
  end loop;
  return jsonb_build_object('actualizados', n, 'sin_coincidencia', to_jsonb(sin));
end $function$;

-- Vista combinada
create or replace view public.historial_precios with (security_invoker = true) as
  select 'cotizacion_2025'::text as origen, h.id, h.fecha, h.producto_id, h.descripcion, h.proveedor_id,
         coalesce(p.razon_social, h.proveedor_nombre) as proveedor, h.ruc, h.cantidad, h.um, h.precio_unitario, h.moneda,
         h.plazo_entrega, (h.estado = 'comprado') as comprado, h.proyecto, null::uuid as solicitud_id, null::int as solicitud_numero, h.similitud
    from cotizaciones_historicas h left join proveedores p on p.id = h.proveedor_id
  union all
  select 'compra_2025', c.id, c.fecha, c.producto_id, c.descripcion, c.proveedor_id, coalesce(p.razon_social, c.proveedor_nombre), c.ruc,
         c.cantidad, c.um, c.precio_unitario, c.moneda, null, true, c.proyecto, null, null, c.similitud
    from compras_historicas c left join proveedores p on p.id = c.proveedor_id
  union all
  select 'requerimiento', ci.id, c.created_at::date, si.producto_id, si.descripcion, c.proveedor_id, coalesce(p.razon_social, c.proveedor_nombre),
         coalesce(c.ruc, p.ruc), ci.cantidad, si.um,
         case when c.incluye_igv then round(ci.precio_unitario / 1.18, 4) else ci.precio_unitario end,
         c.moneda, c.plazo_entrega, ci.elegido, null, c.solicitud_id, s.numero, 1
    from solicitud_cotizacion_items ci
    join solicitud_cotizaciones c on c.id = ci.cotizacion_id
    join solicitud_items si on si.id = ci.item_id
    left join solicitudes_pedido s on s.id = c.solicitud_id
    left join proveedores p on p.id = c.proveedor_id
   where ci.precio_unitario is not null;
grant select on public.historial_precios to authenticated;

-- Precios anteriores para los ítems de un requerimiento (mismo producto del catálogo o descripción parecida)
create or replace function public.referencia_precios(p_solicitud uuid)
returns table (item_id uuid, origen text, fecha date, descripcion text, proveedor text, cantidad numeric, um text,
               precio_unitario numeric, moneda text, comprado boolean, solicitud_numero int, parecido numeric)
language sql stable security invoker set search_path to 'public', 'extensions' as $$
  select x.item_id, x.origen, x.fecha, x.descripcion, x.proveedor, x.cantidad, x.um, x.precio_unitario, x.moneda, x.comprado, x.solicitud_numero, x.parecido
  from (
    select i.id as item_id, h.*, 
           case when i.producto_id is not null and h.producto_id = i.producto_id then 1
                else round(extensions.similarity(lower(h.descripcion), lower(i.descripcion))::numeric, 2) end as parecido,
           row_number() over (partition by i.id order by
             (i.producto_id is not null and h.producto_id = i.producto_id) desc, h.fecha desc nulls last) as rn
      from solicitud_items i
      join historial_precios h on h.precio_unitario is not null
       and (h.solicitud_id is distinct from i.solicitud_id)
       and ((i.producto_id is not null and h.producto_id = i.producto_id)
            or (lower(h.descripcion) operator(extensions.%) lower(i.descripcion) and extensions.similarity(lower(h.descripcion), lower(i.descripcion)) >= 0.5))
     where i.solicitud_id = p_solicitud
  ) x where x.rn <= 4
$$;
grant execute on function public.referencia_precios(uuid) to authenticated;
revoke all on function public.importar_cotizaciones_historicas(jsonb, boolean) from anon;
revoke all on function public.importar_compras_historicas(jsonb, boolean) from anon;
revoke all on function public.importar_rubros_proveedores(jsonb) from anon;

-- Altas en patrimonio: máquinas de la lista 2025 (Drive de Logística) que no estaban en el inventario de julio 2024
with nuevos as (
insert into public.patrimonio_activos (clase, descripcion, item_en_grupo, observaciones, estado)
select v.clase, v.descripcion, v.item, v.obs, v.estado from (values
('EQUIPO', $q$Compresora de aire de 240 L$q$, 1, 1, $q$Alta desde la lista de máquinas 2025 (proyecto Generador). Precio referencial S/ 3,840.00. Verificar área, estado y N.º de serie.$q$, 'Sin dato'),
('EQUIPO', $q$Apilador hidráulico 1 TN$q$, 1, 1, $q$Alta desde la lista de máquinas 2025 (proyecto Generador). Precio referencial S/ 4,100.00. Verificar área, estado y N.º de serie.$q$, 'Sin dato'),
('EQUIPO', $q$Pulidora de banco$q$, 1, 1, $q$Alta desde la lista de máquinas 2025 (proyecto Generador). Precio referencial S/ 250.00. Verificar área, estado y N.º de serie.$q$, 'Sin dato'),
('EQUIPO', $q$Megóhmetro$q$, 1, 1, $q$Alta desde la lista de máquinas 2025 (proyecto Generador). Precio referencial S/ 3,500.00. Verificar área, estado y N.º de serie.$q$, 'Sin dato'),
('EQUIPO', $q$Voltímetro$q$, 1, 1, $q$Alta desde la lista de máquinas 2025 (proyecto Generador). Precio referencial S/ 150.00. Verificar área, estado y N.º de serie.$q$, 'Sin dato'),
('EQUIPO', $q$Amperímetro$q$, 1, 1, $q$Alta desde la lista de máquinas 2025 (proyecto Generador). Precio referencial S/ 450.00. Verificar área, estado y N.º de serie.$q$, 'Sin dato'),
('EQUIPO', $q$Tecle$q$, 1, 1, $q$Alta desde la lista de máquinas 2025 (proyecto Generador). Precio referencial S/ 2,345.00. Precio referencial en US$. Verificar área, estado y N.º de serie.$q$, 'Sin dato'),
('EQUIPO', $q$Carreta de aluminio$q$, 1, 1, $q$Alta desde la lista de máquinas 2025 (proyecto Generador). Precio referencial S/ 900.00. Verificar área, estado y N.º de serie.$q$, 'Sin dato'),
('EQUIPO', $q$Carreta de carga$q$, 1, 1, $q$Alta desde la lista de máquinas 2025 (proyecto Generador). Precio referencial S/ 650.00. Verificar área, estado y N.º de serie.$q$, 'Sin dato'),
('EQUIPO', $q$Amoladora angular 7" DeWalt DWE4557-B2$q$, 1, 1, $q$Alta desde la lista de máquinas 2025 (proyecto Generador). Precio referencial S/ 690.00. Posible duplicado de U15-ME-0189-B (esmeriladora angular 7"). Verificar área, estado y N.º de serie.$q$, 'Sin dato'),
('EQUIPO', $q$Amoladora angular 4 1/2" 1500 W DeWalt DWE4336-B2$q$, 2, 1, $q$Alta desde la lista de máquinas 2025 (proyecto Generador). Precio referencial S/ 310.00. Compradas el 07/05/2025 (factura E001-2033, Sanjoe Welding). Verificar área, estado y N.º de serie.$q$, 'Sin dato'),
('EQUIPO', $q$Amoladora angular 4 1/2" 1500 W DeWalt DWE4336-B2$q$, 2, 2, $q$Alta desde la lista de máquinas 2025 (proyecto Generador). Precio referencial S/ 310.00. Compradas el 07/05/2025 (factura E001-2033, Sanjoe Welding). Verificar área, estado y N.º de serie.$q$, 'Sin dato'),
('EQUIPO', $q$Taladro percutor 1/2" 1100 W DeWalt$q$, 1, 1, $q$Alta desde la lista de máquinas 2025 (proyecto Generador). Precio referencial S/ 790.00. Comprado el 14/05/2025. Verificar área, estado y N.º de serie.$q$, 'Sin dato'),
('EQUIPO', $q$Sierra caladora para madera Black & Decker$q$, 1, 1, $q$Alta desde la lista de máquinas 2025 (proyecto Generador). Precio referencial S/ 150.00. Posible duplicado de U15-ME-0205-B (sierra caladora 450 W). Verificar área, estado y N.º de serie.$q$, 'Sin dato'),
('EQUIPO', $q$Destornillador eléctrico Multiforce$q$, 2, 1, $q$Alta desde la lista de máquinas 2025 (proyecto Generador). Precio referencial S/ 500.00. Verificar área, estado y N.º de serie.$q$, 'Sin dato'),
('EQUIPO', $q$Destornillador eléctrico Multiforce$q$, 2, 2, $q$Alta desde la lista de máquinas 2025 (proyecto Generador). Precio referencial S/ 500.00. Verificar área, estado y N.º de serie.$q$, 'Sin dato'),
('EQUIPO', $q$Taladro$q$, 1, 1, $q$Alta desde la lista de máquinas 2025 (proyecto Grillas). Precio referencial S/ 500.00. Descripción incompleta en la lista; verificar marca y modelo. Verificar área, estado y N.º de serie.$q$, 'Sin dato'),
('EQUIPO', $q$Miliohmímetro$q$, 1, 1, $q$Alta desde la lista de máquinas 2025 (proyecto Grillas). Precio referencial 1,650.00 €. Verificar área, estado y N.º de serie.$q$, 'Sin dato'),
('EQUIPO', $q$Soldadora por puntos DN25$q$, 1, 1, $q$Alta desde la lista de máquinas 2025 (proyecto Grillas). Precio referencial S/ 3,790.00. Verificar área, estado y N.º de serie.$q$, 'Sin dato'),
('EQUIPO', $q$Bomba centrífuga$q$, 1, 1, $q$Alta desde la lista de máquinas 2025 (proyecto Grillas). Precio referencial S/ 1,300.00. Verificar área, estado y N.º de serie.$q$, 'Sin dato')
) v(clase, descripcion, cant, item, obs, estado)
where not exists (select 1 from public.patrimonio_activos a where a.descripcion = v.descripcion and a.item_en_grupo = v.item)
returning id)
insert into public.patrimonio_movimientos (activo_id, tipo, detalle, usuario_nombre)
select id, 'alta', 'Alta desde la lista de máquinas 2025 (Drive de Logística)', 'Importación' from nuevos;
