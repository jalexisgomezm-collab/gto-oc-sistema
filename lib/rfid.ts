/**
 * Códigos compatibles con RFID UHF (EPC de 96 bits = 24 caracteres hex).
 * El EPC es el propio código en ASCII, en hexadecimal, completado con ceros:
 *   PRD-00001 -> 5052442D3030303031000000
 * Así un lector RFID (en modo teclado), un lector de código de barras/QR o una persona
 * escribiendo el código llegan al mismo producto, ubicación o activo.
 */
export function epcDeCodigo(codigo: string): string {
  const hex = Array.from(new TextEncoder().encode(codigo))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
  return hex.padEnd(24, "0").toUpperCase();
}

/** Convierte lo leído (código escrito, código de barras o EPC hex) en un código del sistema. */
export function codigoDesdeLectura(texto: string): string {
  const t = (texto || "").trim().toUpperCase().replace(/\s+/g, "");
  if (/^[0-9A-F]{24}$/.test(t)) {
    let s = "";
    for (let i = 0; i < 24; i += 2) {
      const b = parseInt(t.slice(i, i + 2), 16);
      if (b === 0) break;
      s += String.fromCharCode(b);
    }
    if (/^(PRD|PAT|UBI)-\d+$/.test(s)) return s;
  }
  return t;
}

export const FOTOS_BASE = "https://gto-logistica.vercel.app";
