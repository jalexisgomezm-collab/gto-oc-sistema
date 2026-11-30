"use client";

import { useMemo, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { codigoDesdeLectura } from "@/lib/rfid";

interface Activo {
  id: string;
  codigo: string;
  codigo_2024: string | null;
  cantidad_2024: number | null;
  item_en_grupo: number | null;
  clase: "MUEBLE" | "EQUIPO";
  descripcion: string;
  marca: string | null;
  modelo: string | null;
  n_serie: string | null;
  unidad: string | null;
  area_codigo: string | null;
  responsable: string | null;
  estado: string;
  observaciones: string | null;
  foto_url: string | null;
  fecha_inventario: string | null;
  ultima_verificacion: string | null;
  activo: boolean;
  epc: string | null;
}
interface Area {
  codigo: string;
  nombre: string;
}

const ESTADOS = ["Bueno", "Regular", "Malo", "Sin dato"];
const COLOR: Record<string, string> = {
  Bueno: "bg-verde-claro text-verde-oscuro",
  Regular: "bg-amber-50 text-amber-700",
  Malo: "bg-red-50 text-red-700",
  "Sin dato": "bg-gray-100 text-gray-500"
};
const fecha = (s: string | null) => (s ? new Date(s).toLocaleDateString("es-PE", { timeZone: "America/Lima" }) : "—");

export default function PatrimonioLista({ activos, areas }: { activos: Activo[]; areas: Area[] }) {
  const [lista, setLista] = useState(activos);
  const [area, setArea] = useState("");
  const [clase, setClase] = useState("");
  const [estado, setEstado] = useState("");
  const [busqueda, setBusqueda] = useState("");
  const [agrupar, setAgrupar] = useState(true);
  const [verBajas, setVerBajas] = useState(false);
  const [editando, setEditando] = useState<string | null>(null);
  const [borrador, setBorrador] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [nuevo, setNuevo] = useState<any>(null);
  const escaner = useRef<HTMLInputElement>(null);

  const nombreArea = (c: string | null) => areas.find((a) => a.codigo === c)?.nombre || c || "—";
  const q = codigoDesdeLectura(busqueda).toLowerCase();
  const visibles = lista.filter(
    (a) =>
      (verBajas || a.activo) &&
      (!area || a.area_codigo === area) &&
      (!clase || a.clase === clase) &&
      (!estado || a.estado === estado) &&
      (!q ||
        a.codigo.toLowerCase().includes(q) ||
        (a.codigo_2024 || "").toLowerCase().includes(q) ||
        a.descripcion.toLowerCase().includes(q) ||
        (a.n_serie || "").toLowerCase().includes(q) ||
        (a.marca || "").toLowerCase().includes(q) ||
        (a.responsable || "").toLowerCase().includes(q))
  );

  const grupos = useMemo(() => {
    const m: { clave: string; filas: Activo[] }[] = [];
    const idx: Record<string, number> = {};
    for (const a of visibles) {
      const k = agrupar ? `${a.codigo_2024 || a.codigo}|${a.area_codigo}` : a.id;
      if (idx[k] === undefined) {
        idx[k] = m.length;
        m.push({ clave: k, filas: [] });
      }
      m[idx[k]].filas.push(a);
    }
    return m;
  }, [visibles, agrupar]);

  const activosVigentes = lista.filter((a) => a.activo);
  const verificados = activosVigentes.filter((a) => a.ultima_verificacion).length;
  const porEstado = ESTADOS.map((e) => [e, activosVigentes.filter((a) => a.estado === e).length] as const);

  async function registrar(activo: Activo, tipo: string, detalle: string) {
    const supabase = createClient();
    await supabase.from("patrimonio_movimientos").insert({ activo_id: activo.id, tipo, detalle });
  }

  async function verificar(a: Activo) {
    const ahora = new Date().toISOString();
    const { error } = await createClient().from("patrimonio_activos").update({ ultima_verificacion: ahora }).eq("id", a.id);
    if (error) return setError(error.message);
    await registrar(a, "verificacion", `Verificado en ${nombreArea(a.area_codigo)}`);
    setLista((l) => l.map((x) => (x.id === a.id ? { ...x, ultima_verificacion: ahora } : x)));
    setAviso(`${a.codigo} · ${a.descripcion} verificado.`);
  }

  function escanear(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key !== "Enter") return;
    const cod = codigoDesdeLectura((e.target as HTMLInputElement).value);
    (e.target as HTMLInputElement).value = "";
    const a = lista.find((x) => x.codigo === cod || x.epc === cod);
    if (!a) return setError(`No se encontró el activo ${cod}.`);
    setError(null);
    verificar(a);
  }

  async function guardar() {
    const a = lista.find((x) => x.id === borrador.id)!;
    const cambios: Record<string, any> = {};
    for (const k of ["descripcion", "marca", "modelo", "n_serie", "area_codigo", "responsable", "estado", "observaciones", "activo"])
      if ((borrador[k] ?? null) !== ((a as any)[k] ?? null)) cambios[k] = typeof borrador[k] === "string" ? borrador[k].trim() || null : borrador[k];
    if (Object.keys(cambios).length === 0) return setEditando(null);
    const { error } = await createClient().from("patrimonio_activos").update(cambios).eq("id", a.id);
    if (error) return setError(error.message);
    const det: string[] = [];
    if ("area_codigo" in cambios) det.push(`Traslado: ${nombreArea(a.area_codigo)} → ${nombreArea(cambios.area_codigo)}`);
    if ("estado" in cambios) det.push(`Estado: ${a.estado} → ${cambios.estado}`);
    if ("activo" in cambios) det.push(cambios.activo ? "Reactivado" : "Dado de baja");
    const tipo = "activo" in cambios && !cambios.activo ? "baja" : "area_codigo" in cambios ? "traslado" : "estado" in cambios ? "estado" : "edicion";
    await registrar(a, tipo, det.join(" · ") || `Editado: ${Object.keys(cambios).join(", ")}`);
    setLista((l) => l.map((x) => (x.id === a.id ? { ...x, ...cambios } : x)));
    setEditando(null);
    setAviso(`${a.codigo} actualizado.`);
  }

  async function crear() {
    if (!nuevo?.descripcion?.trim() || !nuevo.area_codigo) return setError("Escribe la descripción y elige el área.");
    const cant = Math.max(1, Number(nuevo.cantidad) || 1);
    const filas = Array.from({ length: cant }, (_, i) => ({
      clase: nuevo.clase,
      descripcion: nuevo.descripcion.trim(),
      marca: nuevo.marca?.trim() || null,
      modelo: nuevo.modelo?.trim() || null,
      n_serie: cant === 1 ? nuevo.n_serie?.trim() || null : null,
      area_codigo: nuevo.area_codigo,
      responsable: nuevo.responsable?.trim() || null,
      estado: nuevo.estado,
      cantidad_2024: null,
      item_en_grupo: i + 1
    }));
    const { data, error } = await createClient().from("patrimonio_activos").insert(filas).select("*");
    if (error) return setError(error.message);
    for (const a of data as Activo[]) await registrar(a, "alta", `Alta en ${nombreArea(a.area_codigo)}`);
    setLista((l) => [...l, ...(data as Activo[])]);
    setAviso(`Se registraron ${cant} activo(s): ${(data as Activo[]).map((a) => a.codigo).join(", ")}.`);
    setNuevo(null);
  }

  const inp = (k: string, ph: string, cls = "") => (
    <input value={borrador?.[k] || ""} onChange={(e) => setBorrador({ ...borrador, [k]: e.target.value })} placeholder={ph} className={`border border-gray-300 rounded-md px-2 py-1 text-xs ${cls}`} />
  );

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-6 gap-3">
        <div className="bg-white border border-gray-200 rounded-lg p-3 col-span-2">
          <p className="text-[11px] uppercase text-gray-400 font-semibold">Unidades vigentes</p>
          <p className="text-lg font-semibold tabular-nums">
            {activosVigentes.length}{" "}
            <span className="text-xs font-normal text-gray-400">
              ({activosVigentes.filter((a) => a.clase === "MUEBLE").length} muebles · {activosVigentes.filter((a) => a.clase === "EQUIPO").length} equipos)
            </span>
          </p>
        </div>
        {porEstado.map(([e, n]) => (
          <button key={e} type="button" onClick={() => setEstado(estado === e ? "" : e)} className={`text-left bg-white border rounded-lg p-3 ${estado === e ? "border-verde" : "border-gray-200"}`}>
            <p className="text-[11px] uppercase text-gray-400 font-semibold">{e}</p>
            <p className="text-lg font-semibold tabular-nums">{n}</p>
          </button>
        ))}
      </div>

      <div className="bg-white border border-gray-200 rounded-lg p-3 flex flex-wrap items-center gap-3">
        <span className="text-sm font-medium text-verde">Verificación</span>
        <input
          ref={escaner}
          onKeyDown={escanear}
          placeholder="Escanea la etiqueta (RFID / código) y presiona Enter"
          className="border border-gray-300 rounded-md px-3 py-1.5 text-sm w-80"
        />
        <span className="text-xs text-gray-500">
          {verificados} de {activosVigentes.length} verificados
        </span>
        <button type="button" onClick={() => setNuevo({ clase: "EQUIPO", estado: "Bueno", cantidad: 1, area_codigo: area })} className="ml-auto text-sm text-verde hover:underline">
          + Registrar activo nuevo
        </button>
      </div>

      {nuevo && (
        <div className="bg-white border border-gray-200 rounded-lg p-4 space-y-2">
          <div className="grid grid-cols-6 gap-2">
            <select value={nuevo.clase} onChange={(e) => setNuevo({ ...nuevo, clase: e.target.value })} className="border border-gray-300 rounded-md px-2 py-1.5 text-sm">
              <option value="EQUIPO">Equipo</option>
              <option value="MUEBLE">Mueble</option>
            </select>
            <input value={nuevo.descripcion || ""} onChange={(e) => setNuevo({ ...nuevo, descripcion: e.target.value })} placeholder="Descripción" className="col-span-3 border border-gray-300 rounded-md px-2 py-1.5 text-sm" />
            <input value={nuevo.marca || ""} onChange={(e) => setNuevo({ ...nuevo, marca: e.target.value })} placeholder="Marca" className="border border-gray-300 rounded-md px-2 py-1.5 text-sm" />
            <input value={nuevo.modelo || ""} onChange={(e) => setNuevo({ ...nuevo, modelo: e.target.value })} placeholder="Modelo" className="border border-gray-300 rounded-md px-2 py-1.5 text-sm" />
            <select value={nuevo.area_codigo || ""} onChange={(e) => setNuevo({ ...nuevo, area_codigo: e.target.value })} className="col-span-2 border border-gray-300 rounded-md px-2 py-1.5 text-sm">
              <option value="">Área…</option>
              {areas.map((a) => (
                <option key={a.codigo} value={a.codigo}>
                  {a.codigo} · {a.nombre}
                </option>
              ))}
            </select>
            <input value={nuevo.n_serie || ""} onChange={(e) => setNuevo({ ...nuevo, n_serie: e.target.value })} placeholder="N.º de serie" className="border border-gray-300 rounded-md px-2 py-1.5 text-sm" />
            <input value={nuevo.responsable || ""} onChange={(e) => setNuevo({ ...nuevo, responsable: e.target.value })} placeholder="Responsable" className="border border-gray-300 rounded-md px-2 py-1.5 text-sm" />
            <select value={nuevo.estado} onChange={(e) => setNuevo({ ...nuevo, estado: e.target.value })} className="border border-gray-300 rounded-md px-2 py-1.5 text-sm">
              {ESTADOS.map((e) => (
                <option key={e}>{e}</option>
              ))}
            </select>
            <input type="number" min="1" value={nuevo.cantidad} onChange={(e) => setNuevo({ ...nuevo, cantidad: e.target.value })} title="Cantidad: se crea un código por unidad" className="border border-gray-300 rounded-md px-2 py-1.5 text-sm" />
          </div>
          <div className="flex gap-3">
            <button type="button" onClick={crear} className="bg-verde text-white text-sm px-3 py-1.5 rounded-md hover:bg-verde-oscuro">Registrar</button>
            <button type="button" onClick={() => setNuevo(null)} className="text-sm text-gray-500 hover:underline">Cancelar</button>
          </div>
        </div>
      )}

      {error && <p className="text-sm text-red-600">{error}</p>}
      {aviso && <p className="text-sm text-verde-oscuro bg-verde-claro rounded-md px-3 py-2">{aviso}</p>}

      <div className="flex flex-wrap items-center gap-2">
        <input value={busqueda} onChange={(e) => setBusqueda(e.target.value)} placeholder="Buscar: código, código 2024, descripción, serie, responsable…" className="border border-gray-300 rounded-md px-3 py-1.5 text-sm w-80" />
        <select value={area} onChange={(e) => setArea(e.target.value)} className="border border-gray-300 rounded-md px-2 py-1.5 text-sm">
          <option value="">Todas las áreas</option>
          {areas.map((a) => (
            <option key={a.codigo} value={a.codigo}>
              {a.codigo} · {a.nombre} ({lista.filter((x) => x.activo && x.area_codigo === a.codigo).length})
            </option>
          ))}
        </select>
        <select value={clase} onChange={(e) => setClase(e.target.value)} className="border border-gray-300 rounded-md px-2 py-1.5 text-sm">
          <option value="">Muebles y equipos</option>
          <option value="MUEBLE">Muebles</option>
          <option value="EQUIPO">Equipos</option>
        </select>
        <label className="text-xs text-gray-600 flex items-center gap-1">
          <input type="checkbox" checked={agrupar} onChange={(e) => setAgrupar(e.target.checked)} /> Agrupar como en 2024
        </label>
        <label className="text-xs text-gray-600 flex items-center gap-1">
          <input type="checkbox" checked={verBajas} onChange={(e) => setVerBajas(e.target.checked)} /> Ver dados de baja
        </label>
        <span className="text-xs text-gray-400">{visibles.length} unidades</span>
      </div>

      <div className="bg-white border border-gray-200 rounded-lg overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-gray-50 text-gray-500 text-xs uppercase">
            <tr>
              <th className="text-left px-3 py-2"></th>
              <th className="text-left px-3 py-2">Código</th>
              <th className="text-left px-3 py-2">Descripción</th>
              <th className="text-left px-3 py-2">Área</th>
              <th className="text-right px-3 py-2">Cant. 2024</th>
              <th className="text-left px-3 py-2">Estado</th>
              <th className="text-left px-3 py-2">Verificado</th>
              <th className="px-3 py-2"></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {grupos.map(({ clave, filas }) => {
              const a = filas[0];
              return (
                <tr key={clave} className={`align-top ${a.activo ? "" : "opacity-50"}`}>
                  <td className="px-3 py-2 w-16">
                    {a.foto_url ? (
                      <a href={a.foto_url} target="_blank" rel="noreferrer">
                        <img src={a.foto_url} alt="" loading="lazy" className="w-14 h-14 object-cover rounded-md border border-gray-200" />
                      </a>
                    ) : (
                      <div className="w-14 h-14 rounded-md bg-gray-100" />
                    )}
                  </td>
                  <td className="px-3 py-2 font-mono text-xs whitespace-nowrap">
                    {filas.map((f) => (
                      <p key={f.id} className="text-verde-oscuro">
                        {f.codigo}
                      </p>
                    ))}
                    {a.codigo_2024 && <p className="text-[10px] text-gray-400 mt-1">2024: {a.codigo_2024}</p>}
                  </td>
                  <td className="px-3 py-2">
                    {editando && filas.some((f) => f.id === editando) ? (
                      <div className="space-y-1">
                        <select value={borrador.id} onChange={(e) => setBorrador({ ...lista.find((x) => x.id === e.target.value)! })} className="border border-gray-300 rounded-md px-2 py-1 text-xs">
                          {filas.map((f) => (
                            <option key={f.id} value={f.id}>
                              Editar {f.codigo}
                            </option>
                          ))}
                        </select>
                        {inp("descripcion", "Descripción", "w-full")}
                        <div className="grid grid-cols-3 gap-1">
                          {inp("marca", "Marca")}
                          {inp("modelo", "Modelo")}
                          {inp("n_serie", "N.º de serie")}
                          <select value={borrador.area_codigo || ""} onChange={(e) => setBorrador({ ...borrador, area_codigo: e.target.value })} className="border border-gray-300 rounded-md px-2 py-1 text-xs">
                            {areas.map((x) => (
                              <option key={x.codigo} value={x.codigo}>
                                {x.codigo} · {x.nombre}
                              </option>
                            ))}
                          </select>
                          <select value={borrador.estado} onChange={(e) => setBorrador({ ...borrador, estado: e.target.value })} className="border border-gray-300 rounded-md px-2 py-1 text-xs">
                            {ESTADOS.map((x) => (
                              <option key={x}>{x}</option>
                            ))}
                          </select>
                          {inp("responsable", "Responsable")}
                        </div>
                        {inp("observaciones", "Observaciones", "w-full")}
                        <label className="text-xs text-gray-600 flex items-center gap-1">
                          <input type="checkbox" checked={!borrador.activo} onChange={(e) => setBorrador({ ...borrador, activo: !e.target.checked })} /> Dar de baja
                        </label>
                        <div className="flex gap-3">
                          <button type="button" onClick={guardar} className="text-verde hover:underline text-sm">Guardar</button>
                          <button type="button" onClick={() => setEditando(null)} className="text-gray-500 hover:underline text-sm">Cancelar</button>
                        </div>
                      </div>
                    ) : (
                      <>
                        <p>{a.descripcion}</p>
                        <p className="text-[11px] text-gray-400">
                          {[a.clase === "MUEBLE" ? "Mueble" : "Equipo", a.marca && `Marca ${a.marca}`, a.modelo, ...filas.map((f) => f.n_serie && `Serie ${f.n_serie}`), a.responsable && `Resp. ${a.responsable}`]
                            .filter(Boolean)
                            .join(" · ")}
                        </p>
                        {a.observaciones && <p className="text-[11px] text-gray-400 line-clamp-2">{a.observaciones}</p>}
                      </>
                    )}
                  </td>
                  <td className="px-3 py-2 text-xs">
                    <span className="font-mono text-gray-400 mr-1">{a.area_codigo}</span>
                    {nombreArea(a.area_codigo)}
                  </td>
                  <td className="px-3 py-2 text-right tabular-nums text-xs">
                    {a.cantidad_2024 ?? "—"}
                    {agrupar && filas.length !== (a.cantidad_2024 ?? filas.length) && <span className="block text-[10px] text-amber-600">aquí {filas.length}</span>}
                  </td>
                  <td className="px-3 py-2">
                    {Array.from(new Set(filas.map((f) => f.estado))).map((e) => (
                      <span key={e} className={`inline-block text-xs px-2 py-0.5 rounded-full mr-1 ${COLOR[e] || ""}`}>
                        {e}
                      </span>
                    ))}
                  </td>
                  <td className="px-3 py-2 text-xs whitespace-nowrap">
                    {filas.map((f) => (
                      <p key={f.id}>
                        {f.ultima_verificacion ? fecha(f.ultima_verificacion) : <button onClick={() => verificar(f)} className="text-verde hover:underline">Verificar</button>}
                      </p>
                    ))}
                  </td>
                  <td className="px-3 py-2 text-right">
                    <button
                      type="button"
                      onClick={() => {
                        setEditando(a.id);
                        setBorrador({ ...a });
                      }}
                      className="text-verde hover:underline text-sm"
                    >
                      Editar
                    </button>
                  </td>
                </tr>
              );
            })}
            {grupos.length === 0 && (
              <tr>
                <td colSpan={8} className="px-4 py-8 text-center text-gray-400">
                  {lista.length === 0 ? "Aún no se ha importado el inventario patrimonial." : "No hay activos con ese filtro."}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
