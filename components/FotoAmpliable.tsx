"use client";

import { useEffect, useState } from "react";

/** Miniatura que se agranda al hacer clic (visor a pantalla completa; Esc o clic fuera para cerrar). */
export default function FotoAmpliable({ src, alt = "", className = "w-10 h-10", titulo }: { src?: string | null; alt?: string; className?: string; titulo?: string }) {
  const [abierta, setAbierta] = useState(false);
  useEffect(() => {
    if (!abierta) return;
    const cerrar = (e: KeyboardEvent) => e.key === "Escape" && setAbierta(false);
    window.addEventListener("keydown", cerrar);
    return () => window.removeEventListener("keydown", cerrar);
  }, [abierta]);
  if (!src) return <div className={`${className} rounded-md bg-gray-100`} />;
  return (
    <>
      <button type="button" onClick={() => setAbierta(true)} title="Ver foto" className="block cursor-zoom-in">
        <img src={src} alt={alt} loading="lazy" className={`${className} object-cover rounded-md border border-gray-200 hover:ring-2 hover:ring-verde`} />
      </button>
      {abierta && (
        <div className="fixed inset-0 z-[100] bg-black/80 flex flex-col items-center justify-center p-6 cursor-zoom-out" onClick={() => setAbierta(false)}>
          <img src={src} alt={alt} className="max-w-[92vw] max-h-[82vh] object-contain rounded-lg shadow-2xl bg-white" />
          {titulo && <p className="mt-3 text-white text-sm text-center max-w-3xl">{titulo}</p>}
          <p className="mt-1 text-white/60 text-xs">Clic o Esc para cerrar</p>
        </div>
      )}
    </>
  );
}
