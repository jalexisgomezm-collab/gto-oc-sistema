import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import OrdenesLista, { type OrdenFila } from "@/components/OrdenesLista";

/** Supabase devuelve como máximo 1000 filas por consulta: se leen por bloques. */
async function todas(consulta: (desde: number, hasta: number) => any): Promise<any[]> {
  const out: any[] = [];
  for (let i = 0; i < 50; i++) {
    const { data, error } = await consulta(i * 1000, i * 1000 + 999);
    if (error || !data) break;
    out.push(...data);
    if (data.length < 1000) break;
  }
  return out;
}

export default async function OrdenesPage() {
  const supabase = await createClient();
  const [ordenes, items, adjuntos, solicitudes] = await Promise.all([
    todas((a, b) =>
      supabase
        .from("ordenes_compra")
        .select("id, numero, tipo, fecha_emision, moneda, total, estado, comprador, doc_relacionado, observaciones, solicitud_id, proveedores(razon_social, ruc), proyectos(numero_orden_trabajo, nombre)")
        .order("numero", { ascending: false })
        .range(a, b)
    ),
    todas((a, b) => supabase.from("orden_items").select("orden_id, codigo, descripcion").order("id").range(a, b)),
    todas((a, b) => supabase.from("orden_adjuntos").select("orden_id, tipo, monto, moneda").order("id").range(a, b)),
    todas((a, b) => supabase.from("solicitudes_pedido").select("id, numero").order("numero").range(a, b))
  ]);

  const itemsPor = new Map<string, string[]>();
  for (const it of items) {
    const arr = itemsPor.get(it.orden_id) || [];
    arr.push([it.codigo, it.descripcion].filter(Boolean).join(" "));
    itemsPor.set(it.orden_id, arr);
  }
  const adjPor = new Map<string, { n: number; pagos: { monto: number; moneda: string | null }[] }>();
  for (const a of adjuntos) {
    const x = adjPor.get(a.orden_id) || { n: 0, pagos: [] };
    x.n += 1;
    if (a.tipo === "PAGO" && a.monto != null) x.pagos.push({ monto: Number(a.monto), moneda: a.moneda });
    adjPor.set(a.orden_id, x);
  }
  const spNum = new Map<string, number>(solicitudes.map((s) => [s.id, s.numero]));

  const filas: OrdenFila[] = ordenes.map((o) => {
    const adj = adjPor.get(o.id);
    const pagado = (adj?.pagos || []).filter((p) => !p.moneda || p.moneda === o.moneda).reduce((s, p) => s + p.monto, 0);
    return {
      id: o.id,
      numero: o.numero,
      tipo: o.tipo,
      fecha_emision: o.fecha_emision,
      moneda: o.moneda || "SOLES",
      total: Number(o.total || 0),
      estado: o.estado || "",
      proveedor: o.proveedores?.razon_social || "",
      ruc: o.proveedores?.ruc || "",
      ot: o.proyectos?.numero_orden_trabajo || "",
      ot_nombre: o.proyectos?.nombre || "",
      comprador: o.comprador || "",
      doc_relacionado: o.doc_relacionado || "",
      solicitud: o.solicitud_id ? spNum.get(o.solicitud_id) ?? null : null,
      historico: /registro hist[oó]rico/i.test(o.observaciones || ""),
      items: (itemsPor.get(o.id) || []).join(" · "),
      pagado: Math.round(pagado * 100) / 100,
      adjuntos: adj?.n || 0
    };
  });

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-xl font-semibold">Órdenes de compra y servicio</h1>
        <Link href="/ordenes/nueva" className="bg-verde text-white text-sm font-medium px-4 py-2 rounded-md hover:bg-verde-oscuro">
          + Nueva orden
        </Link>
      </div>
      <OrdenesLista ordenes={filas} />
    </div>
  );
}
