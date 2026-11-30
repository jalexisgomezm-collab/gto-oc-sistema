/** Trae todas las filas de una tabla/vista en bloques de 1000 (límite de Supabase por consulta). */
export async function traerTodo(supabase: any, tabla: string, columnas: string, orden?: string, filtro?: (q: any) => any) {
  const filas: any[] = [];
  for (let desde = 0; ; desde += 1000) {
    let q = supabase.from(tabla).select(columnas).range(desde, desde + 999);
    if (filtro) q = filtro(q);
    if (orden) q = q.order(orden, { ascending: true });
    const { data, error } = await q;
    if (error) break;
    filas.push(...(data || []));
    if (!data || data.length < 1000) break;
  }
  return filas;
}
