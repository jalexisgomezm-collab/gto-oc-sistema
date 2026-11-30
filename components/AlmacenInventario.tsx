"use client";

import { useMemo, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { codigoDesdeLectura } from "@/lib/rfid";

interface Producto {
  id: string;
  codigo: string;
  codigo_anterior: string | null;
  descripcion: string;
  um: string;
  categoria: string | null;
  familia: string | null;
  n_parte: string | null;
  marca: string | null;
  imagen_url: string | null;
  stock_minimo: number | null;
  stock_ref_2024: number | null;
  ubicacion_ref_2024: string | null;
  costo_ref: number | null;
  activo: boolean;
}
interface Stock {
  producto_id: string;
  ubicacion_id: string;
  cantidad: number;
  actualizado: string;
}
interface Ubicacion {
  id: string;
  codigo: string;
  nombre: string;
  almacen: string | null;
  zona: string | null;
  estante: string | null;
  nivel: string | null;
  activo: boolean;
}

const TIPOS = [
  { v: "inventario", t: "Conteo (deja la cantidad contada)" },
  { v: "ingreso", t: "Ingreso (+)" },
  { v: "salida", t: "Salida (−)" }
];

export function nombreUbicacion(u?: Ubicacion | null) {
  if (!u) return "—";
  return [u.nombre, u.zona, u.estante && `Est. ${u.estante}`, u.nivel && `Niv. ${u.nivel}`].filter(Boolean).join(" · ");
}

export default function AlmacenInventario({ productos, stock, ubicaciones }: { productos: Producto[]; stock: Stock[]; ubicaciones: Ubicacion[] }) {
  const [filas, setFilas] = useState<Stock[]>(stock);
  const [busqueda, setBusqueda] = useState("");
  const [categoria, setCategoria] = useState("");
  const [vista, setVista] = useState<"todos" | "ref" | "contados" | "pendientes" | "bajo">("ref");
  const [limite, setLimite] = useState(100);
  const [abierto, setAbierto] = useState<string | null>(null);
  const [form, setForm] = useState({ ubicacion: "", tipo: "inventario", cantidad: "", referencia: "", observacion: "" });
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const buscador = useRef<HTMLInputElement>(null);

  const ubic = useMemo(() => Object.fromEntries(ubicaciones.map((u) => [u.id, u])), [ubicaciones]);
  const porProducto = useMemo(() => {
    const m: Record<string, Stock[]> = {};
    for (const s of filas) (m[s.producto_id] ||= []).push(s);
    return m;
  }, [filas]);
  const total = (id: string) => (porProducto[id] || []).reduce((a, s) => a + Number(s.cantidad), 0);
  const categorias = useMemo(
    () => Array.from(new Set(productos.map((p) => `${p.familia || "OTR"} · ${p.categoria || "—"}`))).sort() as string[],
    [productos]
  );

  const q = codigoDesdeLectura(busqueda).toLowerCase();
  const visibles = productos.filter((p) => {
    if (categoria && `${p.familia || "OTR"} · ${p.categoria || "—"}` !== categoria && (p.familia || "OTR") !== categoria) return false;
    const contado = !!porProducto[p.id];
    if (vista === "ref" && !(Number(p.stock_ref_2024) > 0) && !contado) return false;
    if (vista === "contados" && !contado) return false;
    if (vista === "pendientes" && (contado || !(Number(p.stock_ref_2024) > 0))) return false;
    if (vista === "bajo" && !(p.stock_minimo != null && contado && total(p.id) < Number(p.stock_minimo))) return false;
    if (!q) return true;
    return (
      p.codigo.toLowerCase() === q ||
      p.descripcion.toLowerCase().includes(q) ||
      p.codigo.toLowerCase().includes(q) ||
      (p.codigo_anterior || "").toLowerCase().includes(q) ||
      (p.n_parte || "").toLowerCase().includes(q) ||
      (p.ubicacion_ref_2024 || "").toLowerCase().includes(q)
    );
  });

  const conRef = productos.filter((p) => Number(p.stock_ref_2024) > 0).length;
  const contados = Object.keys(porProducto).length;
  const contadosDeRef = productos.filter((p) => Number(p.stock_ref_2024) > 0 && porProducto[p.id]).length;

  function abrir(p: Producto) {
    setAbierto(p.id);
    const primera = porProducto[p.id]?.[0]?.ubicacion_id || form.ubicacion || "";
    setForm({ ubicacion: primera, tipo: "inventario", cantidad: "", referencia: "", observacion: "" });
    setError(null);
  }

  async function guardar(p: Producto) {
    if (!form.ubicacion) return setError("Elige la ubicación.");
    const cant = Number(form.cantidad);
    if (form.cantidad === "" || isNaN(cant) || cant < 0) return setError("Escribe una cantidad válida.");
    setGuardando(true);
    setError(null);
    const supabase = createClient();
    const { data, error } = await supabase.rpc("almacen_registrar", {
      p_producto: p.id,
      p_ubicacion: form.ubicacion,
      p_tipo: form.tipo,
      p_cantidad: cant,
      p_referencia: form.referencia || null,
      p_observacion: form.observacion || null
    });
    setGuardando(false);
    if (error) return setError(error.message);
    const saldo = Number(data);
    setFilas((prev) => {
      const otras = prev.filter((s) => !(s.producto_id === p.id && s.ubicacion_id === form.ubicacion));
      return [...otras, { producto_id: p.id, ubicacion_id: form.ubicacion, cantidad: saldo, actualizado: new Date().toISOString() }];
    });
    setAviso(`${p.codigo}: ${saldo} ${p.um} en ${nombreUbicacion(ubic[form.ubicacion])}.`);
    setAbierto(null);
    setBusqueda("");
    buscador.current?.focus();
  }

  const Pill = ({ v, t }: { v: typeof vista; t: string }) => (
    <button
      type="button"
      onClick={() => setVista(v)}
      className={`text-xs px-2.5 py-1 rounded-full border ${vista === v ? "bg-verde text-white border-verde" : "border-gray-300 text-gray-600 hover:bg-gray-50"}`}
    >
      {t}
    </button>
  );

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-4 gap-3">
        {[
          ["Productos en catálogo", productos.length],
          ["Con stock en 2024", conRef],
          ["Ya contados (nuevo inventario)", contados],
          ["Avance del conteo", conRef ? `${Math.round((contadosDeRef / conRef) * 100)} %` : "—"]
        ].map(([t, v]) => (
          <div key={t as string} className="bg-white border border-gray-200 rounded-lg p-3">
            <p className="text-[11px] uppercase text-gray-400 font-semibold">{t}</p>
            <p className="text-lg font-semibold tabular-nums">{v}</p>
          </div>
        ))}
      </div>

      {ubicaciones.length === 0 && (
        <p className="text-sm bg-amber-50 text-amber-800 rounded-md px-3 py-2">Primero crea las ubicaciones del almacén en «Ubicaciones».</p>
      )}
      {aviso && <p className="text-sm text-verde-oscuro bg-verde-claro rounded-md px-3 py-2">{aviso}</p>}

      <div className="flex flex-wrap items-center gap-2">
        <input
          ref={buscador}
          autoFocus
          value={busqueda}
          onChange={(e) => {
            setBusqueda(e.target.value);
            setLimite(100);
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter" && visibles.length === 1) abrir(visibles[0]);
          }}
          placeholder="Buscar o escanear: PRD-00001, código antiguo, N/P, descripción, etiqueta RFID…"
          className="border border-gray-300 rounded-md px-3 py-1.5 text-sm w-96"
        />
        <select value={categoria} onChange={(e) => setCategoria(e.target.value)} className="border border-gray-300 rounded-md px-2 py-1.5 text-sm">
          <option value="">Todas las familias</option>
          {Array.from(new Set(categorias.map((c) => c.split(" · ")[0]))).map((f) => (
            <optgroup key={f} label={f}>
              <option value={f}>{f} · (toda la familia)</option>
              {categorias
                .filter((c) => c.startsWith(f + " · "))
                .map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
            </optgroup>
          ))}
        </select>
        <Pill v="ref" t="Con stock 2024 o contados" />
        <Pill v="pendientes" t="Pendientes de contar" />
        <Pill v="contados" t="Contados" />
        <Pill v="bajo" t="Bajo stock mínimo" />
        <Pill v="todos" t="Todo el catálogo" />
        <span className="text-xs text-gray-400">{visibles.length} productos</span>
      </div>

      <div className="bg-white border border-gray-200 rounded-lg overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-gray-50 text-gray-500 text-xs uppercase">
            <tr>
              <th className="text-left px-3 py-2">Código</th>
              <th className="text-left px-3 py-2"></th>
              <th className="text-left px-3 py-2">Descripción</th>
              <th className="text-left px-3 py-2">U.M.</th>
              <th className="text-right px-3 py-2">Ref. 2024</th>
              <th className="text-left px-3 py-2">Ubicación nueva</th>
              <th className="text-right px-3 py-2">Stock</th>
              <th className="px-3 py-2"></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {visibles.slice(0, limite).map((p) => {
              const st = porProducto[p.id] || [];
              const tot = total(p.id);
              return (
                <tr key={p.id} className="align-top">
                  <td className="px-3 py-2 font-mono text-xs text-verde-oscuro whitespace-nowrap">
                    {p.codigo}
                    {p.codigo_anterior && <span className="block text-[10px] text-gray-400">{p.codigo_anterior}</span>}
                  </td>
                  <td className="px-3 py-2 w-12">
                    {p.imagen_url ? (
                      <a href={p.imagen_url} target="_blank" rel="noreferrer">
                        <img src={p.imagen_url} alt="" loading="lazy" className="w-10 h-10 object-cover rounded-md border border-gray-200" />
                      </a>
                    ) : (
                      <div className="w-10 h-10 rounded-md bg-gray-100" />
                    )}
                  </td>
                  <td className="px-3 py-2">
                    <p>{p.descripcion}</p>
                    <p className="text-[11px] text-gray-400">{[p.familia && `${p.familia} · ${p.categoria || ""}`, p.n_parte && `N/P ${p.n_parte}`, p.marca].filter(Boolean).join(" · ")}</p>
                    {abierto === p.id && (
                      <div className="mt-2 p-3 bg-gray-50 border border-gray-200 rounded-md space-y-2">
                        <div className="grid grid-cols-12 gap-2">
                          <select
                            value={form.ubicacion}
                            onChange={(e) => setForm({ ...form, ubicacion: e.target.value })}
                            className="col-span-5 border border-gray-300 rounded-md px-2 py-1 text-sm"
                          >
                            <option value="">Ubicación…</option>
                            {ubicaciones
                              .filter((u) => u.activo)
                              .map((u) => (
                                <option key={u.id} value={u.id}>
                                  {u.codigo} · {nombreUbicacion(u)}
                                </option>
                              ))}
                          </select>
                          <select
                            value={form.tipo}
                            onChange={(e) => setForm({ ...form, tipo: e.target.value })}
                            className="col-span-4 border border-gray-300 rounded-md px-2 py-1 text-sm"
                          >
                            {TIPOS.map((t) => (
                              <option key={t.v} value={t.v}>
                                {t.t}
                              </option>
                            ))}
                          </select>
                          <input
                            autoFocus
                            type="number"
                            min="0"
                            step="any"
                            value={form.cantidad}
                            onChange={(e) => setForm({ ...form, cantidad: e.target.value })}
                            onKeyDown={(e) => e.key === "Enter" && guardar(p)}
                            placeholder={`Cantidad (${p.um})`}
                            className="col-span-3 border border-gray-300 rounded-md px-2 py-1 text-sm"
                          />
                          <input
                            value={form.referencia}
                            onChange={(e) => setForm({ ...form, referencia: e.target.value })}
                            placeholder="Referencia (OC, RQ, OT, guía…)"
                            className="col-span-5 border border-gray-300 rounded-md px-2 py-1 text-sm"
                          />
                          <input
                            value={form.observacion}
                            onChange={(e) => setForm({ ...form, observacion: e.target.value })}
                            placeholder="Observación"
                            className="col-span-7 border border-gray-300 rounded-md px-2 py-1 text-sm"
                          />
                        </div>
                        {error && <p className="text-xs text-red-600">{error}</p>}
                        <div className="flex gap-3">
                          <button
                            type="button"
                            disabled={guardando}
                            onClick={() => guardar(p)}
                            className="bg-verde text-white text-sm px-3 py-1.5 rounded-md hover:bg-verde-oscuro disabled:opacity-60"
                          >
                            {guardando ? "Guardando…" : "Guardar"}
                          </button>
                          <button type="button" onClick={() => setAbierto(null)} className="text-sm text-gray-500 hover:underline">
                            Cancelar
                          </button>
                        </div>
                      </div>
                    )}
                  </td>
                  <td className="px-3 py-2 text-xs">{p.um}</td>
                  <td className="px-3 py-2 text-right text-xs tabular-nums whitespace-nowrap">
                    {p.stock_ref_2024 != null ? Number(p.stock_ref_2024) : "—"}
                    {p.ubicacion_ref_2024 && <span className="block text-[10px] text-gray-400">{p.ubicacion_ref_2024}</span>}
                  </td>
                  <td className="px-3 py-2 text-xs">
                    {st.length === 0 ? (
                      <span className="text-gray-300">Sin contar</span>
                    ) : (
                      st.map((s) => (
                        <p key={s.ubicacion_id} className="whitespace-nowrap">
                          <span className="font-mono text-[10px] text-gray-400 mr-1">{ubic[s.ubicacion_id]?.codigo}</span>
                          {nombreUbicacion(ubic[s.ubicacion_id])}: <b className="tabular-nums">{Number(s.cantidad)}</b>
                        </p>
                      ))
                    )}
                  </td>
                  <td
                    className={`px-3 py-2 text-right tabular-nums font-semibold ${
                      p.stock_minimo != null && st.length && tot < Number(p.stock_minimo) ? "text-red-600" : ""
                    }`}
                  >
                    {st.length ? tot : "—"}
                  </td>
                  <td className="px-3 py-2 text-right">
                    <button type="button" onClick={() => abrir(p)} className="text-verde hover:underline text-sm whitespace-nowrap">
                      {st.length ? "Mover" : "Contar"}
                    </button>
                  </td>
                </tr>
              );
            })}
            {visibles.length === 0 && (
              <tr>
                <td colSpan={8} className="px-4 py-8 text-center text-gray-400">
                  No hay productos con ese filtro.
                </td>
              </tr>
            )}
          </tbody>
        </table>
        {visibles.length > limite && (
          <div className="px-4 py-3 border-t border-gray-100 text-center">
            <button type="button" onClick={() => setLimite((l) => l + 200)} className="text-sm text-verde hover:underline">
              Mostrar más ({visibles.length - limite} restantes)
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
