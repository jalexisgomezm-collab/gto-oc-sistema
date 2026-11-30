-- =====================================================================
-- Clasificación técnica del catálogo (30/11/2026)
-- Nivel 1: Tipo de existencia (SUNAT, Tabla 5 del PLE): 01 Mercadería, 02 Producto terminado,
--          03 Materias primas y auxiliares - materiales, 04 Envases y embalajes, 05 Suministros diversos, 99 Otros
-- Nivel 2: Familia técnica (código de 3 letras, con segmento UNSPSC de referencia)
-- Nivel 3: Subfamilia (columna categoria)
-- La clasificación es solo descriptiva: el código PRD-00000 no cambia.
-- =====================================================================

create table if not exists public.catalogo_tipos_existencia (
  codigo text primary key,
  nombre text not null
);
insert into public.catalogo_tipos_existencia (codigo, nombre) values
  ('01','Mercaderías'), ('02','Productos terminados'), ('03','Materias primas y auxiliares - materiales'),
  ('04','Envases y embalajes'), ('05','Suministros diversos'), ('99','Otros (servicios, no almacenables)')
on conflict (codigo) do update set nombre = excluded.nombre;
alter table public.catalogo_tipos_existencia enable row level security;
drop policy if exists catalogo_tipos_existencia_select on public.catalogo_tipos_existencia;
create policy catalogo_tipos_existencia_select on public.catalogo_tipos_existencia for select to authenticated using (true);

alter table public.catalogo_familias
  add column if not exists unspsc text,
  add column if not exists tipo_existencia text references public.catalogo_tipos_existencia(codigo);

alter table public.catalogo_productos
  add column if not exists tipo_existencia text references public.catalogo_tipos_existencia(codigo),
  add column if not exists categoria_anterior text;

-- Al crear o cambiar de familia, el tipo de existencia se toma de la familia (se puede cambiar a mano).
create or replace function public.trg_catalogo_codigo() returns trigger
language plpgsql security definer set search_path to 'public' as $function$
begin
  new.um := public.normalizar_um(new.um);
  if new.familia is null then new.familia := public.familia_sugerida(new.descripcion); end if;
  if new.tipo_existencia is null or (tg_op = 'UPDATE' and new.familia is distinct from old.familia and new.tipo_existencia is not distinct from old.tipo_existencia) then
    new.tipo_existencia := (select tipo_existencia from catalogo_familias where codigo = new.familia);
  end if;
  if tg_op = 'UPDATE' and old.codigo ~ '^PRD-[0-9]{5,}$' then
    new.codigo := old.codigo;
  elsif new.codigo is null or new.codigo !~ '^PRD-[0-9]{5,}$' then
    new.codigo := 'PRD-' || lpad(nextval('public.catalogo_prd_seq')::text, 5, '0');
  end if;
  return new;
end $function$;

create or replace function public.aplicar_clasificacion(p_familias jsonb, p_items jsonb) returns jsonb
language plpgsql security definer set search_path to 'public' as $function$
declare n int; resto int; codigos text[];
begin
  if not public.es_compras() then raise exception 'Sin permiso'; end if;
  -- familias nuevas / renombradas
  insert into catalogo_familias (codigo, nombre, palabras, orden, ultimo, unspsc, tipo_existencia)
  select f->>'codigo', f->>'nombre', array(select jsonb_array_elements_text(f->'palabras')), (f->>'orden')::int, 0, f->>'unspsc', f->>'tipo_existencia'
    from jsonb_array_elements(p_familias) f
  on conflict (codigo) do update set nombre = excluded.nombre, palabras = excluded.palabras, orden = excluded.orden,
                                     unspsc = excluded.unspsc, tipo_existencia = excluded.tipo_existencia;
  select array_agg(f->>'codigo') into codigos from jsonb_array_elements(p_familias) f;

  -- se guarda la clasificación anterior una sola vez
  update catalogo_productos set categoria_anterior = coalesce(categoria, (select nombre from catalogo_familias x where x.codigo = familia))
   where categoria_anterior is null;

  update catalogo_productos p set familia = i->>'f', categoria = i->>'s',
         tipo_existencia = (select tipo_existencia from catalogo_familias x where x.codigo = i->>'f')
    from jsonb_array_elements(p_items) i
   where lower(p.descripcion) = i->>'d';
  get diagnostics n = row_count;

  -- lo que no coincidió por descripción: según su clasificación anterior
  update catalogo_productos set
    familia = case when categoria_anterior in ('COMPONENTES DE LABORATORIO') then 'ELC'
                   when categoria_anterior in ('DISPOSITIVOS TECNOLÓGICOS') then 'TIC'
                   else 'OTR' end,
    categoria = case when categoria_anterior in ('COMPONENTES DE LABORATORIO') then 'Otros componentes electrónicos'
                     when categoria_anterior in ('DISPOSITIVOS TECNOLÓGICOS') then 'Cómputo, redes, cámaras y accesorios'
                     else 'Por clasificar' end
   where not (familia = any(codigos)) or categoria is null or categoria = categoria_anterior;
  get diagnostics resto = row_count;
  update catalogo_productos p set tipo_existencia = x.tipo_existencia from catalogo_familias x where x.codigo = p.familia and p.tipo_existencia is null;

  delete from catalogo_familias where not (codigo = any(codigos)) and not exists (select 1 from catalogo_productos where familia = catalogo_familias.codigo);
  return jsonb_build_object('clasificados', n, 'por_regla_anterior', resto);
end $function$;
revoke all on function public.aplicar_clasificacion(jsonb, jsonb) from anon;

-- Resumen para documentación (certificación)
create or replace view public.catalogo_clasificacion_resumen with (security_invoker = true) as
  select t.codigo as tipo_existencia, t.nombre as tipo_nombre, f.codigo as familia, f.nombre as familia_nombre, f.unspsc,
         p.categoria as subfamilia, count(p.id) as productos
    from catalogo_familias f
    left join catalogo_tipos_existencia t on t.codigo = f.tipo_existencia
    left join catalogo_productos p on p.familia = f.codigo
   group by t.codigo, t.nombre, f.codigo, f.nombre, f.unspsc, f.orden, p.categoria
   order by t.codigo, f.orden, p.categoria;
grant select on public.catalogo_clasificacion_resumen to authenticated;
