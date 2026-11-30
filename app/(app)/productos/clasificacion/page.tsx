import Link from "next/link";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export default async function ClasificacionPage() {
  const supabase = await createClient();
  const { data } = await supabase.from("catalogo_clasificacion_resumen").select("familia, familia_nombre, subfamilia, productos");
  const filas = (data as any[]) || [];
  const familias: Record<string, { nombre: string; subs: { s: string; n: number }[] }> = {};
  for (const r of filas) {
    const f = (familias[r.familia] ||= { nombre: r.familia_nombre, subs: [] });
    if (r.subfamilia) f.subs.push({ s: r.subfamilia, n: Number(r.productos) });
  }
  const total = filas.reduce((a, r) => a + Number(r.productos || 0), 0);

  return (
    <div>
      <div className="flex items-start justify-between mb-1">
        <h1 className="text-xl font-semibold">Clasificación del catálogo</h1>
        <Link href="/productos" className="text-sm text-verde hover:underline">← Catálogo de productos</Link>
      </div>
      <p className="text-sm text-gray-500 mb-5">
        Cada producto pertenece a una <b>familia</b> y a una <b>subfamilia</b> que describen qué es. La clasificación es independiente del código del producto
        (PRD-00000): si cambias la familia, el código se mantiene. Total: {total} productos.
      </p>
      <div className="bg-white border border-gray-200 rounded-lg overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-gray-50 text-gray-500 text-xs uppercase">
            <tr>
              <th className="text-left px-4 py-2">Familia</th>
              <th className="text-left px-4 py-2">Subfamilias</th>
              <th className="text-right px-4 py-2">Productos</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {Object.entries(familias).map(([fc, f]) => (
              <tr key={fc} className="align-top">
                <td className="px-4 py-2 w-80">
                  <span className="font-mono text-xs text-verde-oscuro mr-2">{fc}</span>
                  <span className="font-medium">{f.nombre}</span>
                </td>
                <td className="px-4 py-2 text-xs">
                  {f.subs.length === 0 ? (
                    <span className="text-gray-300">Sin productos</span>
                  ) : (
                    f.subs.map((s) => (
                      <p key={s.s}>
                        {s.s} <span className="text-gray-400 tabular-nums">({s.n})</span>
                      </p>
                    ))
                  )}
                </td>
                <td className="px-4 py-2 text-right tabular-nums w-24">{f.subs.reduce((a, s) => a + s.n, 0)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
