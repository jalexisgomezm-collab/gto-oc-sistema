import { createClient } from "@/lib/supabase/server";
import ProyectosSoloLectura from "@/components/ProyectosSoloLectura";

export default async function ProyectosPage() {
  const supabase = await createClient();
  const { data: proyectos } = await supabase
    .from("proyectos")
    .select("id, nombre, tipo, clase, cliente, numero_orden_trabajo, estado, sincronizado_at")
    .order("created_at", { ascending: false });
  const ult = (proyectos || []).reduce<string | null>((m, p: any) => (p.sincronizado_at && (!m || p.sincronizado_at > m) ? p.sincronizado_at : m), null);
  const actualizado = ult ? new Date(ult).toLocaleString("es-PE", { timeZone: "America/Lima" }) : null;

  return (
    <div>
      <h1 className="text-xl font-semibold mb-6">OT y PI (desde el Maestro)</h1>
      <ProyectosSoloLectura proyectos={(proyectos as any) || []} actualizado={actualizado} />
    </div>
  );
}
