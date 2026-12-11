import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import ProveedoresLista, { type ProveedorFila } from "@/components/ProveedoresLista";

export default async function ProveedoresPage() {
  const supabase = await createClient();
  const [{ data: proveedores }, { data: ordenes }] = await Promise.all([
    supabase
      .from("proveedores")
      .select("id, razon_social, ruc, codigo_proveedor, contacto, telefono, email, direccion, activo, rubro, web, nombre_comercial, cuentas_bancarias(id)")
      .order("razon_social", { ascending: true }),
    supabase.from("ordenes_compra").select("proveedor_id, fecha_emision, estado").neq("estado", "anulada")
  ]);

  const stats = new Map<string, { n: number; ultima: string | null }>();
  for (const o of (ordenes as any[]) || []) {
    const s = stats.get(o.proveedor_id) || { n: 0, ultima: null };
    s.n += 1;
    if (o.fecha_emision && (!s.ultima || o.fecha_emision > s.ultima)) s.ultima = o.fecha_emision;
    stats.set(o.proveedor_id, s);
  }

  const filas: ProveedorFila[] = ((proveedores as any[]) || []).map((p) => ({
    id: p.id,
    razon_social: p.razon_social,
    ruc: p.ruc,
    codigo_proveedor: p.codigo_proveedor,
    nombre_comercial: p.nombre_comercial,
    contacto: p.contacto,
    telefono: p.telefono,
    email: p.email,
    direccion: p.direccion,
    rubro: p.rubro,
    web: p.web,
    activo: p.activo,
    cuentas: (p.cuentas_bancarias || []).length,
    ordenes: stats.get(p.id)?.n || 0,
    ultima_orden: stats.get(p.id)?.ultima || null
  }));

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-xl font-semibold">Proveedores</h1>
        <Link href="/proveedores/nuevo" className="bg-verde text-white text-sm font-medium px-4 py-2 rounded-md hover:bg-verde-oscuro">
          + Nuevo proveedor
        </Link>
      </div>
      <ProveedoresLista proveedores={filas} />
    </div>
  );
}
