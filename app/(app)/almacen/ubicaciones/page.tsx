import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { obtenerPerfil } from "@/lib/perfil";
import { traerTodo } from "@/lib/consultas";
import UbicacionesLista from "@/components/UbicacionesLista";

export const dynamic = "force-dynamic";

export default async function UbicacionesPage() {
  const supabase = await createClient();
  const perfil = await obtenerPerfil(supabase);
  if (!perfil?.es_compras) redirect("/solicitudes");
  const [ubicaciones, stock] = await Promise.all([
    traerTodo(supabase, "almacen_ubicaciones", "id, codigo, nombre, almacen, zona, estante, nivel, observaciones, activo, epc", "codigo"),
    traerTodo(supabase, "almacen_stock", "ubicacion_id, cantidad")
  ]);
  const productosPor: Record<string, number> = {};
  for (const s of stock) if (Number(s.cantidad) > 0) productosPor[s.ubicacion_id] = (productosPor[s.ubicacion_id] || 0) + 1;

  return (
    <div>
      <div className="flex items-start justify-between mb-1">
        <h1 className="text-xl font-semibold">Ubicaciones del almacén</h1>
        <Link href="/almacen" className="text-sm text-verde hover:underline">← Inventario de almacén</Link>
      </div>
      <p className="text-sm text-gray-500 mb-5">
        Cada ubicación (almacén, zona, estante, nivel) recibe un código <span className="font-mono">UBI-0001</span> que se puede imprimir o grabar en una
        etiqueta RFID para el estante. Crea primero las ubicaciones nuevas y luego asigna los productos desde el inventario.
      </p>
      <UbicacionesLista ubicaciones={ubicaciones} productosPor={productosPor} />
    </div>
  );
}
