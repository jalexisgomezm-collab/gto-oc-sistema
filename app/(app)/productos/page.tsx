import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import ProductosLista from "@/components/ProductosLista";
import { traerTodo as todos } from "@/lib/consultas";

export default async function ProductosPage() {
  const supabase = await createClient();
  const [productos, { data: familias }, stock] = await Promise.all([
    todos(supabase, "catalogo_productos", "id, descripcion, um, codigo, familia, activo, imagen_url, categoria, marca, n_parte, codigo_anterior, tipo_existencia", "codigo"),
    supabase.from("catalogo_familias").select("codigo, nombre").order("orden", { ascending: true }),
    todos(supabase, "almacen_stock_total", "producto_id, stock")
  ]);
  const stockPor: Record<string, number> = {};
  for (const s of stock) stockPor[s.producto_id] = Number(s.stock);
  const lista = productos.map((p) => ({ ...p, stock: stockPor[p.id] ?? null }));

  return (
    <div>
      <div className="flex items-start justify-between mb-1">
        <h1 className="text-xl font-semibold">Catálogo de productos</h1>
        <Link href="/productos/clasificacion" className="text-sm text-verde hover:underline">Clasificación técnica</Link>
      </div>
      <p className="text-sm text-gray-500 mb-6">
        Cada producto tiene un <b>código único</b> <span className="font-mono">PRD-00001</span> que no cambia nunca y que también se graba en la
        etiqueta RFID. La clasificación va aparte en tres niveles (tipo de existencia SUNAT → familia técnica → subfamilia) y se puede cambiar sin
        tocar el código.
      </p>
      <ProductosLista productos={lista} familias={familias || []} />
    </div>
  );
}
