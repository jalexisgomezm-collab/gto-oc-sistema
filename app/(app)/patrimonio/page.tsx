import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { obtenerPerfil } from "@/lib/perfil";
import { traerTodo } from "@/lib/consultas";
import PatrimonioLista from "@/components/PatrimonioLista";

export const dynamic = "force-dynamic";

export default async function PatrimonioPage() {
  const supabase = await createClient();
  const perfil = await obtenerPerfil(supabase);
  if (!perfil?.es_compras) redirect("/solicitudes");
  const [activos, { data: areas }] = await Promise.all([
    traerTodo(
      supabase,
      "patrimonio_activos",
      "id, codigo, codigo_2024, cantidad_2024, item_en_grupo, clase, descripcion, marca, modelo, n_serie, unidad, area_codigo, responsable, estado, observaciones, foto_url, fecha_inventario, ultima_verificacion, activo, epc",
      "codigo"
    ),
    supabase.from("patrimonio_areas").select("codigo, nombre, orden").order("orden", { ascending: true })
  ]);

  return (
    <div>
      <div className="flex items-start justify-between mb-1">
        <h1 className="text-xl font-semibold">Inventario patrimonial</h1>
        <Link href="/importar" className="text-sm text-gray-400 hover:underline">Importar datos</Link>
      </div>
      <p className="text-sm text-gray-500 mb-5">
        Muebles y equipos de GTO. Cada unidad física tiene su código <span className="font-mono">PAT-00001</span> (para la etiqueta RFID) y conserva el
        código y la cantidad medida en el inventario de julio de 2024. Usa <b>Verificar</b> (o escanea la etiqueta) para registrar que el activo sigue en su
        lugar.
      </p>
      <PatrimonioLista activos={activos} areas={areas || []} />
    </div>
  );
}
