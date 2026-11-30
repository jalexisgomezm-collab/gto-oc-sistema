"use client";

import { useMemo, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import FotoAmpliable from "@/components/FotoAmpliable";

interface Producto {
  id: string;
  descripcion: string;
  um: string;
  codigo: string | null;
  familia: string | null;
  activo: boolean;
  imagen_url?: string | null;
  categoria?: string | null;
  marca?: string | null;
  n_parte?: string | null;
  codigo_anterior?: string | null;
  stock?: number | null;
  tipo_existencia?: string | null;
}

interface Familia {
  codigo: string;
  nombre: string;
}

/** Unidades sugeridas (se puede escribir otra). */
const UNIDADES = ["UND", "PAQ", "CAJA", "PAR", "JGO", "KG", "LT", "GLN", "M", "M2", "ROLLO", "BOLSA", "PLANCHA", "SERV"];

async function subirImagenProducto(file: File): Promise<string> {
  const supabase = createClient();
  const nombreSeguro = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
  const ruta = `productos/${crypto.randomUUID()}-${nombreSeguro}`;
  const { error } = await supabase.storage.from("adjuntos").upload(ruta, file, { upsert: false });
  if (error) throw new Error(`No se pudo subir la imagen: ${error.message}`);
  const { data } = supabase.storage.from("adjuntos").getPublicUrl(ruta);
  return data.publicUrl;
}

export default function ProductosLista({ productos, familias }: { productos: Producto[]; familias: Familia[] }) {
  const [lista, setLista] = useState<Producto[]>(productos);
  const [editandoId, setEditandoId] = useState<string | null>(null);
  const [borradorEdicion, setBorradorEdicion] = useState<Producto | null>(null);
  const [guardando, setGuardando] = useState(false);
  const [subiendoEdicion, setSubiendoEdicion] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);

  const [nuevaDescripcion, setNuevaDescripcion] = useState("");
  const [nuevaUm, setNuevaUm] = useState("UND");
  const [nuevaFamilia, setNuevaFamilia] = useState("");
  const [nuevaImagenFile, setNuevaImagenFile] = useState<File | null>(null);
  const [nuevaImagenPreview, setNuevaImagenPreview] = useState<string | null>(null);
  const [creando, setCreando] = useState(false);

  const [filtroFamilia, setFiltroFamilia] = useState("");
  const [busqueda, setBusqueda] = useState("");
  const [limite, setLimite] = useState(150);

  const nombreFamilia = (c: string | null) => familias.find((f) => f.codigo === c)?.nombre || c || "—";
  const conteo = useMemo(() => {
    const m: Record<string, number> = {};
    for (const p of lista) m[p.familia || ""] = (m[p.familia || ""] || 0) + 1;
    return m;
  }, [lista]);

  const visibles = lista
    .filter((p) => !filtroFamilia || p.familia === filtroFamilia)
    .filter((p) => {
      const q = busqueda.trim().toLowerCase();
      return (
        !q ||
        p.descripcion.toLowerCase().includes(q) ||
        (p.codigo || "").toLowerCase().includes(q) ||
        (p.codigo_anterior || "").toLowerCase().includes(q) ||
        (p.n_parte || "").toLowerCase().includes(q) ||
        (p.categoria || "").toLowerCase().includes(q)
      );
    })
    .sort((a, b) => (a.codigo || "").localeCompare(b.codigo || ""));

  function empezarEdicion(p: Producto) {
    setEditandoId(p.id);
    setBorradorEdicion({ ...p });
    setError(null);
    setAviso(null);
  }

  function cancelarEdicion() {
    setEditandoId(null);
    setBorradorEdicion(null);
  }

  async function subirImagenEdicion(file: File) {
    if (!borradorEdicion) return;
    setSubiendoEdicion(true);
    setError(null);
    try {
      const url = await subirImagenProducto(file);
      setBorradorEdicion((d) => (d ? { ...d, imagen_url: url } : d));
    } catch (err: any) {
      setError(err.message || "No se pudo subir la imagen");
    } finally {
      setSubiendoEdicion(false);
    }
  }

  async function guardarEdicion() {
    if (!borradorEdicion) return;
    setGuardando(true);
    setError(null);
    const anterior = lista.find((p) => p.id === borradorEdicion.id);
    try {
      const res = await fetch(`/api/productos/${borradorEdicion.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          descripcion: borradorEdicion.descripcion,
          um: borradorEdicion.um,
          familia: borradorEdicion.familia,
          categoria: borradorEdicion.categoria || null,
          marca: borradorEdicion.marca || null,
          n_parte: borradorEdicion.n_parte || null,
          activo: borradorEdicion.activo,
          imagen_url: borradorEdicion.imagen_url || null
        })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "No se pudo guardar");
      setLista((prev) => prev.map((p) => (p.id === data.producto.id ? { ...p, ...data.producto } : p)));
      if (anterior) setAviso(`Producto ${data.producto.codigo} actualizado.`);
      setEditandoId(null);
      setBorradorEdicion(null);
    } catch (err: any) {
      setError(err.message || "Ocurrió un error");
    } finally {
      setGuardando(false);
    }
  }

  function elegirImagenNueva(file: File | null) {
    setNuevaImagenFile(file);
    setNuevaImagenPreview(file ? URL.createObjectURL(file) : null);
  }

  async function crearProducto(e: React.FormEvent) {
    e.preventDefault();
    if (!nuevaDescripcion.trim()) return;
    setCreando(true);
    setError(null);
    setAviso(null);
    try {
      let imagenUrl: string | null = null;
      if (nuevaImagenFile) imagenUrl = await subirImagenProducto(nuevaImagenFile);

      const res = await fetch("/api/productos", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ descripcion: nuevaDescripcion, um: nuevaUm, familia: nuevaFamilia || null, imagen_url: imagenUrl })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "No se pudo crear el producto");
      const yaExistia = lista.some((p) => p.id === data.producto.id);
      setLista((prev) => (yaExistia ? prev.map((p) => (p.id === data.producto.id ? data.producto : p)) : [...prev, data.producto]));
      setAviso(
        yaExistia
          ? `Ese producto ya existía en el catálogo con el código ${data.producto.codigo}.`
          : `Producto creado con el código ${data.producto.codigo} (${nombreFamilia(data.producto.familia)}).`
      );
      setNuevaDescripcion("");
      setNuevaUm("UND");
      setNuevaFamilia("");
      elegirImagenNueva(null);
    } catch (err: any) {
      setError(err.message || "Ocurrió un error");
    } finally {
      setCreando(false);
    }
  }

  return (
    <div className="space-y-6">
      <datalist id="lista-um">
        {UNIDADES.map((u) => (
          <option key={u} value={u} />
        ))}
      </datalist>

      <form onSubmit={crearProducto} className="bg-white border border-gray-200 rounded-lg p-6 space-y-3">
        <h2 className="text-sm font-semibold text-verde">Nuevo producto</h2>
        <div className="grid grid-cols-12 gap-2 items-end">
          <div className="col-span-5">
            <label className="block text-xs text-gray-500 mb-1">Descripción</label>
            <input
              value={nuevaDescripcion}
              onChange={(e) => setNuevaDescripcion(e.target.value)}
              className="w-full border border-gray-300 rounded-md px-2 py-1.5 text-sm"
              placeholder="Ej: Guantes de nitrilo talla M"
            />
          </div>
          <div className="col-span-3">
            <label className="block text-xs text-gray-500 mb-1">Clasificación</label>
            <select value={nuevaFamilia} onChange={(e) => setNuevaFamilia(e.target.value)} className="w-full border border-gray-300 rounded-md px-2 py-1.5 text-sm">
              <option value="">Automática (según la descripción)</option>
              {familias.map((f) => (
                <option key={f.codigo} value={f.codigo}>
                  {f.codigo} · {f.nombre}
                </option>
              ))}
            </select>
          </div>
          <div className="col-span-1">
            <label className="block text-xs text-gray-500 mb-1">U.M.</label>
            <input list="lista-um" value={nuevaUm} onChange={(e) => setNuevaUm(e.target.value)} className="w-full border border-gray-300 rounded-md px-2 py-1.5 text-sm" />
          </div>
          <div className="col-span-2">
            <label className="block text-xs text-gray-500 mb-1">Foto</label>
            <input type="file" accept="image/*" onChange={(e) => elegirImagenNueva(e.target.files?.[0] || null)} className="w-full text-xs" />
          </div>
          <div className="col-span-1">
            <button
              type="submit"
              disabled={creando || !nuevaDescripcion.trim()}
              className="w-full bg-verde text-white text-sm font-medium px-3 py-2 rounded-md hover:bg-verde-oscuro disabled:opacity-60"
            >
              {creando ? "..." : "+"}
            </button>
          </div>
        </div>
        <p className="text-[11px] text-gray-400">El código PRD-00000 se asigna solo al guardar y no cambia nunca (sirve para la etiqueta RFID).</p>
        {nuevaImagenPreview && <img src={nuevaImagenPreview} alt="Vista previa" className="w-16 h-16 object-cover rounded-md border border-gray-200" />}
      </form>

      {error && <p className="text-sm text-red-600">{error}</p>}
      {aviso && <p className="text-sm text-verde-oscuro bg-verde-claro rounded-md px-3 py-2">{aviso}</p>}

      <div className="flex flex-wrap items-center gap-2">
        <input
          value={busqueda}
          onChange={(e) => setBusqueda(e.target.value)}
          placeholder="Buscar por código, código antiguo, N/P o descripción..."
          className="border border-gray-300 rounded-md px-3 py-1.5 text-sm w-80"
        />
        <button
          type="button"
          onClick={() => setFiltroFamilia("")}
          className={`text-xs px-2.5 py-1 rounded-full border ${!filtroFamilia ? "bg-verde text-white border-verde" : "border-gray-300 text-gray-600 hover:bg-gray-50"}`}
        >
          Todas ({lista.length})
        </button>
        {familias
          .filter((f) => conteo[f.codigo])
          .map((f) => (
            <button
              key={f.codigo}
              type="button"
              onClick={() => setFiltroFamilia(f.codigo)}
              title={f.nombre}
              className={`text-xs px-2.5 py-1 rounded-full border ${
                filtroFamilia === f.codigo ? "bg-verde text-white border-verde" : "border-gray-300 text-gray-600 hover:bg-gray-50"
              }`}
            >
              {f.codigo} · {f.nombre} ({conteo[f.codigo]})
            </button>
          ))}
      </div>

      <div className="bg-white border border-gray-200 rounded-lg overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-gray-50 text-gray-500 text-xs uppercase">
            <tr>
              <th className="text-left px-4 py-2">Código</th>
              <th className="text-left px-4 py-2">Foto</th>
              <th className="text-left px-4 py-2">Descripción</th>
              <th className="text-left px-4 py-2">Clasificación</th>
              <th className="text-right px-4 py-2">Stock</th>
              <th className="text-left px-4 py-2">U.M.</th>
              <th className="text-left px-4 py-2">Estado</th>
              <th className="text-right px-4 py-2"></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {visibles.slice(0, limite).map((p) => {
              const editando = editandoId === p.id;
              return (
                <tr key={p.id}>
                  <td className="px-4 py-2 w-28 font-mono text-xs text-verde-oscuro whitespace-nowrap">{p.codigo || "—"}</td>
                  <td className="px-4 py-2 w-16">
                    {editando ? (
                      <div className="space-y-1">
                        {borradorEdicion?.imagen_url && (
                          <img src={borradorEdicion.imagen_url} alt="" className="w-10 h-10 object-cover rounded-md border border-gray-200" />
                        )}
                        <input
                          type="file"
                          accept="image/*"
                          onChange={(e) => e.target.files?.[0] && subirImagenEdicion(e.target.files[0])}
                          disabled={subiendoEdicion}
                          className="w-full text-[10px]"
                        />
                      </div>
                    ) : (
                      <FotoAmpliable src={p.imagen_url} className="w-12 h-12" titulo={`${p.codigo} · ${p.descripcion}`} />
                    )}
                  </td>
                  <td className="px-4 py-2">
                    {editando ? (
                      <input
                        value={borradorEdicion?.descripcion || ""}
                        onChange={(e) => setBorradorEdicion((d) => (d ? { ...d, descripcion: e.target.value } : d))}
                        className="w-full border border-gray-300 rounded-md px-2 py-1 text-sm"
                      />
                    ) : (
                      <div>
                        <p>{p.descripcion}</p>
                        <p className="text-[11px] text-gray-400">
                          {[p.n_parte && `N/P ${p.n_parte}`, p.marca && `Marca ${p.marca}`, p.codigo_anterior && `Antes: ${p.codigo_anterior}`]
                            .filter(Boolean)
                            .join(" · ")}
                        </p>
                      </div>
                    )}
                    {editando && (
                      <div className="grid grid-cols-3 gap-1 mt-1">
                        <input
                          value={borradorEdicion?.categoria || ""}
                          onChange={(e) => setBorradorEdicion((d) => (d ? { ...d, categoria: e.target.value.toUpperCase() } : d))}
                          placeholder="Subfamilia"
                          className="border border-gray-300 rounded-md px-2 py-1 text-xs"
                        />
                        <input
                          value={borradorEdicion?.n_parte || ""}
                          onChange={(e) => setBorradorEdicion((d) => (d ? { ...d, n_parte: e.target.value.toUpperCase() } : d))}
                          placeholder="N/P"
                          className="border border-gray-300 rounded-md px-2 py-1 text-xs"
                        />
                        <input
                          value={borradorEdicion?.marca || ""}
                          onChange={(e) => setBorradorEdicion((d) => (d ? { ...d, marca: e.target.value.toUpperCase() } : d))}
                          placeholder="Marca"
                          className="border border-gray-300 rounded-md px-2 py-1 text-xs"
                        />
                      </div>
                    )}
                  </td>
                  <td className="px-4 py-2 w-56 text-gray-600">
                    {editando ? (
                      <select
                        value={borradorEdicion?.familia || ""}
                        onChange={(e) => setBorradorEdicion((d) => (d ? { ...d, familia: e.target.value } : d))}
                        className="w-full border border-gray-300 rounded-md px-2 py-1 text-sm"
                      >
                        {familias.map((f) => (
                          <option key={f.codigo} value={f.codigo}>
                            {f.codigo} · {f.nombre}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <span className="text-xs">
                        <span className="font-mono text-[10px] text-gray-400 mr-1">{p.familia}</span>
                        {nombreFamilia(p.familia)}
                        {p.categoria && <span className="block text-[11px] text-gray-500">{p.categoria}</span>}
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-2 w-16 text-right tabular-nums text-xs">{p.stock ?? "—"}</td>
                  <td className="px-4 py-2 w-24">
                    {editando ? (
                      <input
                        list="lista-um"
                        value={borradorEdicion?.um || ""}
                        onChange={(e) => setBorradorEdicion((d) => (d ? { ...d, um: e.target.value } : d))}
                        className="w-full border border-gray-300 rounded-md px-2 py-1 text-sm"
                      />
                    ) : (
                      p.um
                    )}
                  </td>
                  <td className="px-4 py-2 w-28">
                    {editando ? (
                      <label className="flex items-center gap-1 text-xs text-gray-600">
                        <input
                          type="checkbox"
                          checked={borradorEdicion?.activo ?? true}
                          onChange={(e) => setBorradorEdicion((d) => (d ? { ...d, activo: e.target.checked } : d))}
                        />
                        Activo
                      </label>
                    ) : (
                      <span className={`text-xs px-2 py-0.5 rounded-full ${p.activo ? "bg-verde-claro text-verde-oscuro" : "bg-gray-100 text-gray-500"}`}>
                        {p.activo ? "Activo" : "Inactivo"}
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-2 text-right whitespace-nowrap">
                    {editando ? (
                      <>
                        <button
                          type="button"
                          onClick={guardarEdicion}
                          disabled={guardando || subiendoEdicion}
                          className="text-verde hover:underline text-sm mr-3 disabled:opacity-60"
                        >
                          Guardar
                        </button>
                        <button type="button" onClick={cancelarEdicion} className="text-gray-500 hover:underline text-sm">
                          Cancelar
                        </button>
                      </>
                    ) : (
                      <>
                        <a href={`/precios?producto=${p.id}`} className="text-gray-500 hover:underline text-sm mr-3">
                          Precios
                        </a>
                        <button type="button" onClick={() => empezarEdicion(p)} className="text-verde hover:underline text-sm">
                          Editar
                        </button>
                      </>
                    )}
                  </td>
                </tr>
              );
            })}
            {visibles.length === 0 && (
              <tr>
                <td colSpan={8} className="px-4 py-8 text-center text-gray-400">
                  {lista.length === 0 ? "Aún no hay productos en el catálogo." : "No hay productos con ese filtro."}
                </td>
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
