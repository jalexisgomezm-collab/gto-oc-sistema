import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { obtenerPerfil } from "@/lib/perfil";
import { traerTodo } from "@/lib/consultas";
import AlmacenInventario from "@/components/AlmacenInventario";

export const dynamic = "force-dynamic";

export default async function AlmacenPage() {
  const supabase = await createClient();
  const perfil = await obtenerPerfil(supabase);
  if (!perfil?.es_compras) redirect("/solicitudes");

  const [productos, stock, ubicaciones] = await Promise.all([
    traerTodo(
      supabase,
      "catalogo_productos",
      "id, codigo, codigo_anterior, descripcion, um, categoria, familia, n_parte, marca, imagen_url, stock_minimo, stock_ref_2024, ubicacion_ref_2024, costo_ref, activo",
      "codigo"
    ),
    traerTodo(supabase, "almacen_stock", "producto_id, ubicacion_id, cantidad, actualizado"),
    traerTodo(supabase, "almacen_ubicaciones", "id, codigo, nombre, almacen, zona, estante, nivel, activo", "codigo")
  ]);

  return (
    <div>
      <div className="flex items-start justify-between gap-4 mb-1">
        <h1 className="text-xl font-semibold">Inventario de almacén</h1>
        <div className="flex gap-3 text-sm">
          <Link href="/almacen/ubicaciones" className="text-verde hover:underline">Ubicaciones</Link>
          <Link href="/almacen/movimientos" className="text-verde hover:underline">Movimientos</Link>
          <Link href="/importar" className="text-gray-400 hover:underline">Importar datos</Link>
        </div>
      </div>
      <p className="text-sm text-gray-500 mb-5">
        Catálogo único de productos con su ubicación nueva y la cantidad contada. La columna <b>Ref. 2024</b> es lo que había en el último inventario
        (sept. 2024) y sirve de guía para el conteo. Puedes buscar escribiendo el código, el código antiguo, el N/P o leyendo la etiqueta (código de barras o
        RFID).
      </p>
      <AlmacenInventario productos={productos} stock={stock} ubicaciones={ubicaciones} />
    </div>
  );
}
