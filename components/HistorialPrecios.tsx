"use client";

import { useMemo, useState } from "react";

const ORIGEN: Record<string, string> = { cotizacion_2025: "Cotización 2025", compra_2025: "Compra 2025", requerimiento: "Requerimiento" };
const simbolo = (m: string | null) => (m === "DOLARES" ? "US$" : "S/");
const money = (v: number) => v.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export default function HistorialPrecios({
  filas,
  productos,
  productoInicial,
  busquedaInicial
}: {
  filas: any[];
  productos: { id: string; codigo: string; descripcion: string }[];
  productoInicial: string;
  busquedaInicial: string;
}) {
  const [q, setQ] = useState(busquedaInicial);
  const [producto, setProducto] = useState(productoInicial);
  const [origen, setOrigen] = useState("");
  const [limite, setLimite] = useState(200);
  const prod = Object.fromEntries(productos.map((p) => [p.id, p]));

  const visibles = useMemo(() => {
    const t = q.trim().toLowerCase();
    return filas
      .filter((f) => (!producto || f.producto_id === producto) && (!origen || f.origen === origen))
      .filter((f) => !t || [f.descripcion, f.proveedor, f.ruc, f.proyecto, prod[f.producto_id]?.codigo].some((x) => (x || "").toLowerCase().includes(t)))
      .sort((a, b) => (b.fecha || "").localeCompare(a.fecha || ""));
  }, [filas, q, producto, origen]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Buscar producto, proveedor, RUC, proyecto o código PRD…"
          className="border border-gray-300 rounded-md px-3 py-1.5 text-sm w-96"
        />
        <select value={producto} onChange={(e) => setProducto(e.target.value)} className="border border-gray-300 rounded-md px-2 py-1.5 text-sm max-w-xs">
          <option value="">Todos los productos</option>
          {productos.map((p) => (
            <option key={p.id} value={p.id}>
              {p.codigo} · {p.descripcion.slice(0, 50)}
            </option>
          ))}
        </select>
        <select value={origen} onChange={(e) => setOrigen(e.target.value)} className="border border-gray-300 rounded-md px-2 py-1.5 text-sm">
          <option value="">Todos los orígenes</option>
          {Object.entries(ORIGEN).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </select>
        <span className="text-xs text-gray-400">{visibles.length} precios</span>
      </div>
      <div className="bg-white border border-gray-200 rounded-lg overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-gray-50 text-gray-500 text-xs uppercase">
            <tr>
              <th className="text-left px-3 py-2">Fecha</th>
              <th className="text-left px-3 py-2">Descripción</th>
              <th className="text-left px-3 py-2">Proveedor</th>
              <th className="text-right px-3 py-2">Cant.</th>
              <th className="text-right px-3 py-2">P. unit.</th>
              <th className="text-left px-3 py-2">Origen</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {visibles.slice(0, limite).map((f) => (
              <tr key={f.origen + f.id} className="align-top">
                <td className="px-3 py-2 text-xs whitespace-nowrap">{f.fecha ? f.fecha.split("-").reverse().join("/") : "—"}</td>
                <td className="px-3 py-2">
                  <p>{f.descripcion || "—"}</p>
                  {f.producto_id && prod[f.producto_id] && <p className="text-[11px] font-mono text-verde-oscuro">{prod[f.producto_id].codigo}</p>}
                </td>
                <td className="px-3 py-2 text-xs">
                  {f.proveedor || "—"}
                  {f.ruc && <span className="block text-gray-400">{f.ruc}</span>}
                </td>
                <td className="px-3 py-2 text-right text-xs tabular-nums whitespace-nowrap">
                  {f.cantidad != null ? Number(f.cantidad) : "—"} {f.um || ""}
                </td>
                <td className="px-3 py-2 text-right tabular-nums whitespace-nowrap font-medium">
                  {f.precio_unitario != null ? `${simbolo(f.moneda)} ${money(Number(f.precio_unitario))}` : "—"}
                </td>
                <td className="px-3 py-2 text-xs">
                  {ORIGEN[f.origen] || f.origen}
                  {f.solicitud_numero ? ` · RQ ${f.solicitud_numero}` : ""}
                  {f.comprado ? <span className="block text-verde">comprado</span> : null}
                  {f.proyecto && <span className="block text-gray-400">{f.proyecto}</span>}
                  {f.plazo_entrega && <span className="block text-gray-400">Entrega: {f.plazo_entrega}</span>}
                </td>
              </tr>
            ))}
            {visibles.length === 0 && (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center text-gray-400">Sin precios con ese filtro.</td>
              </tr>
            )}
          </tbody>
        </table>
        {visibles.length > limite && (
          <div className="px-4 py-3 border-t border-gray-100 text-center">
            <button type="button" onClick={() => setLimite((l) => l + 300)} className="text-sm text-verde hover:underline">
              Mostrar más ({visibles.length - limite} restantes)
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
