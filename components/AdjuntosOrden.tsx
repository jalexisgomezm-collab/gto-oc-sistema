"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

export interface AdjuntoOrden {
  id: string;
  tipo: string;
  descripcion: string | null;
  fecha: string | null;
  moneda: string | null;
  monto: number | null;
  numero_operacion: string | null;
  storage_path: string;
  nombre: string;
  subido_nombre: string | null;
  created_at: string;
}

const TIPOS = [
  { value: "PAGO", label: "Constancia de pago" },
  { value: "FACTURA", label: "Factura del proveedor" },
  { value: "GUIA", label: "Guía de remisión / envío" },
  { value: "CONFORMIDAD", label: "Conformidad / acta" },
  { value: "OTRO", label: "Otro documento" }
];
const TIPO_LABEL: Record<string, string> = Object.fromEntries(TIPOS.map((t) => [t.value, t.label]));
const money = (v: number) => v.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const hoy = () => new Date().toISOString().slice(0, 10);

/** Pagos y documentos adjuntos de una orden (constancias de pago, factura, guía, conformidad). */
export default function AdjuntosOrden({
  ordenId,
  numero,
  moneda,
  total,
  adjuntos,
  editable
}: {
  ordenId: string;
  numero: number;
  moneda: string;
  total: number;
  adjuntos: AdjuntoOrden[];
  editable: boolean;
}) {
  const router = useRouter();
  const simbolo = moneda === "DOLARES" ? "US$" : "S/";
  const [abierto, setAbierto] = useState(false);
  const [tipo, setTipo] = useState("PAGO");
  const [fecha, setFecha] = useState(hoy());
  const [monto, setMonto] = useState("");
  const [operacion, setOperacion] = useState("");
  const [descripcion, setDescripcion] = useState("");
  const [archivo, setArchivo] = useState<File | null>(null);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const pagos = adjuntos.filter((a) => a.tipo === "PAGO" && a.monto != null && (!a.moneda || a.moneda === moneda));
  const pagado = Math.round(pagos.reduce((s, a) => s + Number(a.monto || 0), 0) * 100) / 100;
  const saldo = Math.round((Number(total) - pagado) * 100) / 100;

  async function ver(a: AdjuntoOrden) {
    const supabase = createClient();
    const { data, error: err } = await supabase.storage.from("documentos-oc").createSignedUrl(a.storage_path, 300);
    if (err || !data) return setError("No se pudo abrir el archivo");
    window.open(data.signedUrl, "_blank");
  }

  async function quitar(a: AdjuntoOrden) {
    if (!confirm(`¿Quitar "${a.nombre}" de la orden N° ${numero}?`)) return;
    const supabase = createClient();
    const { error: err } = await supabase.from("orden_adjuntos").delete().eq("id", a.id);
    if (err) return setError(err.message);
    if (a.storage_path.startsWith("adjuntos/")) await supabase.storage.from("documentos-oc").remove([a.storage_path]);
    router.refresh();
  }

  async function guardar(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!archivo) return setError("Selecciona el archivo (PDF o foto)");
    if (tipo === "PAGO" && !(Number(monto) > 0)) return setError("Indica el monto pagado");
    setGuardando(true);
    const supabase = createClient();
    try {
      const seguro = archivo.name.replace(/[^a-zA-Z0-9._-]/g, "_");
      const path = `adjuntos/${ordenId}/${crypto.randomUUID()}-${seguro}`;
      const { error: errUp } = await supabase.storage.from("documentos-oc").upload(path, archivo, { upsert: false, contentType: archivo.type || undefined });
      if (errUp) throw new Error(`No se pudo subir el archivo: ${errUp.message}`);
      const { data: perfil } = await supabase.rpc("mi_perfil");
      const fila = Array.isArray(perfil) ? perfil[0] : perfil;
      const { error: errIns } = await supabase.from("orden_adjuntos").insert({
        orden_id: ordenId,
        tipo,
        descripcion: descripcion.trim() || null,
        fecha: fecha || null,
        moneda: monto ? moneda : null,
        monto: monto ? Number(monto) : null,
        numero_operacion: operacion.trim() || null,
        storage_path: path,
        nombre: archivo.name,
        mime: archivo.type || null,
        tamano: archivo.size,
        subido_nombre: fila?.nombre_completo || null
      });
      if (errIns) {
        await supabase.storage.from("documentos-oc").remove([path]);
        throw new Error(errIns.message);
      }
      setAbierto(false);
      setMonto("");
      setOperacion("");
      setDescripcion("");
      setArchivo(null);
      router.refresh();
    } catch (err: any) {
      setError(err.message || "No se pudo guardar");
    } finally {
      setGuardando(false);
    }
  }

  return (
    <div className="bg-white border border-gray-200 rounded-lg p-6 mt-4 space-y-4 text-sm">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold text-gray-700">Pagos y documentos adjuntos</h3>
        {editable && !abierto && (
          <button type="button" onClick={() => setAbierto(true)} className="text-xs text-verde hover:underline">
            + Adjuntar documento
          </button>
        )}
      </div>

      <div className="grid grid-cols-3 gap-3">
        <div className="rounded-md bg-gray-50 px-3 py-2">
          <p className="text-xs text-gray-500">Total de la orden</p>
          <p className="font-semibold">{simbolo} {money(Number(total))}</p>
        </div>
        <div className="rounded-md bg-verde-claro px-3 py-2">
          <p className="text-xs text-gray-500">Pagado</p>
          <p className="font-semibold text-verde-oscuro">{simbolo} {money(pagado)}</p>
        </div>
        <div className={`rounded-md px-3 py-2 ${saldo > 0.009 ? "bg-amber-50" : "bg-gray-50"}`}>
          <p className="text-xs text-gray-500">Saldo por pagar</p>
          <p className={`font-semibold ${saldo > 0.009 ? "text-amber-700" : "text-gray-700"}`}>
            {saldo > 0.009 ? `${simbolo} ${money(saldo)}` : "Pagado"}
          </p>
        </div>
      </div>

      {adjuntos.length === 0 ? (
        <p className="text-xs text-gray-500">Aún no hay constancias de pago ni documentos adjuntos.</p>
      ) : (
        <table className="w-full text-sm border border-gray-100 rounded-md overflow-hidden">
          <thead className="bg-gray-50 text-xs text-gray-500 uppercase">
            <tr>
              <th className="text-left px-3 py-2">Documento</th>
              <th className="text-left px-3 py-2">Fecha</th>
              <th className="text-right px-3 py-2">Monto</th>
              <th className="text-right px-3 py-2"></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {adjuntos.map((a) => (
              <tr key={a.id}>
                <td className="px-3 py-2">
                  <p className="font-medium">{TIPO_LABEL[a.tipo] || a.tipo}</p>
                  {a.numero_operacion && <p className="text-xs text-gray-500">N° de operación: {a.numero_operacion}</p>}
                  {a.descripcion && <p className="text-xs text-gray-500">{a.descripcion}</p>}
                  <p className="text-xs text-gray-400">
                    {a.nombre}
                    {a.subido_nombre ? ` · subido por ${a.subido_nombre}` : ""}
                  </p>
                </td>
                <td className="px-3 py-2 whitespace-nowrap">{a.fecha ? a.fecha.split("-").reverse().join("/") : "—"}</td>
                <td className="px-3 py-2 text-right whitespace-nowrap">
                  {a.monto != null ? `${a.moneda === "DOLARES" ? "US$" : "S/"} ${money(Number(a.monto))}` : "—"}
                </td>
                <td className="px-3 py-2 text-right whitespace-nowrap">
                  <button type="button" onClick={() => ver(a)} className="text-xs text-verde hover:underline">
                    Ver
                  </button>
                  {editable && (
                    <button type="button" onClick={() => quitar(a)} className="text-xs text-red-500 hover:underline ml-3">
                      Quitar
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      {abierto && (
        <form onSubmit={guardar} className="border border-gray-200 rounded-md p-4 space-y-3 bg-gray-50">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-gray-500 mb-1">Tipo de documento</label>
              <select value={tipo} onChange={(e) => setTipo(e.target.value)} className="w-full border border-gray-300 rounded-md px-3 py-2 bg-white">
                {TIPOS.map((t) => (
                  <option key={t.value} value={t.value}>
                    {t.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs text-gray-500 mb-1">Fecha</label>
              <input type="date" value={fecha} onChange={(e) => setFecha(e.target.value)} className="w-full border border-gray-300 rounded-md px-3 py-2" />
            </div>
            <div>
              <label className="block text-xs text-gray-500 mb-1">Monto ({simbolo}){tipo === "PAGO" ? " *" : " (opcional)"}</label>
              <input type="number" step="0.01" min="0" value={monto} onChange={(e) => setMonto(e.target.value)} className="w-full border border-gray-300 rounded-md px-3 py-2" placeholder={tipo === "PAGO" && saldo > 0 ? money(saldo) : ""} />
            </div>
            <div>
              <label className="block text-xs text-gray-500 mb-1">N° de operación / documento (opcional)</label>
              <input value={operacion} onChange={(e) => setOperacion(e.target.value)} className="w-full border border-gray-300 rounded-md px-3 py-2" />
            </div>
          </div>
          <div>
            <label className="block text-xs text-gray-500 mb-1">Detalle (opcional)</label>
            <input value={descripcion} onChange={(e) => setDescripcion(e.target.value)} className="w-full border border-gray-300 rounded-md px-3 py-2" placeholder="Ej.: transferencia Interbank, adelanto 50 %, factura F001-123" />
          </div>
          <div>
            <label className="block text-xs text-gray-500 mb-1">Archivo (PDF o foto) *</label>
            <input type="file" accept="application/pdf,image/*" onChange={(e) => setArchivo(e.target.files?.[0] || null)} className="text-sm" />
          </div>
          {error && <p className="text-xs text-red-600">{error}</p>}
          <div className="flex gap-3 justify-end">
            <button type="button" onClick={() => { setAbierto(false); setError(null); }} className="text-sm text-gray-500 hover:underline">
              Cancelar
            </button>
            <button type="submit" disabled={guardando} className="bg-verde text-white text-sm font-medium px-4 py-2 rounded-md hover:bg-verde-oscuro disabled:opacity-60">
              {guardando ? "Guardando..." : "Guardar"}
            </button>
          </div>
        </form>
      )}
      {!abierto && error && <p className="text-xs text-red-600">{error}</p>}
    </div>
  );
}
