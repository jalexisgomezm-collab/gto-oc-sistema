import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { obtenerPerfil } from "@/lib/perfil";
import ImportarInventarios from "@/components/ImportarInventarios";

export default async function ImportarPage() {
  const supabase = await createClient();
  const perfil = await obtenerPerfil(supabase);
  if (!perfil?.es_compras) redirect("/solicitudes");
  return (
    <div>
      <h1 className="text-xl font-semibold mb-1">Importar inventarios</h1>
      <p className="text-sm text-gray-500 mb-5">
        Carga los archivos preparados del catálogo de productos (<span className="font-mono">catalogo.json</span>) y del inventario patrimonial (
        <span className="font-mono">patrimonio.json</span>). Se puede repetir sin duplicar: los productos que ya existen solo se completan.
      </p>
      <ImportarInventarios />
    </div>
  );
}
