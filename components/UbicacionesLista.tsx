"use client";

import { useState } from "react";
import { createClient } from "@/lib/supabase/client";

interface Ubicacion {
  id: string;
  codigo: string;
  nombre: string;
  almacen: string | null;
  zona: string | null;
  estante: string | null;
  nivel: string | null;
  observaciones: string | null;
  activo: boolean;
  epc: string | null;
}

const VACIA = { nombre: "", almacen: "", zona: "", estante: "", nivel: "", observaciones: "" };

export default function UbicacionesLista({ ubicaciones, productosPor }: { ubicaciones: Ubicacion[]; productosPor: Record<string, number> }) {
  const [lista, setLista] = useState(ubicaciones);
  const [nueva, setNueva] = useState({ ...VACIA });
  const [editando, setEditando] = useState<string | null>(null);
  const [borrador, setBorrador] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);
  const [guardando, setGuardando] = useState(false);
  const [seleccion, setSeleccion] = useState<Record<string, boolean>>({});

  const limpiar = (o: any) =>
    Object.fromEntries(Object.entries(o).map(([k, v]) => [k, typeof v === "string" ? (v.trim() ? v.trim().toUpperCase() : null) : v]));

  async function crear(e: React.FormEvent) {
    e.preventDefault();
    if (!nueva.nombre.trim()) return;
    setGuardando(true);
    setError(null);
    const { data, error } = await createClient().from("almacen_ubicaciones").insert(limpiar(nueva)).select("*").single();
    setGuardando(false);
    if (error) return setError(error.message);
    setLista((l) => [...l, data as Ubicacion]);
    setNueva({ ...VACIA, nombre: nueva.nombre, almacen: nueva.almacen, zona: nueva.zona, estante: nueva.estante });
  }

  async function guardar() {
    setGuardando(true);
    const { id, codigo, epc, ...resto } = borrador;
    const { data, error } = await createClient().from("almacen_ubicaciones").update(limpiar(resto)).eq("id", id).select("*").single();
    setGuardando(false);
    if (error) return setError(error.message);
    setLista((l) => l.map((u) => (u.id === id ? (data as Ubicacion) : u)));
    setEditando(null);
  }

  function imprimir() {
    const elegidas = lista.filter((u) => seleccion[u.id]);
    const w = window.open("", "_blank");
    if (!w) return;
    w.document.write(`<html><head><title>Etiquetas de ubicación</title><style>
      body{font-family:Arial,sans-serif;margin:10mm} .e{display:inline-block;width:60mm;height:30mm;border:1px solid #333;margin:2mm;padding:3mm;box-sizing:border-box;vertical-align:top}
      .c{font:bold 18pt monospace} .n{font-size:9pt;margin-top:2mm} .x{font:7pt monospace;color:#555;margin-top:2mm}</style></head><body>
      ${elegidas
        .map(
          (u) =>
            `<div class="e"><div class="c">${u.codigo}</div><div class="n">${[u.nombre, u.zona, u.estante && "Est. " + u.estante, u.nivel && "Niv. " + u.nivel]
              .filter(Boolean)
              .join(" · ")}</div><div class="x">EPC ${u.epc || ""}</div></div>`
        )
        .join("")}<script>window.print()</script></body></html>`);
    w.document.close();
  }

  const campo = (o: any, set: (v: any) => void, k: string, ph: string, cls = "") => (
    <input value={o[k] || ""} onChange={(e) => set({ ...o, [k]: e.target.value })} placeholder={ph} className={`border border-gray-300 rounded-md px-2 py-1.5 text-sm ${cls}`} />
  );

  return (
    <div className="space-y-5">
      <form onSubmit={crear} className="bg-white border border-gray-200 rounded-lg p-5 space-y-3">
        <h2 className="text-sm font-semibold text-verde">Nueva ubicación</h2>
        <div className="grid grid-cols-6 gap-2">
          {campo(nueva, setNueva, "nombre", "Nombre (ej. Almacén principal)", "col-span-2")}
          {campo(nueva, setNueva, "zona", "Zona (ej. A)")}
          {campo(nueva, setNueva, "estante", "Estante (ej. 03)")}
          {campo(nueva, setNueva, "nivel", "Nivel (ej. 2)")}
          <button disabled={guardando || !nueva.nombre.trim()} className="bg-verde text-white text-sm rounded-md hover:bg-verde-oscuro disabled:opacity-60">
            Agregar
          </button>
          {campo(nueva, setNueva, "almacen", "Almacén / sede (opcional)", "col-span-2")}
          {campo(nueva, setNueva, "observaciones", "Observaciones", "col-span-4")}
        </div>
        <p className="text-[11px] text-gray-400">
          Después de agregar, los datos se quedan para crear rápido el siguiente nivel o estante. El código UBI se asigna solo.
        </p>
      </form>
      {error && <p className="text-sm text-red-600">{error}</p>}

      <div className="flex items-center gap-3">
        <button type="button" onClick={imprimir} disabled={!Object.values(seleccion).some(Boolean)} className="text-sm text-verde hover:underline disabled:text-gray-300">
          Imprimir etiquetas seleccionadas
        </button>
        <button type="button" onClick={() => setSeleccion(Object.fromEntries(lista.map((u) => [u.id, true])))} className="text-xs text-gray-500 hover:underline">
          Seleccionar todas
        </button>
      </div>

      <div className="bg-white border border-gray-200 rounded-lg overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-gray-50 text-gray-500 text-xs uppercase">
            <tr>
              <th className="px-3 py-2"></th>
              <th className="text-left px-3 py-2">Código</th>
              <th className="text-left px-3 py-2">Ubicación</th>
              <th className="text-left px-3 py-2">Almacén</th>
              <th className="text-right px-3 py-2">Productos</th>
              <th className="text-left px-3 py-2">EPC (RFID)</th>
              <th className="px-3 py-2"></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {lista.map((u) =>
              editando === u.id ? (
                <tr key={u.id} className="bg-gray-50">
                  <td></td>
                  <td className="px-3 py-2 font-mono text-xs">{u.codigo}</td>
                  <td className="px-3 py-2" colSpan={4}>
                    <div className="grid grid-cols-6 gap-1">
                      {campo(borrador, setBorrador, "nombre", "Nombre", "col-span-2")}
                      {campo(borrador, setBorrador, "zona", "Zona")}
                      {campo(borrador, setBorrador, "estante", "Estante")}
                      {campo(borrador, setBorrador, "nivel", "Nivel")}
                      {campo(borrador, setBorrador, "almacen", "Almacén")}
                      <label className="col-span-6 text-xs text-gray-600 flex items-center gap-1">
                        <input type="checkbox" checked={borrador.activo} onChange={(e) => setBorrador({ ...borrador, activo: e.target.checked })} /> Activa
                      </label>
                    </div>
                  </td>
                  <td className="px-3 py-2 text-right whitespace-nowrap">
                    <button onClick={guardar} disabled={guardando} className="text-verde hover:underline mr-2">Guardar</button>
                    <button onClick={() => setEditando(null)} className="text-gray-500 hover:underline">Cancelar</button>
                  </td>
                </tr>
              ) : (
                <tr key={u.id} className={u.activo ? "" : "opacity-50"}>
                  <td className="px-3 py-2">
                    <input type="checkbox" checked={!!seleccion[u.id]} onChange={(e) => setSeleccion({ ...seleccion, [u.id]: e.target.checked })} />
                  </td>
                  <td className="px-3 py-2 font-mono text-xs text-verde-oscuro">{u.codigo}</td>
                  <td className="px-3 py-2">{[u.nombre, u.zona && `Zona ${u.zona}`, u.estante && `Est. ${u.estante}`, u.nivel && `Niv. ${u.nivel}`].filter(Boolean).join(" · ")}</td>
                  <td className="px-3 py-2 text-xs text-gray-500">{u.almacen || "—"}</td>
                  <td className="px-3 py-2 text-right tabular-nums">{productosPor[u.id] || 0}</td>
                  <td className="px-3 py-2 font-mono text-[10px] text-gray-400">{u.epc}</td>
                  <td className="px-3 py-2 text-right">
                    <button
                      onClick={() => {
                        setEditando(u.id);
                        setBorrador({ ...u });
                      }}
                      className="text-verde hover:underline text-sm"
                    >
                      Editar
                    </button>
                  </td>
                </tr>
              )
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
