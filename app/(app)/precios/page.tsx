import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { obtenerPerfil } from "@/lib/perfil";
import { traerTodo } from "@/lib/consultas";
import HistorialPrecios from "@/components/HistorialPrecios";

export const dynamic = "force-dynamic";

export default async function PreciosPage({ searchParams }: { searchParams: Promise<{ producto?: string; q?: string }> }) {
  const { producto, q } = await searchParams;
  const supabase = await createClient();
  const perfil = await obtenerPerfil(supabase);
  if (!perfil?.es_compras) redirect("/solicitudes");
  const [filas, productos] = await Promise.all([
    traerTodo(supabase, "historial_precios", "origen, id, fecha, producto_id, descripcion, proveedor, ruc, cantidad, um, precio_unitario, moneda, plazo_entrega, comprado, proyecto, solicitud_numero"),
    traerTodo(supabase, "catalogo_productos", "id, codigo, descripcion", undefined, (x: any) => x.not("id", "is", null))
  ]);
  const usados = new Set(filas.map((f: any) => f.producto_id).filter(Boolean));
  const prods = productos.filter((p: any) => usados.has(p.id));
  return (
    <div>
      <h1 className="text-xl font-semibold mb-1">Historial de precios</h1>
      <p className="text-sm text-gray-500 mb-5">
        Junta las cotizaciones de 2025 (maestro de cotizaciones), las compras urgentes 2025 y las cotizaciones que se adjuntan en los requerimientos.
        Cotizaciones: precio unitario sin IGV. Compras 2025: precio pagado según factura (normalmente con IGV). Es solo consulta: no modifica el stock del almacén.
      </p>
      <HistorialPrecios filas={filas} productos={prods} productoInicial={producto || ""} busquedaInicial={q || ""} />
    </div>
  );
}
