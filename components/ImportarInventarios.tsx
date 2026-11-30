"use client";

import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { FOTOS_BASE } from "@/lib/rfid";

export default function ImportarInventarios() {
  const [log, setLog] = useState<string[]>([]);
  const [ocupado, setOcupado] = useState(false);
  const anotar = (t: string) => setLog((l) => [...l, t]);

  async function leer(file: File) {
    return JSON.parse(await file.text());
  }

  async function catalogo(file: File) {
    setOcupado(true);
    try {
      const items: any[] = await leer(file);
      const supabase = createClient();
      let nuevos = 0,
        actualizados = 0;
      for (let i = 0; i < items.length; i += 250) {
        const lote = items.slice(i, i + 250).map(({ foto, ...r }) => ({ ...r, imagen_url: foto ? `${FOTOS_BASE}/fotos/catalogo/${foto}` : null }));
        const { data, error } = await supabase.rpc("importar_catalogo", { items: lote });
        if (error) throw new Error(`Lote ${i / 250 + 1}: ${error.message}`);
        nuevos += data.nuevos;
        actualizados += data.actualizados;
        anotar(`Catálogo: ${Math.min(i + 250, items.length)} de ${items.length}…`);
      }
      anotar(`✔ Catálogo listo: ${nuevos} productos nuevos, ${actualizados} completados.`);
    } catch (e: any) {
      anotar(`✖ ${e.message}`);
    } finally {
      setOcupado(false);
    }
  }

  async function patrimonio(file: File) {
    setOcupado(true);
    try {
      const { areas, activos } = await leer(file);
      const supabase = createClient();
      const lote = activos.map(({ foto, ...r }: any) => ({ ...r, foto_url: foto ? `${FOTOS_BASE}/fotos/patrimonio/${foto}` : null }));
      const { data, error } = await supabase.rpc("importar_patrimonio", { p_areas: areas, p_activos: lote });
      if (error) throw new Error(error.message);
      anotar(`✔ Patrimonio listo: ${areas.length} áreas, ${data.nuevos} activos nuevos.`);
    } catch (e: any) {
      anotar(`✖ ${e.message}`);
    } finally {
      setOcupado(false);
    }
  }

  async function clasificacion(file: File) {
    setOcupado(true);
    try {
      const { familias, items } = await leer(file);
      const { data, error } = await createClient().rpc("aplicar_clasificacion", { p_familias: familias, p_items: items });
      if (error) throw new Error(error.message);
      anotar(`✔ Clasificación técnica aplicada: ${data.clasificados} productos por reglas, ${data.por_regla_anterior} según su clasificación anterior.`);
    } catch (e: any) {
      anotar(`✖ ${e.message}`);
    } finally {
      setOcupado(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="bg-white border border-gray-200 rounded-lg p-5 grid grid-cols-3 gap-6">
        <label className="block">
          <span className="block text-sm font-medium mb-1">Catálogo de productos</span>
          <input id="archivo-catalogo" type="file" accept=".json" disabled={ocupado} onChange={(e) => e.target.files?.[0] && catalogo(e.target.files[0])} className="text-sm" />
        </label>
        <label className="block">
          <span className="block text-sm font-medium mb-1">Inventario patrimonial</span>
          <input id="archivo-patrimonio" type="file" accept=".json" disabled={ocupado} onChange={(e) => e.target.files?.[0] && patrimonio(e.target.files[0])} className="text-sm" />
        </label>
        <label className="block">
          <span className="block text-sm font-medium mb-1">Clasificación técnica</span>
          <input id="archivo-clasificacion" type="file" accept=".json" disabled={ocupado} onChange={(e) => e.target.files?.[0] && clasificacion(e.target.files[0])} className="text-sm" />
        </label>
      </div>
      <div id="registro-importacion" className="bg-gray-900 text-gray-100 rounded-lg p-4 font-mono text-xs min-h-[120px] whitespace-pre-wrap">
        {log.length ? log.join("\n") : ocupado ? "Procesando…" : "Elige un archivo para empezar."}
      </div>
    </div>
  );
}
