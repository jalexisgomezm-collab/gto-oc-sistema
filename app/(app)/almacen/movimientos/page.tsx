import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { obtenerPerfil } from "@/lib/perfil";

export const dynamic = "force-dynamic";

const TIPO: Record<string, string> = { inventario: "Conteo", ingreso: "Ingreso", salida: "Salida", ajuste: "Ajuste" };

export default async function MovimientosPage() {
  const supabase = await createClient();
  const perfil = await obtenerPerfil(supabase);
  if (!perfil?.es_compras) redirect("/solicitudes");
  const { data } = await supabase
    .from("almacen_movimientos")
    .select("id, fecha, tipo, cantidad, saldo, referencia, observacion, usuario_nombre, catalogo_productos(codigo, descripcion, um), almacen_ubicaciones(codigo, nombre, zona, estante, nivel)")
    .order("fecha", { ascending: false })
    .limit(500);
  const filas = (data as any[]) || [];
  const fecha = (s: string) => new Date(s).toLocaleString("es-PE", { timeZone: "America/Lima", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });

  return (
    <div>
      <div className="flex items-start justify-between mb-1">
        <h1 className="text-xl font-semibold">Movimientos de almacén</h1>
        <Link href="/almacen" className="text-sm text-verde hover:underline">← Inventario de almacén</Link>
      </div>
      <p className="text-sm text-gray-500 mb-5">Últimos 500 conteos, ingresos y salidas, con quién los registró.</p>
      <div className="bg-white border border-gray-200 rounded-lg overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-gray-50 text-gray-500 text-xs uppercase">
            <tr>
              <th className="text-left px-3 py-2">Fecha</th>
              <th className="text-left px-3 py-2">Tipo</th>
              <th className="text-left px-3 py-2">Producto</th>
              <th className="text-left px-3 py-2">Ubicación</th>
              <th className="text-right px-3 py-2">Variación</th>
              <th className="text-right px-3 py-2">Saldo</th>
              <th className="text-left px-3 py-2">Referencia / obs.</th>
              <th className="text-left px-3 py-2">Usuario</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {filas.map((m) => (
              <tr key={m.id}>
                <td className="px-3 py-2 text-xs whitespace-nowrap">{fecha(m.fecha)}</td>
                <td className="px-3 py-2 text-xs">{TIPO[m.tipo] || m.tipo}</td>
                <td className="px-3 py-2">
                  <span className="font-mono text-xs text-verde-oscuro mr-1">{m.catalogo_productos?.codigo}</span>
                  {m.catalogo_productos?.descripcion}
                </td>
                <td className="px-3 py-2 text-xs">
                  <span className="font-mono text-gray-400 mr-1">{m.almacen_ubicaciones?.codigo}</span>
                  {[m.almacen_ubicaciones?.nombre, m.almacen_ubicaciones?.zona, m.almacen_ubicaciones?.estante, m.almacen_ubicaciones?.nivel].filter(Boolean).join(" · ")}
                </td>
                <td className={`px-3 py-2 text-right tabular-nums ${Number(m.cantidad) < 0 ? "text-red-600" : "text-verde-oscuro"}`}>
                  {Number(m.cantidad) > 0 ? "+" : ""}
                  {Number(m.cantidad)}
                </td>
                <td className="px-3 py-2 text-right tabular-nums">{m.saldo != null ? Number(m.saldo) : "—"}</td>
                <td className="px-3 py-2 text-xs text-gray-500">{[m.referencia, m.observacion].filter(Boolean).join(" · ") || "—"}</td>
                <td className="px-3 py-2 text-xs text-gray-500">{m.usuario_nombre || "—"}</td>
              </tr>
            ))}
            {filas.length === 0 && (
              <tr>
                <td colSpan={8} className="px-4 py-8 text-center text-gray-400">Aún no hay movimientos.</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
