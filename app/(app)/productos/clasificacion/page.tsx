import Link from "next/link";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export default async function ClasificacionPage() {
  const supabase = await createClient();
  const { data } = await supabase.from("catalogo_clasificacion_resumen").select("*");
  const filas = (data as any[]) || [];
  const tipos: Record<string, { nombre: string; familias: Record<string, { nombre: string; unspsc: string; subs: { s: string; n: number }[] }> }> = {};
  for (const r of filas) {
    const t = (tipos[r.tipo_existencia || "—"] ||= { nombre: r.tipo_nombre || "Sin tipo", familias: {} });
    const f = (t.familias[r.familia] ||= { nombre: r.familia_nombre, unspsc: r.unspsc || "", subs: [] });
    if (r.subfamilia) f.subs.push({ s: r.subfamilia, n: Number(r.productos) });
  }
  const total = filas.reduce((a, r) => a + Number(r.productos || 0), 0);

  return (
    <div>
      <div className="flex items-start justify-between mb-1">
        <h1 className="text-xl font-semibold">Clasificación técnica de existencias</h1>
        <Link href="/productos" className="text-sm text-verde hover:underline">← Catálogo de productos</Link>
      </div>
      <p className="text-sm text-gray-500 mb-5">
        Tres niveles: <b>tipo de existencia</b> (Tabla 5 de SUNAT, la misma del registro de inventario permanente), <b>familia técnica</b> (con su segmento
        UNSPSC de referencia) y <b>subfamilia</b>. El código del producto (PRD-00000) es independiente de la clasificación. Total: {total} productos.
      </p>
      <div className="space-y-5">
        {Object.entries(tipos).map(([tc, t]) => (
          <div key={tc} className="bg-white border border-gray-200 rounded-lg overflow-hidden">
            <div className="px-4 py-2 bg-gray-50 border-b border-gray-200 text-sm font-semibold">
              <span className="font-mono text-verde-oscuro mr-2">{tc}</span>
              {t.nombre}
            </div>
            <table className="w-full text-sm">
              <tbody className="divide-y divide-gray-100">
                {Object.entries(t.familias).map(([fc, f]) => (
                  <tr key={fc} className="align-top">
                    <td className="px-4 py-2 w-16 font-mono text-xs text-verde-oscuro">{fc}</td>
                    <td className="px-4 py-2 w-72">
                      <p className="font-medium">{f.nombre}</p>
                      <p className="text-[11px] text-gray-400">UNSPSC {f.unspsc}</p>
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
                    <td className="px-4 py-2 text-right tabular-nums w-20">{f.subs.reduce((a, s) => a + s.n, 0)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ))}
      </div>
    </div>
  );
}
