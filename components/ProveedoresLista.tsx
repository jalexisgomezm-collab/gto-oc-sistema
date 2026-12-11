"use client";

import Link from "next/link";
import { useMemo, useState } from "react";

export interface ProveedorFila {
  id: string;
  razon_social: string;
  ruc: string | null;
  codigo_proveedor: string | null;
  nombre_comercial: string | null;
  contacto: string | null;
  telefono: string | null;
  email: string | null;
  direccion: string | null;
  rubro: string | null;
  web: string | null;
  activo: boolean;
  cuentas: number;
  ordenes: number;
  ultima_orden: string | null;
}

const CAMPOS = [
  { value: "todo", label: "Todos los campos" },
  { value: "razon", label: "Razón social / nombre comercial" },
  { value: "ruc", label: "RUC" },
  { value: "codigo", label: "Código (PROV-)" },
  { value: "contacto", label: "Contacto" },
  { value: "telefono", label: "Teléfono" },
  { value: "email", label: "Correo" },
  { value: "rubro", label: "Rubro" },
  { value: "direccion", label: "Dirección / ciudad" }
];

/** minúsculas y sin tildes, para buscar "electronica" y encontrar "ELECTRÓNICA" */
const norm = (s: string | null | undefined) =>
  (s || "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase();
const soloDigitos = (s: string | null | undefined) => (s || "").replace(/\D/g, "");
const fdate = (d: string | null) => (d ? d.slice(0, 10).split("-").reverse().join("/") : "—");

export default function ProveedoresLista({ proveedores }: { proveedores: ProveedorFila[] }) {
  const [q, setQ] = useState("");
  const [campo, setCampo] = useState("todo");
  const [rubro, setRubro] = useState("");
  const [estado, setEstado] = useState("todos");
  const [cuentas, setCuentas] = useState("todos");
  const [compras, setCompras] = useState("todos");
  const [orden, setOrden] = useState("nombre");
  const [limite, setLimite] = useState(100);

  const rubros = useMemo(() => {
    const m = new Map<string, number>();
    for (const p of proveedores) {
      const r = (p.rubro || "").trim().toUpperCase();
      if (r) m.set(r, (m.get(r) || 0) + 1);
    }
    return [...m.entries()].sort((a, b) => a[0].localeCompare(b[0]));
  }, [proveedores]);

  const filtrados = useMemo(() => {
    const palabras = norm(q).split(/\s+/).filter(Boolean);
    const dig = soloDigitos(q);
    const textos = (p: ProveedorFila): string[] => {
      switch (campo) {
        case "razon": return [p.razon_social, p.nombre_comercial || ""];
        case "ruc": return [p.ruc || ""];
        case "codigo": return [p.codigo_proveedor || ""];
        case "contacto": return [p.contacto || ""];
        case "telefono": return [p.telefono || ""];
        case "email": return [p.email || ""];
        case "rubro": return [p.rubro || ""];
        case "direccion": return [p.direccion || ""];
        default: return [p.razon_social, p.nombre_comercial || "", p.ruc || "", p.codigo_proveedor || "", p.contacto || "", p.telefono || "", p.email || "", p.rubro || "", p.direccion || ""];
      }
    };
    const coincide = (p: ProveedorFila) => {
      if (!palabras.length) return true;
      // RUC y teléfono: se comparan solo los dígitos (ignora espacios y guiones)
      if ((campo === "ruc" || campo === "telefono") && dig) return soloDigitos(textos(p).join(" ")).includes(dig);
      const t = norm(textos(p).join(" "));
      if (palabras.every((w) => t.includes(w))) return true;
      return campo === "todo" && dig.length >= 4 && (soloDigitos(p.ruc).includes(dig) || soloDigitos(p.telefono).includes(dig));
    };
    const lista = proveedores.filter(
      (p) =>
        coincide(p) &&
        (!rubro || (p.rubro || "").trim().toUpperCase() === rubro) &&
        (estado === "todos" || (estado === "activos" ? p.activo : !p.activo)) &&
        (cuentas === "todos" || (cuentas === "con" ? p.cuentas > 0 : p.cuentas === 0)) &&
        (compras === "todos" || (compras === "con" ? p.ordenes > 0 : p.ordenes === 0))
    );
    const cmp: Record<string, (a: ProveedorFila, b: ProveedorFila) => number> = {
      nombre: (a, b) => a.razon_social.localeCompare(b.razon_social),
      compras: (a, b) => b.ordenes - a.ordenes || a.razon_social.localeCompare(b.razon_social),
      reciente: (a, b) => (b.ultima_orden || "").localeCompare(a.ultima_orden || "") || a.razon_social.localeCompare(b.razon_social),
      codigo: (a, b) => (b.codigo_proveedor || "").localeCompare(a.codigo_proveedor || "")
    };
    return lista.sort(cmp[orden] || cmp.nombre);
  }, [proveedores, q, campo, rubro, estado, cuentas, compras, orden]);

  const hayFiltros = q || rubro || estado !== "todos" || cuentas !== "todos" || compras !== "todos" || campo !== "todo";
  const limpiar = () => { setQ(""); setCampo("todo"); setRubro(""); setEstado("todos"); setCuentas("todos"); setCompras("todos"); setLimite(100); };
  const sel = "border border-gray-300 rounded-md px-2 py-2 text-sm bg-white";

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
            placeholder="Buscar proveedor: nombre, RUC, contacto, teléfono, rubro… (varias palabras en cualquier orden)"
            className="flex-1 border border-gray-300 rounded-md px-3 py-2 text-sm"
            autoFocus
          />
        </div>
        <div className="grid grid-cols-2 md:grid-cols-5 gap-2 text-sm">
          <label className="flex flex-col gap-1"><span className="text-xs text-gray-500">Rubro</span>
            <select value={rubro} onChange={(e) => setRubro(e.target.value)} className={sel}>
              <option value="">Todos los rubros</option>
              {rubros.map(([r, n]) => <option key={r} value={r}>{r} ({n})</option>)}
            </select>
          </label>
          <label className="flex flex-col gap-1"><span className="text-xs text-gray-500">Estado</span>
            <select value={estado} onChange={(e) => setEstado(e.target.value)} className={sel}>
              <option value="todos">Todos</option><option value="activos">Activos</option><option value="inactivos">Inactivos</option>
            </select>
          </label>
          <label className="flex flex-col gap-1"><span className="text-xs text-gray-500">Cuentas bancarias</span>
            <select value={cuentas} onChange={(e) => setCuentas(e.target.value)} className={sel}>
              <option value="todos">Todos</option><option value="con">Con cuentas</option><option value="sin">Sin cuentas</option>
            </select>
          </label>
          <label className="flex flex-col gap-1"><span className="text-xs text-gray-500">Órdenes de compra</span>
            <select value={compras} onChange={(e) => setCompras(e.target.value)} className={sel}>
              <option value="todos">Todos</option><option value="con">Con OC/OS emitidas</option><option value="sin">Sin OC/OS</option>
            </select>
          </label>
          <label className="flex flex-col gap-1"><span className="text-xs text-gray-500">Ordenar por</span>
            <select value={orden} onChange={(e) => setOrden(e.target.value)} className={sel}>
              <option value="nombre">Razón social (A-Z)</option>
              <option value="compras">Más órdenes</option>
              <option value="reciente">Última orden (reciente)</option>
              <option value="codigo">Registro más nuevo</option>
            </select>
          </label>
        </div>
        <div className="flex items-center justify-between text-xs text-gray-500">
          <span><b className="text-gray-700">{filtrados.length}</b> de {proveedores.length} proveedores</span>
          {hayFiltros && <button type="button" onClick={limpiar} className="text-verde hover:underline">Limpiar filtros</button>}
        </div>
      </div>

      <div className="bg-white border border-gray-200 rounded-lg overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-gray-50 text-gray-500 text-xs uppercase">
            <tr>
              <th className="text-left px-4 py-2">Razón social</th>
              <th className="text-left px-4 py-2">RUC</th>
              <th className="text-left px-4 py-2">Rubro</th>
              <th className="text-left px-4 py-2">Contacto</th>
              <th className="text-left px-4 py-2">Teléfono</th>
              <th className="text-center px-4 py-2">OC/OS</th>
              <th className="text-left px-4 py-2">Estado</th>
              <th></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {filtrados.slice(0, limite).map((p) => (
              <tr key={p.id}>
                <td className="px-4 py-2 font-medium">
                  {p.razon_social}
                  <span className="block text-xs font-normal text-gray-400">
                    {[p.codigo_proveedor, p.nombre_comercial].filter(Boolean).join(" · ")}
                    {p.cuentas === 0 && <span className="ml-1 text-amber-600">· sin cuentas</span>}
                  </span>
                </td>
                <td className="px-4 py-2 text-gray-600">{p.ruc}</td>
                <td className="px-4 py-2 text-gray-600 text-xs">
                  {p.rubro || "—"}
                  {p.web && <a href={p.web.startsWith("http") ? p.web : `https://${p.web}`} target="_blank" rel="noreferrer" className="block text-verde hover:underline">web</a>}
                </td>
                <td className="px-4 py-2 text-gray-600">
                  {p.contacto}
                  {p.email && <span className="block text-xs text-gray-400">{p.email}</span>}
                </td>
                <td className="px-4 py-2 text-gray-600">{p.telefono}</td>
                <td className="px-4 py-2 text-center text-gray-600">
                  {p.ordenes || "—"}
                  {p.ultima_orden && <span className="block text-xs text-gray-400">{fdate(p.ultima_orden)}</span>}
                </td>
                <td className="px-4 py-2">
                  <span className={`text-xs px-2 py-0.5 rounded-full ${p.activo ? "bg-verde-claro text-verde-oscuro" : "bg-gray-100 text-gray-500"}`}>
                    {p.activo ? "Activo" : "Inactivo"}
                  </span>
                </td>
                <td className="px-4 py-2 text-right">
                  <Link href={`/proveedores/${p.id}`} className="text-verde hover:underline text-sm">Editar</Link>
                </td>
              </tr>
            ))}
            {filtrados.length === 0 && (
              <tr><td colSpan={8} className="px-4 py-8 text-center text-gray-400">{proveedores.length ? "Ningún proveedor coincide con la búsqueda." : "Aún no hay proveedores registrados."}</td></tr>
            )}
          </tbody>
        </table>
        {filtrados.length > limite && (
          <div className="p-3 text-center border-t border-gray-100">
            <button type="button" onClick={() => setLimite(limite + 200)} className="text-sm text-verde hover:underline">
              Ver más ({filtrados.length - limite} restantes)
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
