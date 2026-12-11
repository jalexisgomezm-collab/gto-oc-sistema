"use client";

import Link from "next/link";
import { useMemo, useState } from "react";

export interface OrdenFila {
  id: string;
  numero: number;
  tipo: string;
  fecha_emision: string | null;
  moneda: string;
  total: number;
  estado: string;
  proveedor: string;
  ruc: string;
  ot: string;
  ot_nombre: string;
  comprador: string;
  doc_relacionado: string;
  solicitud: number | null;
  historico: boolean;
  items: string;
  pagado: number;
  adjuntos: number;
}

const norm = (s: string | null | undefined) =>
  (s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
const money = (v: number) => v.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const sim = (m: string) => (m === "DOLARES" ? "US$" : "S/");
const fdate = (d: string | null) => (d ? d.slice(0, 10).split("-").reverse().join("/") : "—");
const MESES = ["Ene", "Feb", "Mar", "Abr", "May", "Jun", "Jul", "Ago", "Set", "Oct", "Nov", "Dic"];

function estadoPago(o: OrdenFila): "PAGADO" | "PARCIAL" | "PENDIENTE" {
  if (o.pagado <= 0.009) return "PENDIENTE";
  return o.pagado + 0.009 >= Number(o.total) ? "PAGADO" : "PARCIAL";
}

const CAMPOS = [
  { value: "todo", label: "Todos los campos" },
  { value: "numero", label: "N.º de orden" },
  { value: "proveedor", label: "Proveedor / RUC" },
  { value: "items", label: "Producto / código" },
  { value: "ot", label: "OT / PI" },
  { value: "doc", label: "Cotización / doc. relacionado / SP" },
  { value: "comprador", label: "Comprador" }
];

function L({ t, children }: { t: string; children: React.ReactNode }) {
  return <label className="flex flex-col gap-1 min-w-0"><span className="text-xs text-gray-500">{t}</span>{children}</label>;
}

export default function OrdenesLista({ ordenes }: { ordenes: OrdenFila[] }) {
  const [q, setQ] = useState("");
  const [campo, setCampo] = useState("todo");
  const [tipo, setTipo] = useState("");
  const [estado, setEstado] = useState("vigentes");
  const [moneda, setMoneda] = useState("");
  const [pago, setPago] = useState("");
  const [ot, setOt] = useState("");
  const [anio, setAnio] = useState("");
  const [mes, setMes] = useState("");
  const [desde, setDesde] = useState("");
  const [hasta, setHasta] = useState("");
  const [origen, setOrigen] = useState("");
  const [orden, setOrden] = useState("numero");
  const [limite, setLimite] = useState(100);

  const anios = useMemo(() => [...new Set(ordenes.map((o) => (o.fecha_emision || "").slice(0, 4)).filter(Boolean))].sort().reverse(), [ordenes]);
  const ots = useMemo(() => {
    const m = new Map<string, string>();
    for (const o of ordenes) if (o.ot) m.set(o.ot, o.ot_nombre);
    return [...m.entries()].sort((a, b) => b[0].localeCompare(a[0]));
  }, [ordenes]);
  const estados = useMemo(() => [...new Set(ordenes.map((o) => o.estado))].sort(), [ordenes]);

  const filtradas = useMemo(() => {
    const palabras = norm(q).split(/\s+/).filter(Boolean);
    const textos = (o: OrdenFila): string => {
      switch (campo) {
        case "numero": return `${o.tipo === "SERVICIO" ? "os" : "oc"} ${o.numero}`;
        case "proveedor": return `${o.proveedor} ${o.ruc}`;
        case "items": return o.items;
        case "ot": return `${o.ot} ${o.ot_nombre}`;
        case "doc": return `${o.doc_relacionado} sp ${o.solicitud ?? ""}`;
        case "comprador": return o.comprador;
        default: return `${o.tipo === "SERVICIO" ? "os" : "oc"} ${o.numero} ${o.proveedor} ${o.ruc} ${o.items} ${o.ot} ${o.ot_nombre} ${o.doc_relacionado} sp ${o.solicitud ?? ""} ${o.comprador}`;
      }
    };
    const lista = ordenes.filter((o) => {
      if (palabras.length) {
        if (campo === "numero" && /^\d+$/.test(q.trim())) { if (String(o.numero) !== q.trim()) return false; }
        else { const t = norm(textos(o)); if (!palabras.every((w) => t.includes(w))) return false; }
      }
      const f = o.fecha_emision || "";
      return (
        (!tipo || o.tipo === tipo) &&
        (estado === "todas" || (estado === "vigentes" ? o.estado !== "anulada" : o.estado === estado)) &&
        (!moneda || o.moneda === moneda) &&
        (!pago || estadoPago(o) === pago) &&
        (!ot || (ot === "__sin" ? !o.ot : o.ot === ot)) &&
        (!anio || f.startsWith(anio)) &&
        (!mes || f.slice(5, 7) === mes) &&
        (!desde || f >= desde) &&
        (!hasta || f <= hasta) &&
        (!origen || (origen === "historico" ? o.historico : !o.historico))
      );
    });
    const cmp: Record<string, (a: OrdenFila, b: OrdenFila) => number> = {
      numero: (a, b) => b.numero - a.numero,
      fecha: (a, b) => (b.fecha_emision || "").localeCompare(a.fecha_emision || "") || b.numero - a.numero,
      monto: (a, b) => Number(b.total) - Number(a.total),
      proveedor: (a, b) => a.proveedor.localeCompare(b.proveedor) || b.numero - a.numero
    };
    return lista.sort(cmp[orden] || cmp.numero);
  }, [ordenes, q, campo, tipo, estado, moneda, pago, ot, anio, mes, desde, hasta, origen, orden]);

  const totales = useMemo(() => {
    const t: Record<string, { total: number; pagado: number }> = {};
    for (const o of filtradas) {
      if (o.estado === "anulada") continue;
      t[o.moneda] = t[o.moneda] || { total: 0, pagado: 0 };
      t[o.moneda].total += Number(o.total);
      t[o.moneda].pagado += Math.min(o.pagado, Number(o.total));
    }
    return t;
  }, [filtradas]);

  const hayFiltros = q || campo !== "todo" || tipo || estado !== "vigentes" || moneda || pago || ot || anio || mes || desde || hasta || origen;
  const limpiar = () => { setQ(""); setCampo("todo"); setTipo(""); setEstado("vigentes"); setMoneda(""); setPago(""); setOt(""); setAnio(""); setMes(""); setDesde(""); setHasta(""); setOrigen(""); setLimite(100); };
  const sel = "border border-gray-300 rounded-md px-2 py-2 text-sm bg-white w-full";

  return (
    <div>
      <div className="bg-white border border-gray-200 rounded-lg p-4 mb-4 space-y-3">
        <div className="flex flex-col md:flex-row gap-2">
          <select value={campo} onChange={(e) => setCampo(e.target.value)} className={`${sel} md:w-64`} aria-label="Buscar por">
            {CAMPOS.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
          </select>
          <input
            value={q}
            onChange={(e) => { setQ(e.target.value); setLimite(100); }}
            placeholder="Buscar: N.º de OC, proveedor, RUC, producto, OT, cotización, comprador… (varias palabras en cualquier orden)"
            className="flex-1 border border-gray-300 rounded-md px-3 py-2 text-sm"
            autoFocus
          />
        </div>
        <div className="grid grid-cols-2 md:grid-cols-6 gap-2 text-sm">
          <L t="Tipo"><select value={tipo} onChange={(e) => setTipo(e.target.value)} className={sel}><option value="">OC y OS</option><option value="COMPRA">Órdenes de compra (OC)</option><option value="SERVICIO">Órdenes de servicio (OS)</option></select></L>
          <L t="Estado"><select value={estado} onChange={(e) => setEstado(e.target.value)} className={sel}><option value="vigentes">Vigentes (sin anuladas)</option><option value="todas">Todas</option>{estados.map((s) => <option key={s} value={s}>{s.charAt(0).toUpperCase() + s.slice(1)}</option>)}</select></L>
          <L t="Pago"><select value={pago} onChange={(e) => setPago(e.target.value)} className={sel}><option value="">Todos</option><option value="PAGADO">Pagadas</option><option value="PARCIAL">Pago parcial</option><option value="PENDIENTE">Sin pago registrado</option></select></L>
          <L t="Moneda"><select value={moneda} onChange={(e) => setMoneda(e.target.value)} className={sel}><option value="">Soles y dólares</option><option value="SOLES">Soles (S/)</option><option value="DOLARES">Dólares (US$)</option></select></L>
          <L t="OT / PI"><select value={ot} onChange={(e) => setOt(e.target.value)} className={sel}><option value="">Todas</option><option value="__sin">Sin OT / PI</option>{ots.map(([n, nom]) => <option key={n} value={n}>{n}{nom ? ` · ${nom.slice(0, 40)}` : ""}</option>)}</select></L>
          <L t="Origen"><select value={origen} onChange={(e) => setOrigen(e.target.value)} className={sel}><option value="">Todas</option><option value="sistema">Emitidas en el sistema</option><option value="historico">Históricas (Contanet)</option></select></L>
          <L t="Año"><select value={anio} onChange={(e) => setAnio(e.target.value)} className={sel}><option value="">Todos</option>{anios.map((a) => <option key={a} value={a}>{a}</option>)}</select></L>
          <L t="Mes"><select value={mes} onChange={(e) => setMes(e.target.value)} className={sel}><option value="">Todos</option>{MESES.map((m, i) => <option key={m} value={String(i + 1).padStart(2, "0")}>{m}</option>)}</select></L>
          <L t="Desde"><input type="date" value={desde} onChange={(e) => setDesde(e.target.value)} className={sel} /></L>
          <L t="Hasta"><input type="date" value={hasta} onChange={(e) => setHasta(e.target.value)} className={sel} /></L>
          <L t="Ordenar por"><select value={orden} onChange={(e) => setOrden(e.target.value)} className={sel}><option value="numero">N.º (más reciente)</option><option value="fecha">Fecha de emisión</option><option value="monto">Monto (mayor)</option><option value="proveedor">Proveedor (A-Z)</option></select></L>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-gray-500">
          <span>
            <b className="text-gray-700">{filtradas.length}</b> de {ordenes.length} órdenes
            {Object.entries(totales).map(([m, t]) => (
              <span key={m} className="ml-3">· {sim(m)} <b className="text-gray-700">{money(t.total)}</b> (pagado {sim(m)} {money(t.pagado)})</span>
            ))}
          </span>
          {hayFiltros && <button type="button" onClick={limpiar} className="text-verde hover:underline">Limpiar filtros</button>}
        </div>
      </div>

      <div className="bg-white border border-gray-200 rounded-lg overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-gray-50 text-gray-500 text-xs uppercase">
            <tr>
              <th className="text-left px-4 py-2">N.º</th>
              <th className="text-left px-4 py-2">Proveedor</th>
              <th className="text-left px-4 py-2">OT / PI</th>
              <th className="text-left px-4 py-2">Fecha</th>
              <th className="text-right px-4 py-2">Total</th>
              <th className="text-left px-4 py-2">Estado</th>
              <th className="text-right px-4 py-2">Archivos</th>
              <th></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {filtradas.slice(0, limite).map((o) => {
              const ep = estadoPago(o);
              return (
                <tr key={o.id}>
                  <td className="px-4 py-2 font-medium whitespace-nowrap">
                    <span className="text-xs text-gray-400 mr-1">{o.tipo === "SERVICIO" ? "OS" : "OC"}</span>
                    {o.numero}
                    {o.solicitud != null && <span className="block text-xs font-normal text-gray-400">SP N.º {o.solicitud}</span>}
                  </td>
                  <td className="px-4 py-2">
                    {o.proveedor}
                    <span className="block text-xs text-gray-400 truncate max-w-xs" title={o.items}>{o.items}</span>
                  </td>
                  <td className="px-4 py-2 text-xs text-gray-600 whitespace-nowrap" title={o.ot_nombre}>{o.ot || "—"}</td>
                  <td className="px-4 py-2 text-gray-600 whitespace-nowrap">{fdate(o.fecha_emision)}</td>
                  <td className="px-4 py-2 text-right whitespace-nowrap">
                    {sim(o.moneda)} {money(Number(o.total))}
                    {o.estado !== "anulada" && (
                      <span className={`block text-xs ${ep === "PAGADO" ? "text-verde-oscuro" : ep === "PARCIAL" ? "text-amber-600" : "text-gray-400"}`}>
                        {ep === "PAGADO" ? "Pagado" : ep === "PARCIAL" ? `Pagado ${sim(o.moneda)} ${money(o.pagado)}` : "Sin pago registrado"}
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-2">
                    <span className={`text-xs px-2 py-0.5 rounded-full ${o.estado === "emitida" ? "bg-verde-claro text-verde-oscuro" : o.estado === "anulada" ? "bg-red-50 text-red-600" : "bg-gray-100 text-gray-500"}`}>{o.estado}</span>
                    {o.historico && <span className="block text-xs text-gray-400 mt-0.5">histórica</span>}
                  </td>
                  <td className="px-4 py-2 text-right whitespace-nowrap">
                    <a href={`/api/ordenes/${o.id}/docx`} className="text-verde hover:underline text-sm mr-3">Word</a>
                    <a href={`/api/ordenes/${o.id}/pdf`} className="text-verde hover:underline text-sm">PDF</a>
                    {o.adjuntos > 0 && <span className="block text-xs text-gray-400">📎 {o.adjuntos} adjunto{o.adjuntos === 1 ? "" : "s"}</span>}
                  </td>
                  <td className="px-4 py-2 text-right whitespace-nowrap">
                    <Link href={`/ordenes/${o.id}`} className="text-verde hover:underline text-sm mr-3">Ver</Link>
                    <Link href={`/ordenes/${o.id}/editar`} className="text-verde hover:underline text-sm">Editar</Link>
                  </td>
                </tr>
              );
            })}
            {filtradas.length === 0 && (
              <tr><td colSpan={8} className="px-4 py-8 text-center text-gray-400">{ordenes.length ? "Ninguna orden coincide con la búsqueda." : "Aún no se han emitido órdenes de compra."}</td></tr>
            )}
          </tbody>
        </table>
        {filtradas.length > limite && (
          <div className="p-3 text-center border-t border-gray-100">
            <button type="button" onClick={() => setLimite(limite + 200)} className="text-sm text-verde hover:underline">Ver más ({filtradas.length - limite} restantes)</button>
          </div>
        )}
      </div>
    </div>
  );
}
