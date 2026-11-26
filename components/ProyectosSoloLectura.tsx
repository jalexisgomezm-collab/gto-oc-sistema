"use client";

// Lista de OT y PI que Logística recibe del Maestro de Gestión (26/11/2026, separación de sistemas).
// Solo lectura: número, nombre, cliente, tipo y estado. Sin datos comerciales ni técnicos.
// Las OT y PI se crean y editan únicamente en el Maestro; aquí se actualizan solas.
import { useMemo, useState } from "react";

interface Proyecto {
  id: string;
  nombre: string;
  tipo: string;
  clase: string | null;
  cliente: string | null;
  numero_orden_trabajo: string | null;
  estado: string;
}

const TIPO_LABEL: Record<string, string> = {
  EVALUACION: "Evaluación",
  DIAGNOSTICO: "Diagnóstico",
  REPARACION: "Reparación",
  MANTENIMIENTO: "Mantenimiento",
  VENTA: "Venta",
  OTRO: "Otro"
};

export default function ProyectosSoloLectura({ proyectos, actualizado }: { proyectos: Proyecto[]; actualizado: string | null }) {
  const [q, setQ] = useState("");
  const [soloActivos, setSoloActivos] = useState(true);
  const lista = useMemo(() => {
    const t = q.trim().toLowerCase();
    return proyectos.filter(
      (p) =>
        (!soloActivos || p.estado === "activo") &&
        (!t || [p.numero_orden_trabajo, p.nombre, p.cliente].some((v) => (v || "").toLowerCase().includes(t)))
    );
  }, [proyectos, q, soloActivos]);

  return (
    <div className="space-y-4">
      <div className="bg-verde-claro border border-gray-200 rounded-lg px-4 py-3 text-sm text-verde-oscuro">
        Estas OT y PI vienen del <b>Maestro de Gestión</b> y se actualizan automáticamente. Para crear o corregir una OT,
        hazlo en el Maestro.
        {actualizado && <span className="block text-xs text-gray-600 mt-1">Última actualización: {actualizado}</span>}
      </div>
      <div className="flex flex-wrap gap-3 items-center">
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Buscar por N° de OT, nombre o cliente"
          className="border border-gray-300 rounded-md px-3 py-2 text-sm w-80 max-w-full"
        />
        <label className="text-sm text-gray-600 flex items-center gap-2">
          <input type="checkbox" checked={soloActivos} onChange={(e) => setSoloActivos(e.target.checked)} />
          Solo activas
        </label>
        <span className="text-xs text-gray-500">{lista.length} registros</span>
      </div>
      <div className="bg-white border border-gray-200 rounded-lg overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-gray-50 text-gray-500 text-xs uppercase">
            <tr>
              <th className="text-left px-4 py-2">N° OT / PI</th>
              <th className="text-left px-4 py-2">Nombre</th>
              <th className="text-left px-4 py-2">Cliente</th>
              <th className="text-left px-4 py-2">Tipo</th>
              <th className="text-left px-4 py-2">Estado</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {lista.map((p) => (
              <tr key={p.id}>
                <td className="px-4 py-2 font-medium whitespace-nowrap">{p.numero_orden_trabajo || "—"}</td>
                <td className="px-4 py-2">{p.nombre}</td>
                <td className="px-4 py-2">{p.cliente || "—"}</td>
                <td className="px-4 py-2">{TIPO_LABEL[p.tipo] || p.tipo}{p.clase && p.clase !== "SERVICIO" ? ` · ${p.clase}` : ""}</td>
                <td className="px-4 py-2">
                  <span
                    className={`text-xs px-2 py-0.5 rounded-full ${
                      p.estado === "activo" ? "bg-verde-claro text-verde-oscuro" : "bg-gray-100 text-gray-500"
                    }`}
                  >
                    {p.estado}
                  </span>
                </td>
              </tr>
            ))}
            {!lista.length && (
              <tr>
                <td colSpan={5} className="px-4 py-6 text-center text-gray-500">Sin resultados</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
